import type { Camera, Scene, WebGLRenderer } from 'three';
// First: the scene parts load before the per-frame modules that drive them.
import { buildScene, disposeScene, type SceneViews } from './sceneGraph';
import type { FeelCue } from '../../game/feel';
import type { GameEvent } from '../../sim/types';
import type { World } from '../../sim/world';
import type { DiagnosticsOptions, GameRenderer, RendererOptions, QualitySetting, RenderFlags, RendererDebugInfo, RenderMode, ScreenPoint, ThreeDiagnostics } from '../types';
import { ActorStage } from './actorStage';
import { bootThree } from './boot';
import { stageContent, type ContentPrelude } from './content/prelude';
import { gpuFence, readThreeDebugInfo, type ThreeDiagSource } from './debugInfo';
import { CameraDirector } from './director';
import { Display } from './display';
import { createFrame, fillFrame, type Frame } from './frame';
import { FireFx } from './fx';
import { InsetPass } from './inset';
import { LightPass } from './lightPass';
import { WorldLabels } from './overlay';
import { Reactions } from './reactions';

/**
 * The 2.5D renderer (M2): the same sim, framing and story beats as the Pixi view, drawn as a low-poly side-on diorama
 * with real depth, fire light, volumetric-looking smoke, bloom and a three-quarter picture-in-picture of the refuge.
 *
 * M6: a hub that owns the parts (sceneGraph) and calls them in one fixed per-frame order.
 */
export class ThreeRenderer implements GameRenderer {
  readonly kind = '3d' as const;
  readonly scene: Scene;
  readonly camera: Camera;
  /** M5 typed test diagnostics: the producer chunk, loaded by `bootThree` only with ?debug=1; it reads only `diagSource`. */
  diag: typeof import('./diagnostics') | null = null;
  private readonly p: SceneViews;
  private readonly display: Display;
  private readonly frame: Frame;
  private readonly flags: RenderFlags = { reducedMotion: false, reducedFlash: false };
  private readonly director: CameraDirector;
  private readonly fx: FireFx;
  readonly stage: ActorStage;
  private readonly inset: InsetPass;
  private readonly light: LightPass;
  private readonly labels: WorldLabels;
  private readonly reactions: Reactions;
  private world: World | null = null;
  private lastMode: RenderMode = 'title';
  private clock = 0;
  private lastFrameMs = 0;
  private destroyed = false;

  private constructor(
    private readonly gl: WebGLRenderer,
    host: HTMLElement,
    opts: RendererOptions,
    content: ContentPrelude,
  ) {
    const p = (this.p = buildScene(gl, host, content));
    const { scenery, lighting, rig } = p;
    this.scene = p.scene;
    this.camera = rig.camera;
    const display = (this.display = new Display(gl, host, opts.callbacks, opts, { post: p.post, rig, sky: scenery.sky, forest: scenery.forest, sun: lighting.sun }));
    this.setFlags(opts.flags);
    this.frame = createFrame(display.tier, this.flags);
    const director = (this.director = new CameraDirector(rig));
    this.fx = new FireFx(p.fire, p.smoke, p.juice);
    this.stage = new ActorStage(p.actors, p.refuge, display, director.pose, content.loader, opts.asset);
    this.inset = new InsetPass(p, display);
    this.light = new LightPass(gl, display, { post: p.post, rig, sky: scenery.sky, smoke: p.smoke, sunShadow: p.sunShadow, treeBlobs: p.treeBlobs });
    this.labels = new WorldLabels(p.overlay, p.refuge, display, rig);
    this.reactions = new Reactions(p, director, this.labels, this.inset.resolvedAt);
    scenery.trees.onCrownFlare = (x) => {
      if (this.lastMode === 'play') director.crownFlare(x);
    };
    display.start(this.frame);
  }

  static create(host: HTMLElement, opts: RendererOptions, signal?: AbortSignal): Promise<ThreeRenderer> {
    return bootThree(host, opts.debug, signal, (gl) => stageContent(opts, (content) => new ThreeRenderer(gl, host, opts, content)));
  }

  setFlags(f: RenderFlags): void {
    this.flags.reducedMotion = f.reducedMotion;
    this.flags.reducedFlash = f.reducedFlash;
  }

  setTouchLayout(touch: boolean): void {
    this.inset.touch = touch;
  }

  setQuality(q: QualitySetting): void {
    this.display.setQuality(q);
  }

  feelLevels(speed: number): void {
    this.director.feelLevels(speed);
  }

  resetRun(world: World): void {
    this.world = world;
    this.fx.reset(() => this.stage.reset());
    this.director.reset();
    this.reactions.reset();
    this.labels.reset();
    // ── M3.7 B: world detail ──
    this.p.scenery.reset(world.seed);
    this.inset.reset();
    this.frame.n = 0;
    this.display.syncSize();
    this.p.rig.snap(world.fox.x, world.terrain);
    this.display.tiers.resettle();
  }

