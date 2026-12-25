import type { RefugeLookup } from '../../sim/refugeRegistry';
import { type Camera, Color, DirectionalLight, type Object3D, HemisphereLight, NeutralToneMapping, PointLight, SRGBColorSpace, Scene, Vector3, WebGLRenderer } from 'three';
import { ART, FEEL, FIRE_FX, FRAMING, INSET, QUALITY, RENDER, RENDER3D } from '../../config';
import type { FeelCue } from '../../game/feel';
import type { Rabbit } from '../../sim/followers';
import type { GameEvent } from '../../sim/types';
import type { World } from '../../sim/world';
import type { RendererOptions } from '../createRenderer';
import { contentWindow, insetCandidates, insetFramed, insetRect, pickInsetRefuge, type ContentWindow, type InsetCandidate, type InsetRect } from '../shared/framing';
import { atmosphere, FIXED, lerp3, type Atmosphere } from '../shared/palette';
import { TierManager } from '../shared/tierManager';
import { applyWeather, createWeatherVisual } from '../shared/weather';
import { createFoxPose, foxPose, nearness3d } from '../shared/view3d';
import type { DiagnosticsOptions, GameRenderer, QualitySetting, QualityTier, RenderFlags, RendererCallbacks, RendererDebugInfo, RenderMode, ScreenPoint, ThreeDiagnostics } from '../types';
import { ActorsView, type ActorInput } from './actors';
import { ContrastSensor, setLookViewport, type SenseBox } from './look'; // ── M4.5 A1 ──
import { probeActors } from './look/probe';
import { Backdrop } from './backdrop';
import { FireView } from './fire';
import { Forest } from './forest';
import type { Frame, FrameColors, TierCaps } from './frame';
import { halfWidthAt } from './frame';
import { InsetView } from './inset';
import { JuiceView } from './juice';
import { createFogUniforms, type FogUniforms } from './materials';
import { Overlay } from './overlay';
import { Post } from './post';
import { RefugeLayer } from './refuge';
import { Ridges, type RidgeLight } from './ridges';
import { CameraRig } from './rig';
import { SkyQuads } from './sky';
import { SkyAnchor, aerialAt, hazeW } from './skyAnchor';
import { SmokeView } from './smoke';
import { floorY, GRID_COLS, TerrainView } from './terrain';
import { TreesView } from './trees';
// ── M3.7 A: light and grade ──
import { InstancedMesh, Mesh, MeshLambertMaterial, PCFShadowMap } from 'three';
import { HIGH_RETINA_DPR, LAYER } from '../../config';
import { CELL_BURNT } from '../../sim/fire';
import { gradeBlend, vignetteAlpha } from './grade';
import { SunShadow, TreeBlobs } from './shadows';
import { treeZ } from './trees';
import { gpuFence, readThreeDebugInfo, type ThreeDiagSource } from './debugInfo';
// ── M3.7 B: world detail ──
import { PropsView } from './props';

const TITLE_FOX_X = 14;
const TITLE_RABBIT_X = 19;
const LEAVE_S = 0.6;
const MAX_LIGHTS = 6;
const SUN_DIR = new Vector3(...ART.LIGHT.dir).normalize(); // M4.94 side light
/**
 * Lambert indirect light is divided by π in three's physical light units; scale the
 * spec's hemisphere/sun values so a lit face lands on its M1 hex at n = 0 (calibration rule).
 */
const HEMI_CAL = Math.PI * 0.62;
const SUN_CAL = 0.42;
const NO_REFUGES: RefugeLookup = { get: () => undefined };
const SMOKE_FOG = new Color();

const l3 = (a: number, b: number, c: number, n: number): number => (n <= 0.5 ? a + (b - a) * (n / 0.5) : b + (c - b) * ((n - 0.5) / 0.5));

/**
 * The 2.5D renderer (M2): the same sim, framing and story beats as the Pixi view, drawn as
 * a low-poly side-on diorama with real depth, fire light, volumetric-looking smoke, bloom
 * and a three-quarter picture-in-picture of the sheltered refuge.
 */
export class ThreeRenderer implements GameRenderer {
  readonly kind = '3d' as const;
  private readonly scene = new Scene();
  private readonly rig = new CameraRig();
  private readonly fog: FogUniforms = createFogUniforms();
  private readonly time = { value: 0 };
  private readonly sky = new SkyQuads();
  private readonly backdrop: Backdrop;
  private readonly forest: Forest;
  private readonly ridges = new Ridges();
  private readonly skyAnchor = new SkyAnchor();
  private readonly crestP = new Vector3();
  private readonly ridgeLight: RidgeLight = { sunDir: SUN_DIR, sunCol: new Color(), hemiSky: new Color(), hemiGround: new Color(), fogCol: new Color(), inscat: new Color() };
  private readonly terrain: TerrainView;
  private readonly trees: TreesView;
  private readonly fire: FireView;
  private readonly smoke: SmokeView;
  // ── M3.7 B: world detail (props) ──
  private readonly props: PropsView;
  // ── M3.7 A: light and grade (shadow map fit, Medium tree blobs, grade slew, god-ray state) ──
  private readonly sunShadow: SunShadow;
  private readonly treeBlobs = new TreeBlobs(SUN_DIR);
  private gradeG = 0;
  private raySmoke = 0;
  private readonly rayCol = new Color();
  private readonly actors: ActorsView;
  private readonly refuge: RefugeLayer;
  private readonly overlay: Overlay;
  private readonly juice: JuiceView;
  private readonly post: Post;
  private readonly insetView = new InsetView();
  private readonly hemi = new HemisphereLight(0xffffff, 0x000000, 1);
  private readonly sun = new DirectionalLight(0xffffff, 1);
  private readonly lights: PointLight[] = [];
  private readonly tiers: TierManager;
  private readonly atm: Atmosphere;
  private readonly insetAtm: Atmosphere = atmosphere(0);
  private readonly frame: Frame;
  private readonly flags: RenderFlags = { reducedMotion: false, reducedFlash: false };
  private readonly pose = createFoxPose();
  private readonly input: ActorInput;
  private readonly titleRabbit: Rabbit[] = [
    { id: 9999, kind: 'rabbit', x: TITLE_RABBIT_X, y: 0, prevX: TITLE_RABBIT_X, prevY: 0, vx: 0, state: 'idle', delaySteps: 0, refugeId: -1, scareT: 0, lineFullNotified: false, stateT: 0 } as Rabbit,
  ];
  private readonly resolvedAt = new Map<number, number>();
  private readonly cands: InsetCandidate[] = [];
  private readonly rect: InsetRect = { x: 0, y: 0, w: 0, h: 0, visible: false };
  private readonly win: ContentWindow = { c0: 0, c1: 0, inset: false };
  private readonly room = { c0: 0, c1: 0, maxCols: GRID_COLS };
  /** Debug: the inset's refuge was inside the built columns last frame (null = no inset). */
  private insetFramedLast: boolean | null = null;
  private readonly v = new Vector3();
  private readonly coarse: boolean;
  private quality: QualitySetting;
  private tier: QualityTier;
  private touch = false;
  private n = 0;
  private insetN = 0;
  private insetA = 0;
  private insetId = -1;
  private lastHeat = 0;
  private wasDashing = false;
  private leaveT = -1;
  private leaveX = 0;
  private leaveY = 0;
  private lastSeed = -1;
  private lastMode: RenderMode = 'title';
  private spotX = 0;
  private spotUntil = -1;
  private focusX = 0;
  private focusUntil = -1;
  /** M3 feel state: speed from the loop (feel on only), speed-lines latch, near-miss vignette. */
  private feelOn = false;
  private speed = 0;
  private linesOn = false;
  private linesArm = 0;
  private nearT0 = -99;
  private nearPeak = 0;
  /** §4.1b: Firebreak label (once per run). */
  private fbX = 0;
  private fbT0 = -1;
  /** M4: the meadow whose one-time "Burnt ground" label is showing (-1 none). */
  private meadowId = -1;
  private meadowT0 = -1;
  private fbShown = false;
  private world: World | null = null;
  private clock = 0;
  private lastFrameMs = 0;
  private w = 0;
  private h = 0;
  private dpr = 1;
  private lost = false;
  private destroyed = false;
  private drawCalls = 0;
  private triangles = 0;
  private foxPx = 0;
  private readonly onLost = (e: Event): void => {
    e.preventDefault();
    this.lost = true;
    this.callbacks.onContextLost();
  };
  private readonly onRestored = (): void => {
    this.lost = false;
    this.applyTier();
    this.callbacks.onContextRestored();
  };

