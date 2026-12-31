import {
  Box3,
  CircleGeometry,
  Color,
  DirectionalLight,
  HemisphereLight,
  InstancedMesh,
  MathUtils,
  Matrix4,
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
import { firstState, groundAt, inStream, isAvailable, isSwoop, sceneAt, states, type Scene, type StateId } from './states';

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

/**
 * Gives every material of `view` a program key for build `gen`: a new key per build makes three compile each program
 * again. The rim and ember values the actor shaders inline are baked when look/materials.ts loads, so a rebuild still
 * can't change them (S1.1 R2; the registry excludes them as BAKED).
 */
const keyedMats = new WeakSet<Material>();
function keyed(view: ActorsView, gen: number): ActorsView {
  view.group.traverse((o) => {
    const mats = (o as Partial<Mesh>).material;
    for (const m of Array.isArray(mats) ? mats : mats ? [mats] : []) {
      // The fox's look belongs to the build's content, shared by every view of that build: keyed once.
      if (keyedMats.has(m)) continue;
      keyedMats.add(m);
      const base = m.customProgramCacheKey.bind(m);
      m.customProgramCacheKey = () => `${base()}|studio${gen}`;
    }
  });
  return view;
}

type Restorable = { value: unknown };

/**
 * A model handle owns its look (the fox's), shared by every view built on the loader, and the game smooths state into
 * it (backlit, backdrop, shadow, smoke weight, rim uniforms). Returns a function putting it back as it is now.
 */
function lookRestorer(loader: ContentLoader): () => void {
  const saved: (() => void)[] = [];
  for (const h of loader.drawnHandles().values()) {
    if (h.form !== 'model') continue;
    const look = h.look;
    const { backdropA, backdropOn, backlit, shadowA, smokeK } = look;
    saved.push(() => Object.assign(look, { backdropA, backdropOn, backlit, shadowA, smokeK }));
    for (const u of Object.values(look.uniforms) as Restorable[]) {
      const v = u.value;
      if (typeof v === 'number' || typeof v === 'boolean') saved.push(() => (u.value = v));
      else if (v && typeof v === 'object' && 'clone' in v && 'copy' in v) {
        const c = (v as { clone(): object }).clone();
        saved.push(() => (v as { copy(x: object): void }).copy(c));
      }
    }
  }
  return () => {
    for (const f of saved) f();
  };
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
  private readonly m4 = new Matrix4();
  private readonly box = new Box3();
  private readonly span = new Box3();
  private readonly v3 = new Vector3();
  /** Whether the swoop's framing is already sized to the parent owl (sized once: its wingbeats would pump the zoom). */
  private spanSized = false;
  private framedHeight = 1;
  /** Compare's live pane borrows the saved pane's framing, so a size change shows as a size difference. */
  private heldHeight: number | null = null;
  /** Set until the camera is framed on the animal and state: the next build frames it (value edits don't reframe). */
  private unframed = true;
  /** Puts the build's content looks (the fox's) back as built; a fresh view starts them from there. */
  private restoreLooks: () => void = () => undefined;
  /** Views replaced since the last render: disposed after it, so their shader programs pass to the new view's materials. */
  private retired: ActorsView[] = [];
  private orbit: Orbit = defaultOrbit();
  readonly mode: 'live' | 'saved';
  animal: Animal;
  state: StateId;
  light: LightId;
  tier: Tier;

  private constructor(canvas: HTMLCanvasElement, o: StageOptions) {
    this.mode = o.mode ?? 'live';
    this.animal = o.animal ?? 'fox';
    this.state = o.state ?? firstState(this.animal);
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
    const oldLoader = this.loader;
    this.restoreLooks = lookRestorer(loader);
    this.adopt(keyed(view, gen));
    this.loader = loader;
    this.flushRetired();
    oldLoader?.destroy();
    this.f.caps = this.newFrame().caps;
    this.replay(this.t, this.unframed, false);
  }

  /** Puts `view` on the stage; the one it replaces is disposed after the next render. */
  private adopt(view: ActorsView): void {
    const old = this.view;
    if (old) {
      this.scene.remove(old.group);
      this.retired.push(old);
    }
    this.view = view;
    this.scene.add(view.group);
  }

  private flushRetired(): void {
    for (const v of this.retired) v.dispose();
    this.retired = [];
  }

  /**
   * A new view from the built content, as the build made it: the game's actors keep memory a reset doesn't clear
   * (gait phase, stillness, wade and squash, smoothed mood: S1.1 R2), so every replay starts from a fresh one and the
   * same time always draws the same frame (S1.1 decision 13). Same program keys as the build's, so no shader recompiles.
   */
  private freshView(): ActorsView | null {
    const loader = this.loader;
    if (!loader) return null;
    this.restoreLooks();
    return keyed(
      this.withValues(() => new ActorsView(this.fog, this.clock, false, loader, this.ember)),
      this.generation,
    );
  }

  setAnimal(a: Animal): void {
    if (a === this.animal) return;
    this.animal = a;
    if (!isAvailable(a, this.state)) this.state = firstState(a);
    this.unframed = true;
    this.replay(0, true);
  }

  setState(s: StateId): void {
    if (!isAvailable(this.animal, s)) throw new Error(`${this.animal} has no ${s} in the game`);
    this.state = s;
    this.unframed = true;
    this.replay(0, true);
  }

  /** Frames the camera on the animal as drawn now (Reset view); value edits keep the framing, so a size change shows. */
  reframe(): void {
    this.frame();
  }

  /** The height the camera is framed to (m). */
  get frameSize(): number {
    return this.framedHeight;
  }

  /** Frames to `h` instead of this stage's own framing (compare's live pane holds the saved pane's), or its own with null. */
  holdFrameSize(h: number | null): void {
    this.heldHeight = h;
  }

  /**
   * The scene objects drawing the animal itself (its body, limbs and their outlines), not the rest of the stage. The
   * swoop draws both owls, so what each owl's values change is told apart by these (S1.1 shown-means-drawn check).
   */
  meshesOf(a: Animal): Object3D[] {
    const id = a === 'parentOwl' ? 'parent-owl' : a;
    const h = this.loader?.drawnHandles().get(id);
    const view = this.view;
    if (!view) return [];
    if (h?.form === 'model' && a !== 'fox') return this.copyRoots(id);
    if (h?.form !== 'batch') return a === 'fox' ? [view.foxRoot] : [];
    const shapes = [h.parts.body, ...h.parts.limbs.flatMap((l) => (l.lower ? [l, l.lower] : [l]))];
    const geos = new Set(shapes.flatMap((x) => (x.hull ? [x.geo, x.hull] : [x.geo])));
    return view.group.children.filter((o) => o instanceof InstancedMesh && geos.has(o.geometry));
  }

  /** The root of every skinned copy of follower content `id` drawn now (a model-form follower; the owlet from M9.985). */
  private copyRoots(id: string): Object3D[] {
    const roots = new Set<Object3D>();
    for (const m of this.view?.drawMeshes(id) ?? []) if (m.parent?.visible) roots.add(m.parent);
    return [...roots];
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
    const dist = (this.heldHeight ?? this.framedHeight) * S.distK * o.zoom * narrow;
    this.camera.position.set(this.target.x + dist * Math.sin(yaw) * Math.cos(pitch), this.target.y + dist * Math.sin(pitch), this.target.z + dist * Math.cos(yaw) * Math.cos(pitch));
    this.camera.lookAt(this.target);
    this.withValues(() => {
      this.gl.toneMappingExposure = applyLight(this.light, this.f, { hemi: this.hemi, sun: this.sun, fog: this.fog });
      this.gl.render(this.scene, this.camera);
    });
    this.flushRetired();
  }

  /**
   * What the stage drew last: the fox's root visibility, each follower's [x, feetY, z, topY] (the owlet a parent owl
   * is carrying off included), and the parent owl's, empty when it is not drawn.
   */
  drawn(): { fox: boolean; followers: readonly number[]; parent: readonly number[] } {
    const pts = this.view?.rabbitPts ?? [];
    const swoop = this.cur?.followers.some((r) => r.state === 'fetched') ?? false;
    return { fox: this.view?.foxRoot.visible ?? false, followers: swoop ? (this.bodyAt('owlet') ?? []) : pts, parent: this.bodyAt('parent-owl') ?? [] };
  }

  /**
   * World [x, feetY, z, topY] of the first drawn copy of content `id` (a batch species), or null when none is drawn.
   * The swoop pushes no follower quad (the game draws it apart from the followers), so the stage reads its instances.
   */
  private bodyAt(id: string): number[] | null {
    const h = this.loader?.drawnHandles().get(id);
    const view = this.view;
    if (h?.form === 'model') return this.copyAt(id);
    if (!view || h?.form !== 'batch') return null;
    const geo = h.parts.body.geo;
    const mesh = view.group.children.find((o): o is InstancedMesh => o instanceof InstancedMesh && o.geometry === geo);
    const mat = mesh?.material;
    if (!mesh || !mesh.visible || mesh.count < 1 || (mat && !Array.isArray(mat) && !mat.visible)) return null;
    mesh.getMatrixAt(0, this.m4);
    if (!geo.boundingBox) geo.computeBoundingBox();
    this.box.copy(geo.boundingBox ?? this.box.makeEmpty()).applyMatrix4(this.m4);
    const e = this.m4.elements;
    return [e[12] ?? 0, e[13] ?? 0, e[14] ?? 0, this.box.isEmpty() ? (e[13] ?? 0) + S.minFrameH : this.box.max.y];
  }

  /** World [x, feetY, z, topY] of the first drawn skinned copy of `id`, posed (its skinned box), or null when none is drawn. */
  private copyAt(id: string): number[] | null {
    const root = this.copyRoots(id)[0];
    if (!root) return null;
    root.updateMatrixWorld(true);
    this.box.setFromObject(root, true);
    const e = root.matrixWorld.elements;
    return [e[12] ?? 0, e[13] ?? 0, e[14] ?? 0, this.box.isEmpty() ? (e[13] ?? 0) + S.minFrameH : this.box.max.y];
  }

  /** The body the camera tracks in a swoop: the parent owl in Swoop, the owlet it picks up in Picked up. */
  private swoopBody(): number[] | null {
    if (!isSwoop(this.state)) return null;
    return this.bodyAt(this.animal === 'parentOwl' ? 'parent-owl' : 'owlet');
  }

  /**
   * World box of every drawn part of content `id` (body and limbs, so an owl's spread wings count), or null when
   * none is drawn. Only one parent owl is ever drawn, so every instance of its meshes is its own.
   */
  private extentOf(id: string): Box3 | null {
    const h = this.loader?.drawnHandles().get(id);
    const view = this.view;
    if (h?.form === 'model') {
      this.span.makeEmpty();
      for (const r of this.copyRoots(id)) this.span.union(this.box.setFromObject(r, true));
      return this.span.isEmpty() ? null : this.span;
    }
    if (!view || h?.form !== 'batch') return null;
    const geos = new Set([h.parts.body.geo, ...h.parts.limbs.flatMap((l) => (l.lower ? [l.geo, l.lower.geo] : [l.geo]))]);
    this.span.makeEmpty();
    for (const o of view.group.children) {
      if (!(o instanceof InstancedMesh) || !geos.has(o.geometry) || !o.visible) continue;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      for (let i = 0; i < o.count; i++) {
        o.getMatrixAt(i, this.m4);
        this.span.union(this.box.copy(o.geometry.boundingBox ?? this.box.makeEmpty()).applyMatrix4(this.m4));
      }
    }
    return this.span.isEmpty() ? null : this.span;
  }

  /**
   * Frames a swoop around the parent owl's full size, wings spread, so the glide in, the carry and the climb fit
   * (the owlet alone would put the camera inside the parent once it is picked up). In Swoop the camera centres on
   * the whole parent; in Picked up it stays on the owlet. Until the parent is drawn, the tracked body sets the size.
   */
  private frameSwoop(reframe: boolean): void {
    const ext = this.extentOf('parent-owl');
    const b = this.swoopBody();
    if (reframe) this.spanSized = false;
    if (ext && !this.spanSized) {
      const d = ext.getSize(this.v3);
      this.framedHeight = Math.max(S.minFrameH, d.y, Math.hypot(d.x, d.z) * S.swoopSpanK);
      this.spanSized = true;
    } else if (b && reframe) {
      this.framedHeight = Math.max(S.minFrameH, (b[3] ?? 0) - (b[1] ?? 0));
    }
    if (this.animal === 'parentOwl' && ext) ext.getCenter(this.target);
    else if (b) this.target.set(b[0] ?? 0, ((b[1] ?? 0) + (b[3] ?? 0)) / 2, b[2] ?? 0);
  }

  /** Draws the state from its start to t on a fresh view (`fresh` false: the view was just built). */
  private replay(t: number, reframe: boolean, fresh = true): void {
    const view = fresh ? this.freshView() : this.view;
    if (!view) {
      this.t = t;
      return;
    }
    if (view !== this.view) this.adopt(view);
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
    const input: ActorInput = { pose: sc.pose, foxVisible: sc.foxVisible, carried: -1, scale: RENDER3D.ACTOR_SCALE, base: RENDER3D.ACTOR_SCALE };
    view.update(f, input, sc.followers, this.refuges, []);
  }

  /** Points the camera at what is drawn now: the fox (with its rider), the follower, or the owl the swoop follows. */
  private frame(): void {
    const view = this.view;
    if (!view) return;
    this.unframed = false;
    if (isSwoop(this.state)) {
      this.frameSwoop(true);
      return;
    }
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

  /**
   * Keeps a follower that travels (fear, climb out) in view: the target tracks it across the ground, not up and down.
   * A swoop flies, so there the target tracks the owl in the air too, and holds still once it has faded out.
   */
  private follow(): void {
    if (isSwoop(this.state)) {
      this.frameSwoop(false);
      return;
    }
    const pts = this.view?.rabbitPts ?? [];
    if (this.cur?.foxVisible || pts.length < 4) return;
    this.target.x = pts[0] ?? this.target.x;
    this.target.z = pts[2] ?? this.target.z;
  }

  dispose(): void {
    this.disposed = true;
    this.flushRetired();
    this.view?.dispose();
    this.loader?.destroy();
    this.props.dispose();
    this.hemi.dispose();
    this.sun.dispose();
    this.gl.dispose();
    this.view = null;
  }
}
