import {
  CircleGeometry,
  Color,
  DirectionalLight,
  HemisphereLight,
  MathUtils,
  Mesh,
  MeshLambertMaterial,
  NeutralToneMapping,
  PerspectiveCamera,
  PlaneGeometry,
  Scene as ThreeScene,
  SRGBColorSpace,
  Vector3,
  Vector4,
  WebGLRenderer,
  type Material,
  type Object3D,
} from 'three';
import { RENDER3D } from '../config/look/camera';
import { SIM } from '../config/rules/engine';
import { TERRAIN } from '../config/rules/world';
import { parseManifest } from '../content/manifest';
import { ContentRegistry } from '../content/registry';
import { createFoxPose, type FoxPose } from '../render/shared/view3d';
import type { ActorInput } from '../render/three/actors/parts';
import { ActorsView } from '../render/three/actors/view';
import { createContentLoader, type ContentLoader } from '../render/three/content/loader';
import { createFrame, type Frame } from '../render/three/frame';
import { setLookViewport } from '../render/three/look';
import { createFogUniforms, type FogUniforms } from '../render/three/materials';
import { createRefuge, type Refuge } from '../sim/refuges';
import type { World } from '../sim/world';
import { applyLight, lightInputs, type LightId, type Tier } from './lights';
import { changedKeys, savedValueOf, setValue, valueOf, type Animal } from './registry';
import { STUDIO_STAGE as S } from './settings';
import { groundAt, inStream, isAvailable, sceneAt, states, type Scene, type StateId } from './states';

/**
 * The single-actor stage (S1 architecture §3, decision 4): the game's own `ActorsView` (fox actor, follower placement
 * and pose, species builders, materials) driven by a minimal frame, under the studio's orbit camera. One stage owns
 * one canvas; compare runs a second stage in `saved` mode, which swaps the saved values in around everything it does.
 */

export interface Orbit {
  /** Degrees around the animal (0 = side on). */
  yaw: number;
  /** Degrees above the horizon. */
  pitch: number;
  /** Multiple of the default distance (lower is closer). */
  zoom: number;
}

export interface StageOptions {
  /** `saved` draws the values on disk instead of the live ones (compare's "Saved" pane). */
  mode?: 'live' | 'saved';
  animal?: Animal;
  state?: StateId;
  light?: LightId;
  tier?: Tier;
  pixelRatio?: number;
}

/** The camera a stage starts with. */
export function defaultOrbit(): Orbit {
  return { yaw: S.yaw, pitch: S.pitch, zoom: 1 };
}

/** The visual manifest's species entries (the stage draws nothing else), keyed as `parseManifest` expects. */
function speciesManifest(): ContentRegistry {
  const files = import.meta.glob<unknown>('../../content/species/*.json', { eager: true, import: 'default' });
  const keyed: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(files)) keyed[k.replace(/^(\.\.\/)+/, '/')] = v;
  return new ContentRegistry(parseManifest(keyed, {}, null));
}

/** The flat ground, and a stream (bed, banks and surface) for the water states. */
class Props {
  readonly group: Object3D[];
  private readonly land: Mesh;
  private readonly banks: Mesh[];
  private readonly bed: Mesh;
  private readonly water: Mesh;
  private readonly mats: Material[];

  constructor(fogless: boolean) {
    const ground = new MeshLambertMaterial({ color: S.ground, fog: !fogless });
    const bed = new MeshLambertMaterial({ color: S.bed });
    const water = new MeshLambertMaterial({ color: S.water, transparent: true, opacity: S.waterAlpha, depthWrite: false });
    this.mats = [ground, bed, water];
    const flat = (m: Mesh, y: number): Mesh => {
      m.rotation.x = -Math.PI / 2;
      m.position.y = y;
      return m;
    };
    const w = S.streamHalf;
    const span = 2 * S.groundR;
    this.land = flat(new Mesh(new CircleGeometry(S.groundR, S.groundSegs), ground), 0);
    this.banks = [-1, 1].map((side) => {
      const m = flat(new Mesh(new PlaneGeometry(S.groundR - w, span), ground), 0);
      m.position.x = side * (w + (S.groundR - w) / 2);
      return m;
    });
    this.bed = flat(new Mesh(new PlaneGeometry(2 * w, span), bed), -TERRAIN.WATER_DEPTH);
    this.water = flat(new Mesh(new PlaneGeometry(2 * w, span), water), 0);
    this.water.renderOrder = S.waterOrder;
    this.group = [this.land, ...this.banks, this.bed, this.water];
  }