  private constructor(
    private readonly gl: WebGLRenderer,
    private readonly host: HTMLElement,
    private readonly callbacks: RendererCallbacks,
    opts: RendererOptions,
  ) {
    this.coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
    this.quality = opts.quality;
    this.tiers = new TierManager(opts.quality, this.coarse, opts.autoFallback);
    this.tier = this.tiers.tier;
    this.flags.reducedMotion = opts.flags.reducedMotion;
    this.flags.reducedFlash = opts.flags.reducedFlash;
    this.atm = atmosphere(0);
    const colors: FrameColors = {
      haze: new Color(),
      skyHorizon: new Color(),
      foliage: new Color(),
      trunk: new Color(),
      shrub: new Color(),
      grass: new Color(),
      groundBody: new Color(),
      water: new Color(),
    };
    this.frame = {
      world: null as unknown as World,
      title: true,
      time: 0,
      dt: 0,
      alpha: 1,
      n: 0,
      atm: this.atm,
      flags: this.flags,
      caps: QUALITY[this.tier],
      art: ART.TIER[this.tier],
      c0: 0,
      c1: 1,
      viewL: 0,
      viewR: 1,
      wind: 1,
      weather: createWeatherVisual(),
      frontX: null,
      camY: 0,
      camX: 0,
      camDist: 30,
      aspect: 1,
      tanHalf: Math.tan((RENDER3D.FOV * Math.PI) / 360),
      colors,
    };
    this.input = { pose: this.pose, foxVisible: true, carried: -1, scale: RENDER3D.ACTOR_SCALE };

    const s = this.scene;
    s.add(this.hemi, this.sun, this.sun.target);
    for (let i = 0; i < MAX_LIGHTS; i++) {
      const l = new PointLight(0xff8a3d, 0, RENDER3D.LIGHT_DISTANCE, 2);
      this.lights.push(l);
      s.add(l);
    }
    this.forest = new Forest(this.fog);
    this.backdrop = new Backdrop(this.fog, this.forest);
    this.terrain = new TerrainView(this.fog);
    this.trees = new TreesView(this.forest);
    this.fire = new FireView(this.fog, this.time, this.lights);
    this.smoke = new SmokeView(this.fog, this.time);
    this.smoke.preheat = this.fire.preheat;
    this.smoke.front = this.fire.front;
    // ── M3.7 B: world detail ──
    this.props = new PropsView(this.fog);
    // ── M4.5 A1: the legacy halo is off by default (art review §3); `?halo=1` brings it back for comparison ──
    const haloOn = typeof location !== 'undefined' && new URLSearchParams(location.search).get('halo') === '1';
    this.actors = new ActorsView(this.fog, this.time, haloOn);
    this.refuge = new RefugeLayer(this.fog, this.time);
    this.juice = new JuiceView(this.fog, this.time);
    this.trees.onCrownFlare = (x) => {
      if (this.lastMode === 'play' && Math.abs(x - this.pose.x) < 20) this.rig.addTrauma(0.5);
    };
    s.add(this.sky.sky, this.sky.overlay);
    for (const r of this.ridges.meshes) s.add(r);
    for (const m of this.forest.meshes) s.add(m);
    s.add(this.forest.contact);
    s.add(this.backdrop.fg);
    s.add(this.terrain.ground, this.terrain.water, this.terrain.shrubs, this.terrain.tufts);
    s.add(this.fire.flames.mesh, this.fire.glows.mesh, this.fire.sparks.mesh);
    s.add(this.smoke.batch.mesh);
    // ── M3.7 B: world detail ──
    s.add(this.props.mesh);
    s.add(this.juice.puffs.mesh, this.juice.glows.mesh, this.juice.rings.mesh);
    s.add(this.actors.group);
    s.add(this.refuge.group);
    this.overlay = new Overlay(host);
    this.post = new Post(gl, s, this.rig.camera);
    // ── M3.7 A: light and grade ──
    this.sunShadow = new SunShadow(this.sun, SUN_DIR);
    s.add(this.treeBlobs.mesh);
    this.terrain.ground.receiveShadow = true;
    for (const m of this.forest.meshes) m.receiveShadow = m.name.endsWith('-0');
    // Casters (draw budget): the fox torso and the rabbit bodies, one shadow draw each (the first lit mesh of
    // each kind; not outlines, halos or sprite batches). Trees via Forest.setShadows; props: B sets castShadow.
    let foxCast = false;
    let rabbitCast = false;
    this.actors.group.traverse((o) => {
      if (!(o instanceof Mesh) || !(o.material instanceof MeshLambertMaterial)) return;
      const inst = o instanceof InstancedMesh;
      if (inst && !rabbitCast) rabbitCast = o.castShadow = true;
      else if (!inst && !foxCast) foxCast = o.castShadow = true;
    });
    const canvas = gl.domElement;
    canvas.addEventListener('webglcontextlost', this.onLost);
    canvas.addEventListener('webglcontextrestored', this.onRestored);
    this.syncSize();
    this.applyTier();
  }

