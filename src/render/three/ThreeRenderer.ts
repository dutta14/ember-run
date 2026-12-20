import { Color, DirectionalLight, HemisphereLight, NeutralToneMapping, PointLight, SRGBColorSpace, Scene, Vector3, WebGLRenderer } from 'three';
import { FEEL, FIRE_FX, FRAMING, INSET, QUALITY, RENDER, RENDER3D } from '../../config';
import type { FeelCue } from '../../game/feel';
import type { Rabbit } from '../../sim/followers';
import type { GameEvent } from '../../sim/types';
import type { World } from '../../sim/world';
import type { RendererOptions } from '../createRenderer';
import { insetCandidates, insetRect, pickInsetRefuge, type InsetCandidate, type InsetRect } from '../shared/framing';
import { atmosphere, FIXED, lerp3, type Atmosphere } from '../shared/palette';
import { TierManager } from '../shared/tierManager';
import { createFoxPose, foxPose, nearness3d } from '../shared/view3d';
import type { GameRenderer, QualitySetting, QualityTier, RenderFlags, RendererCallbacks, RendererDebugInfo, RenderMode } from '../types';
import { ActorsView, type ActorInput } from './actors';
import { Backdrop } from './backdrop';
import { FireView } from './fire';
import type { Frame, FrameColors, TierCaps } from './frame';
import { halfWidthAt } from './frame';
import { InsetView } from './inset';
import { JuiceView } from './juice';
import { createFogUniforms, type FogUniforms } from './materials';
import { Overlay } from './overlay';
import { Post } from './post';
import { RefugeView } from './refuge';
import { CameraRig } from './rig';
import { SkyQuads } from './sky';
import { SmokeView } from './smoke';
import { GRID_COLS, TerrainView } from './terrain';
import { TreesView } from './trees';

const TITLE_FOX_X = 14;
const TITLE_RABBIT_X = 19;
const LEAVE_S = 0.6;
const MAX_LIGHTS = 6;
const SUN_DIR = new Vector3(0.55, 0.42, 0.72).normalize();
/**
 * Lambert indirect light is divided by π in three's physical light units; scale the
 * spec's hemisphere/sun values so a lit face lands on its M1 hex at n = 0 (calibration rule).
 */
const HEMI_CAL = Math.PI * 0.62;
const SUN_CAL = 0.42;