  onEvent(e: GameEvent, world: World): void {
    this.reactions.onEvent(e, world, this.clock);
  }

  /** M3 feel cues: juice particles, camera kicks, and the §4.1b / D6 / D7 story beats. */
  cue(c: FeelCue): void {
    if (!this.world || this.destroyed) return;
    this.reactions.cue(c, this.world, this.clock, this.flags.reducedMotion);
  }

  render(world: World, mode: RenderMode, alpha: number, frameDt: number, frameMs: number = frameDt * 1000): void {
    const { display, frame: f, p, director } = this;
    if (display.lost || this.destroyed) return;
    this.lastFrameMs = frameMs;
    this.world = world;
    display.syncSize();
    // Already capped by the loop (RENDER.MAX_ANIM_DT; lifted with ?catchup=1 so presentation keeps pace with the sim).
    const dt = frameDt;
    const animDt = mode === 'paused' ? 0 : dt;
    const title = mode === 'title';
    this.lastMode = mode;
    this.clock += animDt;
    p.time.value = this.clock;
    const fire = world.fire;
    const frontX = !title && fire.burningCount > 0 ? fire.frontX + 1 : null;
    const visible = typeof document === 'undefined' || document.visibilityState === 'visible';
    display.sample(frameMs, mode === 'play' && !world.over && visible);
    director.update(world, mode, alpha, animDt, this.clock, frontX, this.inset.alpha > 0, this.flags.reducedMotion);
    const { scenery, lighting, rig } = p;
    fillFrame(f, world, title, this.clock, animDt, alpha, frontX, rig);
    lighting.writeColors(f, director.pose.x);
    this.inset.pick(f, world, director.pose, dt);
    const tier = display.tier;
    lighting.apply(f.n, true, f, scenery);
    scenery.forest.updateUniforms(f, tier, lighting.lights);
    this.fx.syncFlags(f.art, this.flags);
    scenery.update(f, rig.camera, display.w, display.h, lighting.ridgeLight, tier);
    this.fx.update(f, director);
    this.stage.update(f, world, director.pose, rig, this.diag);
    this.light.run(f, this.reactions.near(this.clock, this.flags.reducedFlash));
    this.gl.info.reset();
    p.post.render(p.scene, rig.camera);
    this.inset.draw(f, dt);
    this.stage.sense(this.gl, p.scene, rig.camera, mode);
    if (mode === 'play') scenery.tiers.sense();
    this.labels.update(world, title, this.flags.reducedMotion, this.clock, this.inset);
    display.readStats();
    this.stage.measureFox();
  }

  /** Measure every drawn actor's perimeter contrast on the next drawn frame (spec §2.5). Debug only. */
  actorProbe(): ReturnType<ActorStage['probe']> {
    return this.stage.probe();
  }

  private diagSource(): ThreeDiagSource {
    const { lastMode: mode, clock, lastFrameMs: frameMs, gl, inset, stage } = this;
    const { tier, drawCalls, triangles } = this.display;
    const { rig, post, treeBlobs, smoke, actors, fire } = this.p;
    const { sky, skyAnchor, terrain, props, forest, ridges, backdrop, tiers } = this.p.scenery;
    const sun = this.p.lighting.sun;
    const insetId = inset.alpha > 0 ? inset.id : -1;
    return { tier, mode, n: this.frame.n, clock, fbT0: this.labels.fbT0, insetId, insetFramed: inset.framedLast, drawCalls, triangles, foxPx: stage.foxPx, frameMs, gl, rig, post, sky, skyAnchor, sun, art: this.frame.art, terrain, props, treeBlobs, smoke, forest, ridges, actors, fire, backdrop, foxBox: () => stage.foxBox(), rabbitBoxes: () => stage.rabbitBoxes(), stage, tiers };
  }
  get debugInfo(): RendererDebugInfo {
    return readThreeDebugInfo(this.diagSource());
  }
  diagnostics(opts?: DiagnosticsOptions): ThreeDiagnostics {
    if (!this.diag) throw new Error('3D diagnostics are debug-only (?debug=1)');
    return this.diag.readThreeDiagnostics(this.diagSource(), opts);
  }
  syncGpu(): void {
    if (!this.display.lost) gpuFence(this.gl);
  }
  snapCamera(world: World): void {
    this.p.rig.snap(world.fox.x, world.terrain);
  }
  projectToScreen(points: readonly (readonly [number, number, number])[]): ScreenPoint[] {
    return this.p.rig.projectToScreen(points);
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    disposeScene(this.p, this.stage);
    this.display.dispose();
  }
}