  /** `signal` aborts a slow start (load timeout): the partial renderer is torn down and `create` rejects. */
  static async create(host: HTMLElement, opts: RendererOptions, signal?: AbortSignal): Promise<ThreeRenderer> {
    signal?.throwIfAborted();
    // No default-framebuffer MSAA: anti-aliasing comes from the composer target per tier (Low: none).
    const gl = new WebGLRenderer({ antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false });
    gl.outputColorSpace = SRGBColorSpace;
    gl.toneMapping = NeutralToneMapping;
    gl.toneMappingExposure = 1;
    gl.info.autoReset = false;
    // ── M4.5 A2 (A8): actor materials carry a waterline clip plane (actors.ts `waterClip`). ──
    gl.localClippingEnabled = true;
    // ── M3.7 A: one sun shadow map (High). r187 folded PCFSoft into PCF (Vogel-disk soft taps, radius-driven). ──
    gl.shadowMap.enabled = true;
    gl.shadowMap.type = PCFShadowMap;
    gl.shadowMap.autoUpdate = false;
    gl.setClearColor(0x1d3b4a, 1);
    const canvas = gl.domElement;
    canvas.setAttribute('aria-hidden', 'true');
    canvas.classList.add('stage-canvas');
    host.appendChild(canvas);
    let r: ThreeRenderer | undefined;
    let onAbort: (() => void) | undefined;
    try {
      r = new ThreeRenderer(gl, host, opts.callbacks, opts);
      // Compile every program up front so the first frames don't hitch. compileAsync can
      // hang on some drivers, so an abort wins the race and we clean up below.
      const aborted = new Promise<never>((_, reject) => {
        onAbort = () => reject(signal?.reason ?? new Error('3D view start aborted'));
        if (signal?.aborted) onAbort();
        else signal?.addEventListener('abort', onAbort, { once: true });
      });
      // compileAsync skips invisible objects, and the fire/smoke batches hide while empty, so
      // the first flame used to compile its programs mid-run (a ~1.3 s hitch, item 5). Show
      // everything for the compile, then restore.
      const hidden: Object3D[] = [];
      r.scene.traverse((o) => {
        if (!o.visible) {
          hidden.push(o);
          o.visible = true;
        }
      });
      try {
        await Promise.race([gl.compileAsync(r.scene, r.rig.camera), aborted]);
      } finally {
        for (const o of hidden) o.visible = false;
      }
      if (opts.debug) r.diag = await import('./diagnostics');
      return r;
    } catch (err) {
      // Leave no partial 3D state behind: the 2D fallback must be the only canvas.
      if (r) r.destroy();
      else {
        gl.dispose();
        gl.forceContextLoss();
        canvas.remove();
      }
      throw err;
    } finally {
      if (onAbort) signal?.removeEventListener('abort', onAbort);
    }
  }

  setFlags(f: RenderFlags): void {
    this.flags.reducedMotion = f.reducedMotion;
    this.flags.reducedFlash = f.reducedFlash;
  }

  setTouchLayout(touch: boolean): void {
    this.touch = touch;
  }

  setQuality(q: QualitySetting): void {
    if (q === this.quality) return;
    this.quality = q;
    const next = this.tiers.setSetting(q);
    if (next !== this.tier) {
      this.tier = next;
      this.applyTier();
    }
  }

  private applyTier(): void {
    const caps: TierCaps = QUALITY[this.tier];
    this.frame.caps = caps;
    this.frame.art = ART.TIER[this.tier];
    const dev = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    this.dpr = Math.min(dev, this.coarse ? caps.dprPhone : caps.dprDesktop);
    // ── M3.7 A: decision #27, High on a desktop Retina screen renders at 1.25 (2× p95 missed 25 ms) ──
    if (this.tier === 'high' && !this.coarse && dev >= 2) this.dpr = Math.min(this.dpr, HIGH_RETINA_DPR);
    this.gl.setPixelRatio(this.dpr);
    this.gl.setSize(this.w, this.h, false);
    // ── M3.7 A: grade / god rays / shadow method per tier ──
    this.post.setTier(caps, this.frame.art);
    this.forest.setAlphaToCoverage(this.post.enabled && caps.msaa > 0);
    const map = this.frame.art.shadows === 'map';
    this.sun.castShadow = map;
    this.forest.setShadows(map);
    this.post.setSize(this.w, this.h, this.dpr);
  }

  private syncSize(): void {
    const w = Math.max(1, this.host.clientWidth);
    const h = Math.max(1, this.host.clientHeight);
    if (w === this.w && h === this.h) return;
    this.w = w;
    this.h = h;
    this.gl.setSize(w, h, false);
    this.post.setSize(w, h, this.dpr);
    this.rig.resize(w, h);
    setLookViewport(w, h); // ── M4.5 A1: contour px → clip ──
    this.sky.view.set(w, h);
    this.tiers.resettle();
  }

  resetRun(world: World): void {
    this.world = world;
    this.fire.reset();
    this.juice.reset();
    this.linesOn = false;
    this.linesArm = 0;
    this.speed = 0;
    this.nearT0 = -99;
    this.fbT0 = -1;
    this.meadowId = -1;
    this.meadowT0 = -1;
    this.fbShown = false;
    this.actors.reset();
    this.refuge.reset();
    this.smoke.reset();
    // ── M3.7 B: world detail ──
    this.props.reset();
    this.trees.reset();
    this.resolvedAt.clear();
    this.spotUntil = this.focusUntil = -1;
    this.leaveT = -1;
    this.lastHeat = 0;
    this.wasDashing = false;
    this.n = 0;
    this.insetN = 0;
    this.insetA = 0;
    this.insetId = -1;
    this.skyAnchor.insetSky.drawn = false;
    if (world.seed !== this.lastSeed) {
      this.lastSeed = world.seed;
      this.ridges.setSeed(world.seed);
    }
    this.syncSize();
    this.rig.snap(world.fox.x, world.terrain);
    this.tiers.resettle();
  }

  onEvent(e: GameEvent, world: World): void {
    switch (e.type) {
      case 'followerJoined': {
        const r = world.followers.rabbits.find((x) => x.id === e.id);
        if (r) this.actors.recruitRing(r.x, r.y);
        break;
      }
      case 'emberDropped':
        this.actors.dropRing(e.x, world.terrain.heightAt(e.x));
        break;
      case 'refugeBanked':
        this.actors.refugeBanked(e.refugeId);
        this.refuge.banked(e.refugeId);
        this.resolvedAt.set(e.refugeId, world.time);
        break;
      case 'refugeEntered':
        this.refuge.entered(e.refugeId);
        break;
      case 'meadowQualified':
        this.meadowId = e.refugeId;
        this.meadowT0 = this.clock;
        break;
      case 'refugeFailed':
        this.refuge.failed(e.refugeId);
        this.resolvedAt.set(e.refugeId, world.time);
        break;
      case 'sheltered': {
        const d = world.refuges.get(e.refugeId)?.def;
        if (d && e.n === 1) {
          this.focusX = (d.x0 + d.x1 + 1) / 2;
          this.focusUntil = this.clock + FRAMING.SHELTER_HOLD_S;
        }
        break;
      }
      case 'spotFire': {
        const fromTree = world.terrain.treeAtCol(Math.floor(e.fromX));
        const fy = world.terrain.heightAt(e.fromX) + (fromTree ? fromTree.height * 0.8 : 4);
        this.fire.spotArc(e.fromX, fy, e.toX, world.terrain.heightAt(e.toX));
        this.spotX = e.toX;
        this.spotUntil = this.clock + FRAMING.SPOT_HOLD_S;
        break;
      }
      default:
        break;
    }
  }

  feelLevels(speed: number): void {
    this.feelOn = true;
    this.speed = speed;
  }