  show(stream: boolean): void {
    this.land.visible = !stream;
    for (const b of this.banks) b.visible = stream;
    this.bed.visible = stream;
    this.water.visible = stream;
  }

  dispose(): void {
    for (const m of this.group) if (m instanceof Mesh) m.geometry.dispose();
    for (const m of this.mats) m.dispose();
  }
}

/** The minimal world the actor code reads: time, a flat terrain with an optional stream, the fox's x and its riders. */
interface StageWorld {
  time: number;
  terrain: { heightAt(x: number): number; isWater(col: number): boolean };
  fox: { x: number };
  followers: { carried: number[] };
}

/**
 * Every stage builds from the one shared live config, and a saved stage swaps its saved values in across awaits, so
 * builds from all stages run one at a time: a live build never reads a saved stage's swapped values (S1 decision 28).
 */
let building: Promise<unknown> = Promise.resolve();
function oneAtATime<T>(fn: () => Promise<T>): Promise<T> {
  const run = building.then(fn, fn);
  building = run.catch(() => undefined);
  return run;
}

export class Stage {
  readonly gl: WebGLRenderer;
  readonly camera = new PerspectiveCamera(S.fov, 1, S.near, S.far);
  private readonly scene = new ThreeScene();
  private readonly fog: FogUniforms = createFogUniforms();
  private readonly ember = { uEmber: { value: new Vector4() }, uEmberCol: { value: new Color() } };
  private readonly hemi = new HemisphereLight();
  private readonly sun = new DirectionalLight();
  private readonly props = new Props(true);
  private readonly registry = speciesManifest();
  private readonly pose: FoxPose = createFoxPose();
  private readonly clock = { value: 0 };
  private readonly world: StageWorld = {
    time: 0,
    terrain: { heightAt: (x) => groundAt(this.cur?.stream ?? false, x), isWater: (c) => (this.cur?.stream ?? false) && inStream(c) },
    fox: { x: 0 },
    followers: { carried: [] },
  };
  private readonly refuge: Refuge = createRefuge({ kind: 'stream', id: S.refugeId, x0: -S.streamHalf, x1: S.streamHalf, bedY: -TERRAIN.WATER_DEPTH, waterY: 0 });
  private readonly refuges = { get: (id: number): Refuge | undefined => (id === S.refugeId ? this.refuge : undefined) };
  private f: Frame;
  private view: ActorsView | null = null;
  private loader: ContentLoader | null = null;
  private cur: Scene | null = null;
  private t = 0;
  private stepped = -1;
  private generation = 0;
  private queue: Promise<void> = Promise.resolve();
  private pending: Promise<void> | null = null;
  private disposed = false;
  private readonly target = new Vector3();
  private framedHeight = 1;
  private orbit: Orbit = defaultOrbit();
  readonly mode: 'live' | 'saved';
  animal: Animal;
  state: StateId;
  light: LightId;
  tier: Tier;

  private constructor(canvas: HTMLCanvasElement, o: StageOptions) {
    this.mode = o.mode ?? 'live';
    this.animal = o.animal ?? 'fox';
    this.state = o.state ?? 'run';
    this.light = o.light ?? 'calm';
    this.tier = o.tier ?? 'high';
    const gl = (this.gl = new WebGLRenderer({ canvas, antialias: true, alpha: false, stencil: false }));
    gl.outputColorSpace = SRGBColorSpace;
    gl.toneMapping = NeutralToneMapping;
    gl.localClippingEnabled = true;
    gl.setClearColor(S.clear, 1);
    gl.setPixelRatio(o.pixelRatio ?? 1);
    this.scene.add(this.hemi, this.sun, this.sun.target, ...this.props.group);
    this.f = this.newFrame();
  }

  /** A stage drawing `animal` in `state` on `canvas`, ready to render. */
  static async create(canvas: HTMLCanvasElement, o: StageOptions = {}): Promise<Stage> {
    const s = new Stage(canvas, o);
    await s.rebuild();
    return s;
  }

  private newFrame(): Frame {
    const f = createFrame(this.tier, { reducedMotion: false, reducedFlash: false });
    f.world = this.world as unknown as World;
    f.title = false;
    f.alpha = 1;
    f.c0 = -S.groundR;
    f.c1 = S.groundR;
    f.viewL = -S.groundR;
    f.viewR = S.groundR;
    return f;
  }

