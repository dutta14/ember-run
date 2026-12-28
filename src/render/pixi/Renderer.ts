import { Application } from 'pixi.js';
import { RENDER } from '../../config/look/camera';
import type { FeelCue } from '../../game/feel';
import type { GameEvent } from '../../sim/types';
import type { World } from '../../sim/world';
import type { GameRenderer, RenderMode, RendererDebugInfo } from '../types';
import { AtmosphereStage } from './atmosphereStage';
import { Camera } from './camera';
import { LeaveArc } from './foxPose';
import { createViewState, FramePainter } from './frame';
import { CameraFraming } from './framing';
import { Reactions } from './reactions';
import { buildScene, disposeScene, type SceneViews } from './sceneGraph';
import { ScreenFx } from './screenFx';
import type { ViewFlags } from './terrainView';

/**
 * Owns the Pixi application and every view. The game loop calls `render` once per frame.
 * A composition root, like `ThreeRenderer`: it constructs, orders and delegates; the parts hold every rule.
 */
export class Renderer implements GameRenderer {
  readonly kind = '2d' as const;
  private readonly state = createViewState();
  private readonly cam = new Camera();
  private readonly framing = new CameraFraming(this.cam);
  private readonly leave = new LeaveArc();
  private readonly views: SceneViews;
  private readonly air: AtmosphereStage;
  private readonly screen: ScreenFx;
  private readonly reactions: Reactions;
  private readonly frame: FramePainter;
  private lastSeed = -1;
  private lastW = 0;
  private lastH = 0;

  private constructor(private readonly app: Application) {
    this.views = buildScene(app.stage, (x) => this.reactions.crownFlare(x));
    this.air = new AtmosphereStage(this.views);
    this.screen = new ScreenFx(this.views);
    this.reactions = new Reactions(this.state, this.views, this.cam, this.framing, this.screen);
    this.frame = new FramePainter(this.state, this.views, this.cam, this.framing, this.leave, this.air, this.screen);
  }

  static async create(host: HTMLElement): Promise<Renderer> {
    const app = new Application();
    await app.init({
      resizeTo: host,
      antialias: true,
      backgroundAlpha: 0,
      resolution: Math.min(window.devicePixelRatio || 1, RENDER.MAX_DPR),
      autoDensity: true,
      preference: 'webgl',
      autoStart: false,
      sharedTicker: false,
    });
    app.ticker.stop();
    const canvas = app.canvas;
    canvas.setAttribute('aria-hidden', 'true');
    canvas.classList.add('stage-canvas');
    host.appendChild(canvas);
    return new Renderer(app);
  }

  get canvas(): HTMLCanvasElement {
    return this.app.canvas;
  }

  setFlags(flags: ViewFlags): void {
    this.state.flags.reducedMotion = flags.reducedMotion;
    this.state.flags.reducedFlash = flags.reducedFlash;
  }

  /** Touch controls shown: the inset moves clear of the Brake button. */
  setTouchLayout(touch: boolean): void {
    this.state.touch = touch;
  }

  /** Called when a new World becomes current (title or restart). */
  resetRun(world: World): void {
    this.state.world = world;
    this.screen.reset();
    this.views.fire.reset();
    this.views.actors.reset();
    this.views.inset.reset();
    this.framing.reset();
    this.leave.reset();
    this.air.reset();
    if (world.seed !== this.lastSeed) {
      this.lastSeed = world.seed;
      this.views.parallax.setSeed(world.seed);
    }
    this.syncSize();
    this.framing.snap(world);
  }

  onEvent(e: GameEvent, world: World): void {
    this.reactions.onEvent(e, world);
  }

  cue(c: FeelCue): void {
    this.reactions.cue(c);
  }

  private syncSize(): void {
    const w = this.app.screen.width;
    const h = this.app.screen.height;
    if (w !== this.lastW || h !== this.lastH) {
      this.lastW = w;
      this.lastH = h;
      this.cam.resize(w, h);
    }
  }

  render(world: World, mode: RenderMode, alpha: number, frameDt: number): void {
    this.syncSize();
    // Already capped by the loop (RENDER.MAX_ANIM_DT; lifted with ?catchup=1 so presentation keeps pace with the sim).
    const dt = mode === 'paused' ? 0 : frameDt;
    this.state.world = world;
    this.state.mode = mode;
    this.state.time += dt;
    this.frame.draw(world, alpha, dt);
    this.app.render();
  }

  /** Debug-overlay helper. */
  get nearness(): number {
    return this.air.n;
  }

  /** Debug helpers (?debug=1). */
  get debugInfo(): RendererDebugInfo {
    return { kind: '2d', zoom: this.cam.zoom, inset: this.views.inset.showing, particles: this.views.fire.particleCount };
  }

  /** M5: the 2D view exposes no typed diagnostics beyond its kind. */
  diagnostics(): { kind: '2d' } {
    return { kind: '2d' };
  }

  destroy(): void {
    disposeScene(this.views);
    this.app.destroy(true, { children: true });
  }
}