  /** M3 feel cues: juice particles, camera kicks, and the §4.1b / D6 / D7 story beats. */
  cue(c: FeelCue): void {
    const world = this.world;
    if (!world || this.destroyed) return;
    const t = world.terrain;
    const pose = this.pose;
    const rm = this.flags.reducedMotion;
    switch (c.type) {
      case 'land': {
        const ppm = this.rig.ppm;
        this.juice.land(pose.x, t.heightAt(pose.x), 0.3, c.i, c.surface);
        if (!rm && c.i >= FEEL.KICK_LAND_MIN_I && ppm > 0) this.rig.kick((FEEL.KICK_LAND_PX * c.i) / ppm);
        if (!rm && c.tier === 'hard') this.rig.addTrauma(0.12);
        break;
      }
      case 'dash':
        this.juice.dash(pose.x, pose.y, pose.facing);
        this.rig.widen(FEEL.FOV_DASH_DEG, 0);
        break;
      case 'emberPicked':
        this.juice.emberFlash(pose.x - pose.facing * 0.45 * this.rig.actorScale, pose.y + 0.9 * this.rig.actorScale);
        break;
      case 'emberDropped':
        this.juice.backburnLit(c.x, t.heightAt(c.x));
        break;
      case 'followerJoined':
        this.juice.followerPop(c.x, t.heightAt(c.x));
        break;
      case 'refugeBanked': {
        const d = world.refuges.get(c.refugeId)?.def;
        if (d) this.juice.bankedBurst((d.x0 + d.x1 + 1) / 2, d.waterY, d.x1 - d.x0 + 1);
        break;
      }
      case 'nearMiss':
        this.nearT0 = this.clock;
        this.nearPeak = Math.min(1, c.strength);
        break;
      case 'firebreak':
        if (!this.fbShown) {
          this.fbShown = true;
          this.fbX = (c.x0 + c.x1 + 1) / 2;
          this.fbT0 = this.clock;
        }
        break;
      case 'fireStopped':
        this.fire.gutter(c.x0);
        this.juice.gutter(c.x0, t.heightAt(c.x0));
        // Keep the stopped front and the gap on screen (pull back toward it).
        this.focusX = c.x0 + 1;
        this.focusUntil = this.clock + 4;
        break;
      case 'sparksJumped':
        this.fire.jumpArc(c.fromX, c.toX);
        this.spotX = c.toX;
        this.spotUntil = this.clock + FRAMING.SPOT_HOLD_S * 1.5;
        break;
      case 'rabbitsEscaping': {
        const d = world.refuges.get(c.refugeId)?.def;
        if (d) {
          this.focusX = (d.x0 + d.x1 + 1) / 2;
          this.focusUntil = this.clock + 3.5;
        }
        break;
      }
      default:
        break;
    }
  }