  /** Runs `fn` with the saved values in place of the live ones (saved mode only), then puts the live ones back. */
  private withValues<T>(fn: () => T): T {
    if (this.mode === 'live') return fn();
    const keys = changedKeys();
    const live = keys.map((k) => valueOf(k));
    for (const k of keys) setValue(k, savedValueOf(k));
    try {
      return fn();
    } finally {
      keys.forEach((k, i) => setValue(k, live[i] ?? valueOf(k)));
    }
  }

  private async withValuesAsync<T>(fn: () => Promise<T>): Promise<T> {
    if (this.mode === 'live') return fn();
    const keys = changedKeys();
    const live = keys.map((k) => valueOf(k));
    for (const k of keys) setValue(k, savedValueOf(k));
    try {
      return await fn();
    } finally {
      keys.forEach((k, i) => setValue(k, live[i] ?? valueOf(k)));
    }
  }

  /**
   * Rebuilds the animal (new content and view) so values read at construction show; queued, so rebuilds never overlap.
   * The old view keeps drawing until the new one is ready.
   */
  rebuild(): Promise<void> {
    this.queue = this.queue.then(() => this.build());
    return this.queue;
  }

  /** A value changed: rebuild once after the current one (any number of calls before it starts make one rebuild). */
  invalidate(): Promise<void> {
    if (!this.pending) {
      this.pending = this.queue.then(() => {
        this.pending = null;
        return this.build();
      });
      this.queue = this.pending;
    }
    return this.pending;
  }

  private async build(): Promise<void> {
    if (this.disposed) return;
    const gen = ++this.generation;
    const loader = createContentLoader(this.registry, { fog: this.fog, ember: this.ember });
    // Species are procedural, so preload settles in microtasks: no frame of the other stage can run inside the swap.
    const view = await oneAtATime(() =>
      this.withValuesAsync(async () => {
        await loader.preload(this.tier);
        return new ActorsView(this.fog, this.clock, false, loader, this.ember);
      }),
    );
    if (this.disposed || gen !== this.generation) {
      view.dispose();
      loader.destroy();
      return;
    }
    // Shader text inlines some values (rim powers, ember radius): a new key per build makes three compile it again.
    view.group.traverse((o) => {
      const mats = (o as Partial<Mesh>).material;
      for (const m of Array.isArray(mats) ? mats : mats ? [mats] : []) {
        const base = m.customProgramCacheKey.bind(m);
        m.customProgramCacheKey = () => `${base()}|studio${gen}`;
      }
    });
    const old = this.view;
    const oldLoader = this.loader;
    if (old) this.scene.remove(old.group);
    this.view = view;
    this.loader = loader;
    this.scene.add(view.group);
    old?.dispose();
    oldLoader?.destroy();
    this.f.caps = this.newFrame().caps;
    this.replay(this.t, true);
  }

  setAnimal(a: Animal): void {
    if (a === this.animal) return;
    this.animal = a;
    if (!isAvailable(a, this.state)) this.state = 'run';
    this.replay(0, true);
  }

  setState(s: StateId): void {
    if (!isAvailable(this.animal, s)) throw new Error(`${this.animal} has no ${s} in the game`);
    this.state = s;
    this.replay(0, true);
  }

  /** Length of the current state (s). */
  duration(): number {
    return states(this.animal).find((s) => s.id === this.state)?.duration ?? 1;
  }

  get loops(): boolean {
    return states(this.animal).find((s) => s.id === this.state)?.loop ?? true;
  }

  time(): number {
    return this.t;
  }

  /** Shows the state at time t (s), clamped to its length; going back replays from the start, since actors keep memory. */
  setTime(t: number): void {
    const d = this.duration();
    const at = Math.max(0, Math.min(d, t));
    if (at < this.t) this.replay(at, false);
    else this.stepTo(at);
  }

  /** Moves play on by `dt` real seconds at `speed`; wraps when looping, else stops at the end. Returns true at the end. */
  advance(dt: number, speed: number, loop: boolean): boolean {
    const d = this.duration();
    let t = this.t + dt * speed;
    if (t >= d) {
      if (!loop) {
        this.stepTo(d);
        return true;
      }
      t %= d;
      this.replay(t, false);
      return false;
    }
    this.stepTo(t);
    return false;
  }

  applyLight(id: LightId): void {
    this.light = id;
    this.replay(this.t, false);
  }

  /** A new tier rebuilds the animal at that tier's detail and caps. */
  applyTier(tier: Tier): Promise<void> {
    if (tier === this.tier) return this.queue;
    this.tier = tier;
    return this.rebuild();
  }