/** 3D sky stops [calm, amber, near]: violet zenith, cool mid, warm horizon (calm → fire). */
const SKY3D = {
  top: [0x2c3f6e, 0x3a2d55, 0x2a1424],
  mid: [0x6f93a8, 0x8a6a78, 0x7a3428],
  horizon: [0xe8d2a8, 0xf2a060, 0xff7a2e],
} as const;
/** 3D parallax ridge stops (far → near) [calm, amber, near]. */
const LAYERS3D: readonly (readonly [number, number, number])[] = [
  [0x6f8f95, 0x8a7480, 0x7a4a4c],
  [0x4f7076, 0x6a5462, 0x5e3438],
  [0x35555a, 0x4a3a46, 0x43262a],
  [0x24403f, 0x32282e, 0x2e1618],
];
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
  private readonly terrain: TerrainView;
  private readonly trees: TreesView;
  private readonly fire: FireView;
  private readonly smoke: SmokeView;
  private readonly actors: ActorsView;
  private readonly refuge: RefugeView;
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
    { id: 9999, x: TITLE_RABBIT_X, y: 0, prevX: TITLE_RABBIT_X, prevY: 0, vx: 0, state: 'idle', delaySteps: 0, refugeId: -1, scareT: 0, lineFullNotified: false, stateT: 0 } as Rabbit,
  ];
  private readonly resolvedAt = new Map<number, number>();
  private readonly cands: InsetCandidate[] = [];
  private readonly rect: InsetRect = { x: 0, y: 0, w: 0, h: 0, visible: false };
  private readonly v = new Vector3();
  private readonly cTmp = new Color();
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
  private fbShown = false;
  private world: World | null = null;
  private clock = 0;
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
      layers: [new Color(), new Color(), new Color(), new Color()],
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
      c0: 0,
      c1: 1,
      viewL: 0,
      viewR: 1,
      wind: 1,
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
    this.backdrop = new Backdrop(this.fog);
    this.terrain = new TerrainView(this.fog);
    this.trees = new TreesView(this.fog);
    this.fire = new FireView(this.fog, this.time, this.lights);
    this.smoke = new SmokeView(this.fog, this.time);
    this.actors = new ActorsView(this.fog, this.time);
    this.refuge = new RefugeView(this.fog, this.time);
    this.juice = new JuiceView(this.fog, this.time);
    this.trees.onCrownFlare = (x) => {
      if (this.lastMode === 'play' && Math.abs(x - this.pose.x) < 20) this.rig.addTrauma(0.5);
    };
    s.add(this.sky.sky, this.sky.overlay);
    for (const r of this.backdrop.ridges) s.add(r);
    s.add(this.backdrop.pines, this.backdrop.skels, this.backdrop.fg);
    s.add(this.terrain.ground, this.terrain.water, this.terrain.shrubs, this.terrain.tufts);
    s.add(this.trees.crowns, this.trees.trunks, this.trees.skels);
    s.add(this.fire.flames.mesh, this.fire.glows.mesh, this.fire.sparks.mesh);
    s.add(this.smoke.batch.mesh);
    s.add(this.juice.puffs.mesh, this.juice.glows.mesh, this.juice.rings.mesh);
    s.add(this.actors.group);
    s.add(this.refuge.group);
    this.overlay = new Overlay(host);
    this.post = new Post(gl, s, this.rig.camera);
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
      await Promise.race([gl.compileAsync(r.scene, r.rig.camera), aborted]);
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
    const dev = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    this.dpr = Math.min(dev, this.coarse ? caps.dprPhone : caps.dprDesktop);
    this.gl.setPixelRatio(this.dpr);
    this.gl.setSize(this.w, this.h, false);
    this.post.setTier(caps);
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
    this.sky.view.set(w, h);
    if (this.rig.small) this.sky.sun.set(0.8, 0.22, 0.045, this.sky.sun.w);
    else this.sky.sun.set(0.78, 0.3, 0.045, this.sky.sun.w);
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
    this.fbShown = false;
    this.actors.reset();
    this.refuge.reset();
    this.smoke.reset();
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
    if (world.seed !== this.lastSeed) {
      this.lastSeed = world.seed;
      this.backdrop.setSeed(world.seed);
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
      case 'refugeFailed':
        this.refuge.failed(e.refugeId);
        this.resolvedAt.set(e.refugeId, world.time);
        break;
      case 'sheltered': {
        const d = world.refuges[e.refugeId]?.def;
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
        const d = world.refuges[c.refugeId]?.def;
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
        const d = world.refuges[c.refugeId]?.def;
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
    this.world = world;
    this.syncSize();
    const dt = Math.min(0.1, frameDt);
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
    f.wind = title ? 1 : world.director.wind;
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
    if (active) insetCandidates(world.refuges, this.resolvedAt, world.time, this.cands);
    else this.cands.length = 0;
    const want = active ? pickInsetRefuge(this.cands, rig.left, rig.right) : null;
    this.project(pose.x, pose.y, 0);
    const rect = insetRect(this.w, this.h, rig.uiScale, this.touch, this.v.x, this.rect);
    const target = want !== null && rect.visible ? 1 : 0;
    if (target === 1 && want !== null) this.insetId = want;
    const fade = rm ? 0.12 : INSET.FADE_S;
    this.insetA = target ? Math.min(1, this.insetA + dt / fade) : Math.max(0, this.insetA - dt / fade);
    const insetRef = this.insetId >= 0 && this.insetA > 0 && rect.visible ? (world.refuges[this.insetId] ?? null) : null;

    // ── content window ──
    const half = halfWidthAt(f, -70);
    let c0 = Math.floor(rig.tx - half);
    let c1 = Math.ceil(rig.tx + half);
    if (insetRef) {
      c0 = Math.min(c0, Math.floor(insetRef.def.x0 - 70));
      c1 = Math.max(c1, Math.ceil(insetRef.def.x1 + 12));
    }
    if (c1 - c0 > GRID_COLS - 1) {
      // Keep the main view; trim the far side of the inset range.
      if (insetRef && insetRef.def.x0 < rig.tx) c0 = c1 - (GRID_COLS - 1);
      else c1 = c0 + GRID_COLS - 1;
    }
    f.c0 = c0;
    f.c1 = c1;

    // ── scene modules ──
    this.applyAtmosphere(n, true);
    this.backdrop.update(f);
    this.terrain.update(f);
    this.trees.update(f);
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
      this.actors.update(f, this.input, this.titleRabbit, [], []);
      this.refuge.update(f, [], rig.left, rig.right);
    } else {
      this.actors.update(f, this.input, world.followers.rabbits, world.refuges, world.embers.drifts);
      this.refuge.update(f, world.refuges, rig.left, rig.right);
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
    this.sky.setOverlay(Math.min(1, this.atm.vignetteAlpha + near), n > 0.5 ? this.atm.hazeFrontAlpha * 0.6 : 0, edge * 0.6);

    // Heat shimmer band (High, not reduced motion).
    if (this.frame.caps.shimmer && !rm && frontX !== null) {
      const gy = terrain.heightAt(frontX - 1);
      this.project(frontX - FIRE_FX.SHIMMER_BEHIND, gy, 0);
      const x0 = this.v.x / this.w;
      this.project(frontX + FIRE_FX.SHIMMER_AHEAD, gy + 6, 0);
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
      this.sky.overlay.visible = false;
      this.backdrop.fg.visible = false;
      const k = Math.min(this.dpr, 1.5);
      this.insetView.renderScene(gl, this.scene, rect.w * k, rect.h * k);
      this.sky.overlay.visible = true;
      this.backdrop.fg.visible = true;
      this.insetView.composite(gl, rect.x, rect.y, rect.w, rect.h, this.h, this.insetA, 10 * Math.min(1, rig.uiScale));
      this.applyAtmosphere(n, true);
    } else this.insetN = 0;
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

    this.drawCalls = gl.info.render.calls;
    this.triangles = gl.info.render.triangles;
    this.project(this.actors.foxFeet.x, this.actors.foxFeet.y, this.actors.foxFeet.z);
    const fy = this.v.y;
    this.project(this.actors.foxTop.x, this.actors.foxTop.y, this.actors.foxTop.z);
    this.foxPx = Math.abs(fy - this.v.y);
  }

  /** Project a world point into CSS px (result in `this.v`; z > 1 means behind the camera). */
  private project(x: number, y: number, z: number): void {
    const v = this.v.set(x, y, z).project(this.rig.camera);
    v.x = (v.x * 0.5 + 0.5) * this.w;
    v.y = (0.5 - v.y * 0.5) * this.h;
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
    c.water.setHex(a.water);
    // 3D ridge colours: dusky violet as the fire nears (not the 2D brown), so the far
    // layers stay lighter and cooler than the dark gameplay-row silhouettes.
    const n = a.n;
    for (let i = 0; i < 4; i++) {
      const s = LAYERS3D[i];
      if (s) c.layers[i]?.setHex(lerp3(s[0], s[1], s[2], n));
    }
  }

  /** Fog, sky, hemisphere, sun and exposure for nearness `n` (main view or inset-local). */
  private applyAtmosphere(n: number, main: boolean): void {
    const a = main ? this.atm : atmosphere(n, this.insetAtm);
    const fog = this.fog;
    fog.uFogK.value = l3(0.009, 0.012, 0.016, n);
    fog.uFogMax.value = l3(0.7, 0.74, 0.8, n);
    // Aerial perspective toward the 3D sky (cool when calm, dusky mauve-orange near the fire).
    fog.uFogColor.value.setHex(lerp3(SKY3D.mid[0], SKY3D.mid[1], SKY3D.mid[2], n)).lerp(this.cTmp.setHex(lerp3(SKY3D.horizon[0], SKY3D.horizon[1], SKY3D.horizon[2], n)), 0.35);
    // 3D sky: blue-violet zenith over a cool mid when calm; the fire warms it from the horizon up.
    this.sky.top.setHex(lerp3(SKY3D.top[0], SKY3D.top[1], SKY3D.top[2], n));
    this.sky.mid.setHex(lerp3(SKY3D.mid[0], SKY3D.mid[1], SKY3D.mid[2], n));
    this.sky.horizon.setHex(lerp3(SKY3D.horizon[0], SKY3D.horizon[1], SKY3D.horizon[2], n));
    this.sky.sunColor.setHex(lerp3(0xfff1d0, 0xffb98a, 0xff8a5a, n));
    this.sky.sun.w = 0.55 - 0.2 * n;
    this.sky.haze.setHex(a.haze);
    this.sky.edge.setHex(FIXED.frontGlow);
    this.hemi.color.setHex(lerp3(0xbcd6d2, 0xc8b4b0, 0x9a7a88, n));
    this.hemi.groundColor.setHex(lerp3(0x3a4a3a, 0x4a3226, 0x3a1c16, n));
    this.hemi.intensity = l3(0.95, 0.75, 0.5, n) * HEMI_CAL;
    this.sun.color.setHex(lerp3(0xffd9a8, 0xffb070, 0xff8050, n));
    this.sun.intensity = l3(1.7, 1.3, 0.75, n) * SUN_CAL;
    this.sun.position.copy(SUN_DIR).multiplyScalar(100).add(this.sun.target.position);
    this.gl.toneMappingExposure = 1 - 0.08 * n;
    this.terrain.waterU.uLight.value = l3(1, 0.8, 0.62, n);
    this.terrain.waterU.uRefl.value.copy(this.sky.mid).lerp(this.sky.top, 0.35);
  }
  get debugInfo(): RendererDebugInfo {
    const mem = this.gl.info.memory;
    return {
      kind: '3d',
      zoom: this.rig.zoomS.value,
      inset: this.insetA > 0 ? this.insetId : -1,
      particles: this.fire.particles + this.smoke.batch.count,
      tier: this.tier,
      drawCalls: this.drawCalls,
      triangles: this.triangles,
      lights: this.fire.activeLights,
      geometries: mem.geometries,
      textures: mem.textures,
      foxPx: Math.round(this.foxPx),
    };
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    const canvas = this.gl.domElement;
    canvas.removeEventListener('webglcontextlost', this.onLost);
    canvas.removeEventListener('webglcontextrestored', this.onRestored);
    this.backdrop.dispose();
    this.terrain.dispose();
    this.trees.dispose();
    this.fire.flames.dispose();
    this.fire.glows.dispose();
    this.fire.sparks.dispose();
    this.smoke.dispose();
    this.juice.dispose();
    this.actors.dispose();
    this.refuge.dispose();
    this.sky.dispose();
    this.insetView.dispose();
    this.post.dispose();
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