  render(world: World, mode: RenderMode, alpha: number, frameDt: number, frameMs: number = frameDt * 1000): void {
    if (this.lost || this.destroyed) return;
    this.lastFrameMs = frameMs;
    this.world = world;
    this.syncSize();
    // Already capped by the loop (RENDER.MAX_ANIM_DT; lifted with ?catchup=1 so presentation keeps pace with the sim).
    const dt = frameDt;
    const animDt = mode === 'paused' ? 0 : dt;
    const title = mode === 'title';
    this.lastMode = mode;
    this.clock += animDt;
    this.time.value = this.clock;
    const terrain = world.terrain;
    const pose = this.pose;
    const rig = this.rig;
    const rm = this.flags.reducedMotion;
    const fire = world.fire;
    const frontX = !title && fire.burningCount > 0 ? fire.frontX + 1 : null;

    // ── tiers ──
    const visible = typeof document === 'undefined' || document.visibilityState === 'visible';
    const ev = this.tiers.sample(frameMs, mode === 'play' && !world.over && visible);
    if (ev === 'down' && this.tiers.tier !== this.tier) {
      this.tier = this.tiers.tier;
      this.applyTier();
      this.callbacks.onTierChange(this.tier);
    } else if (ev === 'fallback') this.callbacks.onFallbackRequest();

    // ── pose & camera ──
    let insetLive = this.insetA > 0;
    if (title) {
      pose.x = TITLE_FOX_X;
      pose.y = terrain.heightAt(TITLE_FOX_X);
      pose.vx = pose.vy = 0;
      pose.grounded = true;
      pose.dashing = false;
      pose.soakT = 0;
      pose.inWater = false;
      pose.leaveT = -1;
      pose.facing = 1;
      pose.slope = terrain.slopeAt(TITLE_FOX_X);
      rig.title(terrain, TITLE_FOX_X, animDt, rm);
      insetLive = false;
    } else {
      foxPose(world.fox, alpha, terrain, pose);
      if (world.over) {
        if (this.leaveT < 0) {
          this.leaveT = 0;
          this.leaveX = pose.x;
          this.leaveY = pose.y;
        }
        this.leaveT = Math.min(LEAVE_S, this.leaveT + animDt);
        const t = this.leaveT;
        pose.x = this.leaveX + 6 * t;
        pose.y = this.leaveY + 7 * t - 4 * t * t;
        pose.vx = 6;
        pose.vy = 7 - 8 * t;
        pose.grounded = false;
        pose.leaveT = t / LEAVE_S;
      } else {
        pose.leaveT = -1;
        if (animDt > 0) {
          rig.follow(
            terrain,
            pose.x,
            pose.y,
            pose.vx,
            { frontX, spotX: this.clock < this.spotUntil ? this.spotX : null, focusX: this.clock < this.focusUntil ? this.focusX : null, insetLive },
            animDt,
            rm,
          );
        }
        if (world.fox.heat >= 0.85 && this.lastHeat < 0.85) rig.addTrauma(0.35);
        if (pose.dashing && !this.wasDashing) rig.addTrauma(0.1);
      }
      this.lastHeat = world.fox.heat;
      this.wasDashing = pose.dashing;
      // Speed lines latch on sustained top speed (hysteresis + arming delay), feel on only.
      const v = Math.abs(world.fox.vx);
      if (!this.feelOn || world.over || mode !== 'play') {
        this.linesOn = false;
        this.linesArm = 0;
      } else if (!this.linesOn) {
        this.linesArm = v >= FEEL.LINES_ON ? this.linesArm + animDt : 0;
        if (this.linesArm >= FEEL.LINES_ARM_S) this.linesOn = true;
      } else if (v < FEEL.LINES_OFF) {
        this.linesOn = false;
        this.linesArm = 0;
      }
      rig.widen(0, this.linesOn ? FEEL.FOV_SPEED_DEG * this.speed : 0);
      rig.update(animDt, mode, !rm, rm);
    }

    // ── nearness & atmosphere ──
    const nRaw = title ? 0 : nearness3d(world.fox.x - (fire.burningCount > 0 ? fire.frontX + 1 : world.director.lastFrontX));
    this.n += (nRaw - this.n) * (1 - Math.exp(-animDt / RENDER.NEARNESS_TAU));
    if (title) this.n = 0;
    const n = this.n;
    atmosphere(n, this.atm);
    const f = this.frame;
    f.world = world;
    f.title = title;
    f.time = this.clock;
    f.dt = animDt;
    f.alpha = alpha;
    f.n = n;
    f.wind = title ? 1 : world.wind;
    if (title) Object.assign(f.weather, createWeatherVisual());
    else applyWeather(f.weather, world.weather, world.director.wind, world.smoke.veil, animDt, this.flags.reducedFlash);
    this.fog.uFoxX.value = pose.x;
    f.frontX = frontX;
    f.camX = rig.camX;
    f.camY = rig.camY;
    f.camDist = rig.dist;
    f.aspect = rig.aspect;
    f.viewL = rig.left;
    f.viewR = rig.right;
    this.writeColors();

    // ── inset pick (needs the main view range) ──
    const active = !title && !world.over;
    if (active) insetCandidates(world.refuges.all(), this.resolvedAt, world.time, this.cands);
    else this.cands.length = 0;
    // Main content window first: the inset only picks refuges that fit in the column budget beside it.
    const half = halfWidthAt(f, -70);
    this.room.c0 = Math.floor(rig.tx - half);
    this.room.c1 = Math.ceil(rig.tx + half);
    const want = active ? pickInsetRefuge(this.cands, rig.left, rig.right, this.room) : null;
    this.project(pose.x, pose.y, 0);
    const rect = insetRect(this.w, this.h, rig.uiScale, this.touch, this.v.x, this.rect);
    const target = want !== null && rect.visible ? 1 : 0;
    if (target === 1 && want !== null) this.insetId = want;
    const fade = rm ? 0.12 : INSET.FADE_S;
    this.insetA = target ? Math.min(1, this.insetA + dt / fade) : Math.max(0, this.insetA - dt / fade);
    let insetRef = this.insetId >= 0 && this.insetA > 0 && rect.visible ? (world.refuges.get(this.insetId) ?? null) : null;

    // ── content window ──
    const win = contentWindow(this.room.c0, this.room.c1, insetRef ? insetRef.def : null, GRID_COLS, this.win);
    if (insetRef && !win.inset) {
      // A fading-out refuge that no longer fits: cut it rather than show unbuilt sky.
      insetRef = null;
      this.insetA = 0;
    }
    this.insetFramedLast = insetRef ? insetFramed(insetRef.def, win.c0, win.c1) : null;
    f.c0 = win.c0;
    f.c1 = win.c1;

    // ── scene modules ──
    this.applyAtmosphere(n, true);
    this.updateForestUniforms();
    this.syncFlameFx(rm);
    this.forest.begin();
    this.backdrop.update(f, rig.camera, this.w);
    this.terrain.update(f);
    // ── M3.7 B: world detail ──
    this.props.update(f);
    this.trees.update(f);
    this.forest.end();
    this.ridges.update(f, this.ridgeLight);
    this.anchorSky(rig.camera, f.camX, this.w, this.h, n, false);
    this.fire.update(f, true);
    this.smoke.update(f);
    this.juice.reducedMotion = rm;
    this.juice.reducedFlash = this.flags.reducedFlash;
    if (!title && this.linesOn && animDt > 0) this.juice.speedLines(pose.x, pose.y, pose.vx, Math.max(0.2, this.speed), animDt);
    this.juice.update(f);
    this.input.pose = pose;
    this.input.foxVisible = pose.leaveT < 1;
    this.input.carried = !title && world.embers.carried ? world.embers.carried.life : -1;
    this.input.scale = rig.actorScale;
    if (title) {
      const r = this.titleRabbit[0];
      if (r) r.y = r.prevY = terrain.heightAt(TITLE_RABBIT_X);
      this.actors.update(f, this.input, this.titleRabbit, NO_REFUGES, []);
      this.refuge.update(f, [], rig.left, rig.right);
    } else {
      this.actors.update(f, this.input, world.followers.rabbits, world.refuges, world.embers.drifts);
      this.refuge.update(f, world.refuges.all(), rig.left, rig.right);
    }

    // Screen-space overlay: low smoke, vignette, off-screen front glow.
    let edge = 0;
    if (frontX !== null && frontX < rig.left) {
      const breathe = this.flags.reducedFlash ? 1 : 0.85 + 0.15 * Math.sin(this.clock * 2.2);
      edge = (0.3 + 0.4 * n) * breathe * Math.max(0, 1 - (rig.left - frontX) / 60);
    }
    // Near-miss: a brief extra vignette (fast in, slow out), softer in reduced flash.
    const na = this.clock - this.nearT0;
    const peak = this.flags.reducedFlash ? FEEL.VIGNETTE_PEAK_RF : FEEL.VIGNETTE_PEAK;
    const near = na < 0 || na > 0.7 ? 0 : peak * this.nearPeak * (na < 0.08 ? na / 0.08 : 1 - (na - 0.08) / 0.62);
    // ── M3.7 A: light and grade (vignette moves into the grade pass when post runs) ──
    const vig = this.lightAndGrade(n, frontX, animDt, title);
    this.sky.setOverlay(Math.min(1, vig + near), n > 0.5 ? this.atm.hazeFrontAlpha * 0.6 : 0, edge * 0.6);

    // Heat shimmer band (High, not reduced motion).
    if (this.frame.caps.shimmer && !rm && frontX !== null) {
      const gy = terrain.heightAt(frontX - 1);
      this.project(frontX - FIRE_FX.SHIMMER_BEHIND, gy, 0);
      const x0 = this.v.x / this.w;
      this.project(frontX + FIRE_FX.SHIMMER_AHEAD, gy + FIRE_FX.SHIMMER_TOP_M, 0);
      const x1 = this.v.x / this.w;
      const top = 1 - this.v.y / this.h;
      this.post.setShimmer(this.clock, x0, x1, top, 0.4 + 0.6 * Math.min(1, fire.burningCount / 40));
    } else this.post.setShimmer(this.clock, 0, 0, 0, 0);

    // ── draw ──
    const gl = this.gl;
    gl.info.reset();
    this.post.render(this.scene, rig.camera);

    if (insetRef) {
      const d = insetRef.def;
      const xc = (d.x0 + d.x1 + 1) / 2;
      const ni = frontX === null ? 0 : nearness3d(xc - frontX);
      this.insetN += (ni - this.insetN) * (1 - Math.exp(-dt / 0.6));
      this.insetView.aim(xc, d.waterY, animDt, rm, rect.w / rect.h);
      this.applyAtmosphere(this.insetN, false);
      this.anchorSky(this.insetView.camera, xc, rect.w, rect.h, this.insetN, true);
      this.sky.overlay.visible = false;
      this.backdrop.fg.visible = false;
      const k = Math.min(this.dpr, 1.5);
      this.insetView.renderScene(gl, this.scene, rect.w * k, rect.h * k);
      this.sky.overlay.visible = true;
      this.backdrop.fg.visible = true;
      this.insetView.composite(gl, rect.x, rect.y, rect.w, rect.h, this.h, this.insetA, 10 * Math.min(1, rig.uiScale));
      this.applyAtmosphere(n, true);
      this.anchorSky(rig.camera, f.camX, this.w, this.h, n, false);
    } else this.insetN = 0;
    // ── M4.5 A1: debug perimeter probe, measured on this exact frame ──
    if (this.probeReq) {
      const done = this.probeReq;
      this.probeReq = null;
      const t = this.actors.probeTargets();
      done(probeActors(gl, this.scene, rig.camera, { ...t, boxes: this.rabbitBoxes(), names: this.actors.rabbitKinds }));
    }
    // ── M4.5 A1 fix: async contrast sensor on the finished frame (real ground L behind each actor) ──
    if (!this.sensor) {
      const ctx = gl.getContext();
      this.sensor = new ContrastSensor(typeof WebGL2RenderingContext !== 'undefined' && ctx instanceof WebGL2RenderingContext ? ctx : null);
      this.actors.sensedBgL = this.sensor.bgL;
    }
    if (!title) this.sensor.tick(() => this.senseBoxes(), this.w, this.h, gl.domElement.width / Math.max(1, this.w));
    this.overlay.setInset(insetRef !== null, rect.x, rect.y, rect.w, rect.h, this.insetA, insetRef, insetRef ? this.refuge.dangerOf(insetRef.def.id) : 0, rm);

    // Markers (DOM) above each visible refuge.
    let mi = 0;
    if (!title) {
      for (const r of world.refuges) {
        if (mi >= this.overlay.markerCap) break;
        const d = r.def;
        if (d.x1 < rig.left - 2 || d.x0 > rig.right + 2) continue;
        const bob = rm ? 0 : 0.1 * Math.sin(this.clock * Math.PI + d.id);
        this.project((d.x0 + d.x1 + 1) / 2, d.waterY + 3.2 * rig.actorScale * 0.6 + bob, 0);
        if (this.v.z > 1) continue;
        this.overlay.marker(mi++, { refuge: r, x: this.v.x, y: this.v.y, danger: this.refuge.dangerOf(d.id), bankAge: this.refuge.bankAge(d.id), failAge: this.refuge.failAge(d.id) }, rig.uiScale);
      }
    }
    this.overlay.endMarkers(mi);
    // §4.1b: "Firebreak" label floats over the gap for ~8 s, once per run.
    let fbA = 0;
    if (!title && this.fbT0 >= 0) {
      const age = this.clock - this.fbT0;
      fbA = age < 0.4 ? age / 0.4 : age < 7 ? 1 : Math.max(0, 1 - (age - 7) / 1);
      if (fbA > 0) {
        const lift = rm ? 0 : 0.15 * Math.min(1, age / 0.4);
        this.project(this.fbX, terrain.heightAt(this.fbX) + 2.4 + lift, 0);
        if (this.v.z > 1 || this.v.x < -40 || this.v.x > this.w + 40) fbA = 0;
      }
    }
    this.overlay.firebreak(this.v.x, this.v.y, fbA, rig.uiScale);
    this.overlay.meadowLabel(this.v.x, this.v.y, this.meadowLabelAlpha(world, title, rm), rig.uiScale);

    this.drawCalls = gl.info.render.calls;
    this.triangles = gl.info.render.triangles;
    this.project(this.actors.foxFeet.x, this.actors.foxFeet.y, this.actors.foxFeet.z);
    const fy = this.v.y;
    this.project(this.actors.foxTop.x, this.actors.foxTop.y, this.actors.foxTop.z);
    this.foxPx = Math.abs(fy - this.v.y);
  }