  applyCamera(o: Partial<Orbit>): Orbit {
    this.orbit = { ...this.orbit, ...o };
    this.orbit.pitch = Math.max(S.pitchMin, Math.min(S.pitchMax, this.orbit.pitch));
    this.orbit.zoom = Math.max(S.zoomMin, Math.min(S.zoomMax, this.orbit.zoom));
    return { ...this.orbit };
  }

  get cameraOrbit(): Orbit {
    return { ...this.orbit };
  }

  /** Canvas size in CSS pixels. */
  resize(w: number, h: number): void {
    this.gl.setSize(w, h, false);
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
    setLookViewport(w, h);
  }

  render(): void {
    if (!this.view || this.disposed) return;
    this.follow();
    const o = this.orbit;
    const yaw = MathUtils.degToRad(o.yaw);
    const pitch = MathUtils.degToRad(o.pitch);
    const narrow = Math.max(1, S.fitAspect / Math.max(S.minAspect, this.camera.aspect));
    const dist = this.framedHeight * S.distK * o.zoom * narrow;
    this.camera.position.set(this.target.x + dist * Math.sin(yaw) * Math.cos(pitch), this.target.y + dist * Math.sin(pitch), this.target.z + dist * Math.cos(yaw) * Math.cos(pitch));
    this.camera.lookAt(this.target);
    this.withValues(() => {
      this.gl.toneMappingExposure = applyLight(this.light, this.f, { hemi: this.hemi, sun: this.sun, fog: this.fog });
      this.gl.render(this.scene, this.camera);
    });
  }

  /** What the stage drew last: the fox's root visibility and each follower's [x, feetY, z, topY]. */
  drawn(): { fox: boolean; followers: readonly number[] } {
    return { fox: this.view?.foxRoot.visible ?? false, followers: this.view?.rabbitPts ?? [] };
  }

  private replay(t: number, reframe: boolean): void {
    const view = this.view;
    if (!view) {
      this.t = t;
      return;
    }
    view.reset();
    this.stepped = -1;
    this.t = 0;
    this.stepTo(t);
    if (reframe) this.frame();
  }

  /** Steps the actor code in fixed sim steps from the last step to t. */
  private stepTo(t: number): void {
    const view = this.view;
    this.t = t;
    if (!view) return;
    const last = Math.floor(t / SIM.DT + S.stepSlack);
    this.withValues(() => {
      for (let i = this.stepped + 1; i <= last; i++) this.step(view, i * SIM.DT, i === 0);
    });
    this.stepped = last;
  }

  private step(view: ActorsView, t: number, first: boolean): void {
    const f = this.f;
    const sc = (this.cur = sceneAt(this.animal, this.state, t, this.pose));
    sc.pose.soakT = lightInputs(this.light).soak;
    this.world.time = t;
    this.world.followers.carried = sc.carried;
    this.clock.value = t;
    f.time = t;
    f.dt = SIM.DT;
    applyLight(this.light, f, { hemi: this.hemi, sun: this.sun, fog: this.fog });
    this.props.show(sc.stream);
    if (first && sc.banked) view.refugeBanked(S.refugeId);
    const input: ActorInput = { pose: sc.pose, foxVisible: sc.foxVisible, carried: -1, scale: RENDER3D.ACTOR_SCALE };
    view.update(f, input, sc.followers, this.refuges, []);
  }

  /** Points the camera at what is drawn now: the fox (with its rider), or the follower. */
  private frame(): void {
    const view = this.view;
    if (!view) return;
    const pts = view.rabbitPts;
    if (this.cur?.foxVisible || pts.length < 4) {
      const feet = view.foxFeet;
      const top = view.foxTop;
      this.framedHeight = Math.max(S.minFrameH, top.y - feet.y);
      this.target.set(feet.x, (feet.y + top.y) / 2, feet.z);
    } else {
      const [x = 0, y = 0, z = 0, top = 1] = pts;
      this.framedHeight = Math.max(S.minFrameH, top - y);
      this.target.set(x, (y + top) / 2, z);
    }
  }

  /** Keeps a follower that travels (fear, climb out) in view: the target tracks it across the ground, not up and down. */
  private follow(): void {
    const pts = this.view?.rabbitPts ?? [];
    if (this.cur?.foxVisible || pts.length < 4) return;
    this.target.x = pts[0] ?? this.target.x;
    this.target.z = pts[2] ?? this.target.z;
  }

  dispose(): void {
    this.disposed = true;
    this.view?.dispose();
    this.loader?.destroy();
    this.props.dispose();
    this.hemi.dispose();
    this.sun.dispose();
    this.gl.dispose();
    this.view = null;
  }
}