  private foxBox(): [number, number, number] {
    this.project(this.actors.foxFeet.x, this.actors.foxFeet.y, this.actors.foxFeet.z);
    const x = this.v.x;
    const feet = this.v.y;
    this.project(this.actors.foxTop.x, this.actors.foxTop.y, this.actors.foxTop.z);
    return [x, this.v.y, feet];
  }

  private rabbitBoxes(): number[] {
    const p = this.actors.rabbitPts;
    const out: number[] = [];
    for (let i = 0; i + 3 < p.length; i += 4) {
      this.project(p[i] ?? 0, p[i + 1] ?? 0, p[i + 2] ?? 0);
      const x = this.v.x;
      const feet = this.v.y;
      this.project(p[i] ?? 0, p[i + 3] ?? 0, p[i + 2] ?? 0);
      out.push(x, this.v.y, feet);
    }
    return out;
  }

  /** Project a world point into CSS px (result in `this.v`; z > 1 means behind the camera). */
  private project(x: number, y: number, z: number): void {
    const v = this.v.set(x, y, z).project(this.rig.camera);
    v.x = (v.x * 0.5 + 0.5) * this.w;
    v.y = (0.5 - v.y * 0.5) * this.h;
  }

  // ── M3.7 A: light and grade ──
  /**
   * Per frame: shadow-map fit (High) or Medium tree blobs, the LUT blend and vignette (§E.3–E.4),
   * and god rays (§D.7, High). Returns the vignette α the overlay still has to draw (Low only).
   */
  private lightAndGrade(n: number, frontX: number | null, dt: number, title: boolean): number {
    const f = this.frame;
    const rig = this.rig;
    const rf = this.flags.reducedFlash;
    const rm = this.flags.reducedMotion;
    const world = f.world;
    // Shadows.
    if (f.art.shadows === 'map') {
      this.sunShadow.fit(rig.camX, rig.camY, n);
      this.gl.shadowMap.needsUpdate = true;
    }
    const blobs = this.treeBlobs;
    blobs.begin(this.tier, n);
    if (blobs.cap > 0) {
      const t = world.terrain;
      const fire = title ? null : world.fire;
      const x0 = rig.left - 4;
      const x1 = rig.right + 4;
      for (const tree of t.trees) {
        if (tree.x < x0 || tree.x > x1) continue;
        if (fire && fire.cellState(tree.col, LAYER.CANOPY) === CELL_BURNT) continue;
        blobs.push(tree.x, t.heightAt(tree.x), treeZ(tree.height), tree.height, 0);
      }
    }
    blobs.end();
    // Grade blend; reduced flash slew-limits g to 0.5/s (no fast whole-screen swings).
    const gT = gradeBlend(n);
    this.gradeG = rf ? this.gradeG + Math.max(-0.5 * dt, Math.min(0.5 * dt, gT - this.gradeG)) : gT;
    if (title) this.gradeG = gT;
    const V = ART.VIGNETTE;
    const vigHex = lerp3(V.calm, V.calm, V.fire, Math.min(1, n));
    const vA = vignetteAlpha(n);
    this.post.setGrade(this.gradeG, vigHex, vA);
    this.sky.vignette.setHex(vigHex);
    // God rays: sun disc, then (n 0.6 → 0.85) the fire front; never when reduced motion.
    let raysOn = f.art.godRays && this.post.enabled;
    if (raysOn) {
      const sun = this.sky.sun;
      let sx = sun.x;
      let sy = 1 - sun.y;
      const k = rm || frontX === null ? 0 : Math.min(1, Math.max(0, (n - 0.6) / 0.25));
      if (k > 0 && frontX !== null) {
        this.project(frontX - 1.5, world.terrain.heightAt(frontX - 1.5) + 3, 0);
        const fx = Math.min(0.9, Math.max(0.1, this.v.x / this.w));
        const fy = Math.min(0.9, Math.max(0.1, 1 - this.v.y / this.h));
        sx += (fx - sx) * k;
        sy += (fy - sy) * k;
      }
      if (sx < -0.2 || sx > 1.2) raysOn = false;
      // Smoke density proxy: smoke pool fill (EMA τ 0.5 s; 1.5 s under reduced flash).
      const fill = Math.min(1, this.smoke.batch.count / Math.max(1, this.smoke.batch.cap * 0.5));
      this.raySmoke += (fill - this.raySmoke) * (1 - Math.exp(-dt / (rf ? 1.5 : 0.5)));
      const w = 0.35 * (0.2 + 0.8 * this.raySmoke) * (rf ? 0.5 : 1);
      this.rayCol.setHex(lerp3(0xfff1d0, 0xffc58e, 0xff9a5a, n));
      this.post.setRays(raysOn, sx, sy, w, this.rayCol.r, this.rayCol.g, this.rayCol.b);
      // ── M4.5 W #8: the far floor edge (z −70) is the screen horizon; rays are masked off the ground below it. ──
      this.project(f.camX, floorY(world.terrain, f.camX, -70), -70);
      this.post.setRayHorizon(this.v.z < 1 ? 1 - this.v.y / this.h : -1);
    } else this.post.setRays(false, 0, 0, 0);
    return this.post.enabled ? 0 : vA;
  }

  /** M1 palette for this frame into linear-space Colors (setHex converts from sRGB). */
  private writeColors(): void {
    const a = this.atm;
    const c = this.frame.colors;
    c.haze.setHex(a.haze);
    c.skyHorizon.setHex(a.skyHorizon);
    // Darker, cooler crowns near the fire so point-light pools (not a global tint) carry the orange.
    c.foliage.setHex(lerp3(0x2f5a40, 0x3c4030, 0x2c1c18, a.n));
    c.trunk.setHex(a.trunk);
    c.shrub.setHex(a.shrub);
    c.grass.setHex(a.grass);
    c.groundBody.setHex(a.groundBody);
    this.gl.setClearColor(c.groundBody, 1); // M96-8: any uncovered frame bottom is ground, not teal.
    c.water.setHex(a.water);
  }

  /** Fog, sky, hemisphere, sun and exposure for nearness `n` (main view or inset-local), from ART (§A.2). */
  private applyAtmosphere(n: number, main: boolean): void {
    const a = main ? this.atm : atmosphere(n, this.insetAtm);
    const fog = this.fog;
    const F = ART.FOG;
    const S = ART.SKY;
    const L = ART.LIGHT;
    fog.uFogK.value = l3(F.k[0], F.k[1], F.k[2], n);
    fog.uFogMax.value = l3(F.max[0], F.max[1], F.max[2], n);
    fog.uFogH0.value = l3(F.h0[0], F.h0[1], F.h0[2], n);
    const nw = hazeW(n);
    fog.uFogColor.value.setHex(lerp3(F.color[0], F.color[1], F.color[2], nw));
    // M4 A11 smoke veil (design spec §6): denser, smoke-tinted fog ahead of the fox. Main view only.
    const s = main ? this.frame.weather.smoke : 0;
    fog.uSmoke.value = s;
    fog.uFogK.value += 0.012 * s;
    // ── M4.5 W13: calm haze goes blue-grey (the mid forest washed to beige); beige returns with smoke. ──
    this.sky.top.setHex(lerp3(S.top[0], S.top[1], S.top[2], n));
    this.sky.mid.setHex(lerp3(S.mid[0], S.mid[1], S.mid[2], n));
    this.sky.horizon.setHex(lerp3(S.horizon[0], S.horizon[1], S.horizon[2], n));
    // M4.94 fix: the ridge haze target follows the live sky, so ridges never read paler than a plum fire sky.
    aerialAt(1, this.sky.top, this.sky.mid, this.sky.horizon, this.ridges.aerial);
    {
      const H = ART.HAZE;
      const calm = Math.max(0, 1 - 2 * nw) * (1 - Math.min(1, Math.max(0, (s - H.smokeKeep) / 0.15)));
      if (calm > 0) fog.uFogColor.value.lerp(SMOKE_FOG.setHex(H.calm), H.k * calm);
      // ── M4.94 W13: then toward the sky's aerial colour (smoke still wins below). ──
      if (calm > 0) fog.uFogColor.value.lerp(this.ridges.aerial, ART.SKY_ANCHOR.fogToHorizon * calm);
    }
    if (s > 0) fog.uFogColor.value.lerp(SMOKE_FOG.setHex(ART.SMOKE.top[1]), 0.35 * s); // M4.5 T-fix3 P0-1 (was 0.55)
    this.sky.sunColor.setHex(lerp3(S.sunDisc[0], S.sunDisc[1], S.sunDisc[2], n));
    this.sky.haloColor.setHex(lerp3(S.haloCol[0], S.haloCol[1], S.haloCol[2], n));
    this.sky.cloudLit.setHex(lerp3(S.cloudLit[0], S.cloudLit[1], S.cloudLit[2], n));
    this.sky.cloudShade.setHex(lerp3(S.cloudShade[0], S.cloudShade[1], S.cloudShade[2], n));
    const su = this.sky.skyU;
    su.uHaloA.value = l3(S.haloA[0], S.haloA[1], S.haloA[2], n);
    su.uCloudA.value = l3(S.cloudA[0], S.cloudA[1], S.cloudA[2], n);
    su.uClouds.value = this.frame.art.clouds;
    this.sky.setCloudX(this.frame.camX, this.clock, this.frame.weather.windVis, this.flags.reducedMotion);
    this.sky.haze.setHex(a.haze);
    this.sky.edge.setHex(FIXED.frontGlow);
    this.hemi.color.setHex(lerp3(L.hemiSky[0], L.hemiSky[1], L.hemiSky[2], n));
    this.hemi.groundColor.setHex(lerp3(L.hemiGround[0], L.hemiGround[1], L.hemiGround[2], n));
    this.hemi.intensity = l3(L.hemiI[0], L.hemiI[1], L.hemiI[2], n) * HEMI_CAL;
    this.sun.color.setHex(lerp3(L.sun[0], L.sun[1], L.sun[2], n));
    const sunI = l3(L.sunI[0], L.sunI[1], L.sunI[2], n);
    this.sun.intensity = sunI * SUN_CAL;
    this.sun.position.copy(SUN_DIR).multiplyScalar(100).add(this.sun.target.position);
    this.gl.toneMappingExposure = l3(L.exposure[0], L.exposure[1], L.exposure[2], n);
    this.terrain.waterU.uLight.value = l3(1, 0.8, 0.62, n);
    this.terrain.waterU.uRefl.value.copy(this.sky.mid).lerp(this.sky.top, 0.35);
    // Ridge lighting (unfogged ShaderMaterial, same radiance as the Lambert scene).
    const rl = this.ridgeLight;
    rl.sunCol.copy(this.sun.color).multiplyScalar(this.sun.intensity / Math.PI);
    rl.hemiSky.copy(this.hemi.color).multiplyScalar(this.hemi.intensity / Math.PI);
    rl.hemiGround.copy(this.hemi.groundColor).multiplyScalar(this.hemi.intensity / Math.PI);
    rl.fogCol.copy(fog.uFogColor.value);
    rl.inscat.copy(this.sun.color).multiplyScalar(l3(F.inscatter[0], F.inscatter[1], F.inscatter[2], n) * 0.25);
    this.forest.shared.uSunK.value = sunI / L.treeSunRef;
  }

  /** M4.94: anchor the sky band and sun to the far crest as seen by `cam` (main view, or the inset at `x`). */
  private anchorSky(cam: Camera, x: number, w: number, h: number, n: number, inset: boolean): void {
    const S = ART.SKY;
    const rH = l3((S.sunR[0] * Math.min(w, h)) / h, S.sunR[1], S.sunR[2], n);
    const crest = this.ridges.farCrest(this.frame.art.ridges, this.crestP);
    this.skyAnchor.apply(this.sky, cam, crest, x, w, h, rH, l3(S.sunDiscA[0], S.sunDiscA[1], S.sunDiscA[2], n), ART.SKY_ANCHOR.cloud.oct[this.tier], inset);
  }

  /** Per-frame tree uniforms: time, wind, nearness, tier/reduced-motion switches, the two strongest fire lights. */
  private updateForestUniforms(): void {
    const u = this.forest.shared;
    const art = this.frame.art;
    const rm = this.flags.reducedMotion;
    u.uTime.value = this.clock;
    u.uWind.value = this.frame.weather.windVis;
    u.uNear.value = this.frame.n;
    u.uBark.value = art.bark;
    u.uTrans.value = art.translucency > 0 ? 1 : 0;
    u.uRimK.value = ART.SKY_ANCHOR.rim.k[this.tier];
    u.uAspTrans.value = ART.TREE_CARDS.backlight.k[this.tier];
    u.uGust.value = art.gusts && !rm ? 1 : 0;
    u.uSwayZ.value = art.swayZ && !rm ? 1 : 0;
    u.uFlutter.value = art.flutter && !rm ? 1 : 0;
    let a: PointLight | null = null;
    let b: PointLight | null = null;
    for (const l of this.lights) {
      if (l.intensity <= 0) continue;
      if (!a || l.intensity > a.intensity) {
        b = a;
        a = l;
      } else if (!b || l.intensity > b.intensity) b = l;
    }
    const k = 1 / Math.max(1, RENDER3D.LIGHT_DISTANCE);
    if (a) u.uFireL0.value.set(a.position.x, a.position.y, a.position.z, Math.min(1.5, a.intensity * k));
    else u.uFireL0.value.w = 0;
    if (b && art.translucency > 1) u.uFireL1.value.set(b.position.x, b.position.y, b.position.z, Math.min(1.5, b.intensity * k));
    else u.uFireL1.value.w = 0;
  }

  /** §D.2/§F.1/§H flame switches: octaves and tear by tier, frozen turbulence (RM), gentler cores and flicker (RF). */
  private syncFlameFx(rm: boolean): void {
    const art = this.frame.art;
    const fx = this.fire.fx;
    fx.uOct.value = art.flameOct;
    fx.uTear.value = art.tear ? 1 : 0;
    fx.uFrozen.value = rm ? 1 : 0;
    fx.uCoreK.value = this.flags.reducedFlash ? 0.7 : 1;
    fx.uFlick.value = this.flags.reducedFlash ? 0 : 1;
    this.fire.streaks = art.streaks;
  }

  // ── M4.5 A1: debug perimeter probe (scripts/m45-actor-shots.mjs via window.__ember.probeActors) ──
  private probeReq: ((r: ReturnType<typeof probeActors>) => void) | null = null;
  // ── M4.5 A1 fix: contrast sensor ──
  private sensor: ContrastSensor | null = null;
  private senseBoxes(): SenseBox[] {
    const out: SenseBox[] = [];
    // ── M4.5 A2: box widths come from each family's look row (`senseW`), no species literals ──
    const SENSE_W = 0.6;
    const A = this.actors;
    if (A.foxRoot.visible) {
      const [cx, top, feet] = this.foxBox();
      out.push({ key: A.foxLook.key, cx, top, feet, wk: A.foxLook.spec.senseW ?? SENSE_W });
    }
    const b = this.rabbitBoxes();
    const kinds = A.rabbitKinds;
    for (let i = 0; i + 2 < b.length; i += 3) {
      const key = kinds[i / 3];
      if (key === undefined) continue;
      out.push({ key, cx: b[i] ?? 0, top: b[i + 1] ?? 0, feet: b[i + 2] ?? 0, wk: A.looks[key].spec.senseW ?? SENSE_W });
    }
    return out;
  }
  /** Measure every drawn actor's perimeter contrast on the next drawn frame (spec §2.5). Debug only. */
  actorProbe(): ReturnType<typeof probeActors> {
    return new Promise((res) => {
      this.probeReq = (r) => void r.then(res);
    });
  }

  // ── M5: typed test diagnostics. The producer reads only `diagSource`; its chunk (`diag`) is loaded by `create` only with ?debug=1 ──
  private diag: typeof import('./diagnostics') | null = null;
  private diagSource(): ThreeDiagSource {
    const { tier, lastMode: mode, n, clock, fbT0, insetFramedLast: insetFramed, drawCalls, triangles, foxPx, lastFrameMs: frameMs, gl, rig, post, sky, skyAnchor, sun, terrain, props, treeBlobs, smoke, forest, ridges, actors, fire, backdrop } = this;
    return { tier, mode, n, clock, fbT0, insetId: this.insetA > 0 ? this.insetId : -1, insetFramed, drawCalls, triangles, foxPx, frameMs, gl, rig, post, sky, skyAnchor, sun, art: this.frame.art, terrain, props, treeBlobs, smoke, forest, ridges, actors, fire, backdrop, foxBox: () => this.foxBox(), rabbitBoxes: () => this.rabbitBoxes() };
  }
  get debugInfo(): RendererDebugInfo {
    return readThreeDebugInfo(this.diagSource());
  }
  diagnostics(opts?: DiagnosticsOptions): ThreeDiagnostics {
    if (!this.diag) throw new Error('3D diagnostics are debug-only (?debug=1)');
    return this.diag.readThreeDiagnostics(this.diagSource(), opts);
  }
  syncGpu(): void {
    if (!this.lost) gpuFence(this.gl);
  }
  snapCamera(world: World): void {
    this.rig.snap(world.fox.x, world.terrain);
  }
  projectToScreen(points: readonly (readonly [number, number, number])[]): ScreenPoint[] {
    return this.rig.projectToScreen(points);
  }

  /** Fade the meadow label like the firebreak one (in 0.4 s, hold, out 1 s), projecting it into `this.v`. */
  private meadowLabelAlpha(world: World, title: boolean, rm: boolean): number {
    const ref = this.meadowId >= 0 ? world.refuges.get(this.meadowId) : undefined;
    if (title || !ref || this.meadowT0 < 0) return 0;
    const age = this.clock - this.meadowT0;
    const a = age < 0.4 ? age / 0.4 : age < 7 ? 1 : Math.max(0, 1 - (age - 7) / 1);
    if (a <= 0) return 0;
    const d = ref.def;
    const lift = rm ? 0 : 0.15 * Math.min(1, age / 0.4);
    this.project((d.x0 + d.x1) / 2, d.waterY + 2.4 + lift, 0);
    return this.v.z > 1 || this.v.x < -40 || this.v.x > this.w + 40 ? 0 : a;
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    const canvas = this.gl.domElement;
    canvas.removeEventListener('webglcontextlost', this.onLost);
    canvas.removeEventListener('webglcontextrestored', this.onRestored);
    this.backdrop.dispose();
    this.sensor?.dispose(); // ── M4.5 A1 ──
    this.ridges.dispose();
    this.forest.dispose();
    this.terrain.dispose();
    this.trees.dispose();
    this.fire.flames.dispose();
    this.fire.glows.dispose();
    this.fire.sparks.dispose();
    this.smoke.dispose();
    // ── M3.7 B: world detail ──
    this.props.dispose();
    this.juice.dispose();
    this.actors.dispose();
    this.refuge.dispose();
    this.sky.dispose();
    this.insetView.dispose();
    this.post.dispose();
    // ── M3.7 A ──
    this.treeBlobs.dispose();
    this.overlay.dispose();
    for (const l of this.lights) l.dispose();
    this.hemi.dispose();
    this.sun.dispose();
    this.gl.dispose();
    // Release the GL context now rather than at GC, so a swap or fallback never holds two.
    this.gl.forceContextLoss();
    canvas.remove();
  }
}
