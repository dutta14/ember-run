/**
 * Shown means drawn (S1.1 decision 3): every value the Characters workspace lists under an animal changes what at least
 * one of that animal's states draws. Each value is set to a clearly different in-range value, the stage rebuilds, and
 * a signature of the drawn scene (world and instance matrices, geometry attributes, material colours and uniforms, the
 * shader text looks inline) is compared with the animal's baseline at every second sim step of each state, in every
 * light. No pixels: the stage renders on a recording fake `WebGLRenderer`, as `stage.test.ts` does.
 */
import { describe, expect, it, vi } from 'vitest';
import type { BufferAttribute, Color, InstancedBufferGeometry, InstancedMesh, Material, Mesh, Object3D, Scene } from 'three';

const rec = vi.hoisted(() => ({ scene: null as Scene | null }));

vi.mock('three', async (importOriginal) => {
  const t = await importOriginal<typeof import('three')>();
  class FakeWebGLRenderer {
    constructor() {
      const data: Record<string, unknown> = { domElement: document.createElement('canvas'), toneMappingExposure: 1, info: { programs: [] }, shadowMap: { enabled: false } };
      const impl: Record<string, (...a: never[]) => unknown> = {
        render: (scene: Scene) => {
          rec.scene = scene;
        },
        getContext: () => null,
      };
      return new Proxy(data, {
        get: (o, p) => (typeof p === 'symbol' ? undefined : (impl[p] ?? (p in o ? o[p] : () => undefined))),
        set: (o, p, v) => ((o[p as string] = v), true),
      });
    }
  }
  return { ...t, WebGLRenderer: FakeWebGLRenderer };
});

const { ShaderLib } = await import('three');
const { SIM } = await import('../config/rules/engine');
const { ANIMALS, LIGHT_IDS, states, tunables, createStage, disposeStage, valueOf } = await import('./index');
// The raw write: the sweep rebuilds the stage itself, once per state.
const { setValue } = await import('./registry');
type Animal = (typeof ANIMALS)[number];
type Tunable = ReturnType<typeof tunables>[number];
type Stage = Awaited<ReturnType<typeof createStage>>;

/** Values that cannot change a drawn frame in the studio, each with its reason and decision row. Kept empty. */
const ALLOWED: Readonly<Record<string, string>> = {};

/** Signatures are taken every this many sim steps through each state (every other frame at 60 Hz). */
const EVERY = 2;

/** A running FNV-1a hash of numbers, quantised so float noise below 1e-5 never counts as a change. */
class Hash {
  private h = 2166136261;
  n(v: number): void {
    const q = Number.isFinite(v) ? Math.round(v * 1e5) : 0x7fffffff;
    this.h = Math.imul(this.h ^ (q | 0), 16777619) >>> 0;
    this.h = Math.imul(this.h ^ ((q / 4294967296) | 0), 16777619) >>> 0;
  }
  s(text: string): void {
    for (let i = 0; i < text.length; i++) this.h = Math.imul(this.h ^ text.charCodeAt(i), 16777619) >>> 0;
  }
  arr(a: ArrayLike<number>, n = a.length): void {
    for (let i = 0; i < n; i++) this.n(a[i] ?? 0);
  }
  get value(): number {
    return this.h;
  }
}

type Uniforms = Record<string, { value: unknown }>;

/** A uniform value of any kind used here (number, colour, vector, matrix). */
function hashValue(h: Hash, v: unknown): void {
  if (typeof v === 'number' || typeof v === 'boolean') h.n(Number(v));
  else if (Array.isArray(v)) for (const x of v) hashValue(h, x);
  else if (v && typeof v === 'object') {
    const o = v as { toArray?: () => number[]; elements?: ArrayLike<number> };
    if (o.elements) h.arr(o.elements);
    else if (typeof o.toArray === 'function') h.arr(o.toArray());
  }
}

/** Three's built-in shader a material compiles from, so `onBeforeCompile`'s text replacements (inlined values) apply. */
const LIBS: Readonly<Record<string, keyof typeof ShaderLib>> = { MeshLambertMaterial: 'lambert', MeshBasicMaterial: 'basic', MeshStandardMaterial: 'standard', MeshPhongMaterial: 'phong', MeshDepthMaterial: 'depth' };

/** The uniforms and shader text a material's `onBeforeCompile` installs (materials are new per build: computed once each). */
const compiled = new WeakMap<Material, { uniforms: Uniforms; text: number }>();
function compiledOf(m: Material): { uniforms: Uniforms; text: number } {
  let c = compiled.get(m);
  if (!c) {
    const own = m as Material & { vertexShader?: string; fragmentShader?: string };
    const lib = LIBS[m.type];
    const src = (lib ? ShaderLib[lib] : undefined) ?? { vertexShader: own.vertexShader ?? '', fragmentShader: own.fragmentShader ?? '' };
    const shader = { uniforms: {} as Uniforms, vertexShader: src.vertexShader, fragmentShader: src.fragmentShader, defines: {} };
    m.onBeforeCompile(shader as never, null as never);
    const h = new Hash();
    h.s(shader.vertexShader + shader.fragmentShader + JSON.stringify(shader.defines));
    c = { uniforms: shader.uniforms, text: h.value };
    compiled.set(m, c);
  }
  return c;
}

/** Attribute checksums, kept by version: geometry is rebuilt per build, instanced data rewritten per frame. */
const sums = new WeakMap<BufferAttribute, { version: number; n: number; sum: number }>();
function attrSum(a: BufferAttribute, n: number): number {
  const c = sums.get(a);
  if (c && c.version === a.version && c.n === n) return c.sum;
  const h = new Hash();
  h.arr(a.array, Math.min(a.array.length, n * a.itemSize));
  sums.set(a, { version: a.version, n, sum: h.value });
  return h.value;
}

function materialsOf(o: Object3D): Material[] {
  const m = (o as Partial<Mesh>).material;
  return m ? (Array.isArray(m) ? m : [m]) : [];
}

/** A signature of everything the last render drew: equal when nothing drawn changed. */
function signature(): number {
  const scene = rec.scene;
  if (!scene) throw new Error('nothing rendered');
  scene.updateMatrixWorld(true);
  const h = new Hash();
  scene.traverseVisible((o) => {
    h.arr(o.matrixWorld.elements);
    const inst = o as InstancedMesh;
    if (inst.isInstancedMesh) {
      h.n(inst.count);
      h.n(attrSum(inst.instanceMatrix, inst.count));
      if (inst.instanceColor) h.n(attrSum(inst.instanceColor, inst.count));
    }
    const geo = (o as Partial<Mesh>).geometry;
    if (geo) {
      const ig = geo as InstancedBufferGeometry;
      for (const [name, a] of Object.entries(geo.attributes)) {
        h.s(name);
        const perInstance = ig.isInstancedBufferGeometry && (a as { isInstancedBufferAttribute?: boolean }).isInstancedBufferAttribute;
        h.n(attrSum(a as BufferAttribute, perInstance ? ig.instanceCount : a.count));
      }
      if (ig.isInstancedBufferGeometry) h.n(ig.instanceCount);
    }
    for (const m of materialsOf(o)) {
      if (!m.visible) continue;
      const mm = m as Material & { color?: Color; emissive?: Color; uniforms?: Uniforms };
      h.n(m.opacity);
      if (mm.color) h.arr(mm.color.toArray());
      if (mm.emissive) h.arr(mm.emissive.toArray());
      const c = compiledOf(m);
      h.n(c.text);
      for (const u of [mm.uniforms ?? {}, c.uniforms]) {
        for (const [name, x] of Object.entries(u)) {
          h.s(name);
          hashValue(h, x.value);
        }
      }
    }
  });
  return h.value;
}

/**
 * The animal's signatures at the fixed times of every state it has; with `base`, stops at the first that differs.
 * Each state starts on a freshly built stage: a replay resets the actors' springs but not all of their memory (the
 * fox's gait phase, the looks' smoothed mood), so two plays of a state on one view can differ (S1.1 R2).
 */
async function sweep(stage: Stage, animal: Animal, base?: readonly number[]): Promise<number[]> {
  const out: number[] = [];
  for (const light of LIGHT_IDS) {
    stage.applyLight(light);
    for (const s of states(animal).filter((x) => x.available)) {
      stage.setState(s.id);
      stage.setTime(0);
      await stage.rebuild();
      const steps = Math.floor(s.duration / SIM.DT);
      for (let i = EVERY; i <= steps; i += EVERY) {
        stage.setTime(i * SIM.DT);
        stage.render();
        const sig = signature();
        out.push(sig);
        if (base && base[out.length - 1] !== sig) return out;
      }
    }
  }
  return out;
}

/**
 * Clearly different values inside the slider's range: three quarters of the way to each end, the far end first (a
 * cap or clamp only shows from one side); colours inverted.
 */
function probeValues(t: Pick<Tunable, 'kind' | 'value' | 'range'>): number[] {
  if (t.kind === 'color') return [t.value ^ 0xa0a0a0];
  const span = Math.max(1, Math.abs(t.value));
  const [lo, hi] = t.range ?? [t.value - span, t.value + span];
  const ends = Math.abs(hi - t.value) >= Math.abs(t.value - lo) ? [hi, lo] : [lo, hi];
  const out: number[] = [];
  for (const end of ends) {
    const v = t.value + 0.75 * (end - t.value);
    const p = t.kind !== 'int' ? v : Math.round(v) === t.value ? end : Math.round(v);
    if (Math.abs(p - t.value) > 1e-9 && !out.includes(p)) out.push(p);
  }
  return out;
}

/** Whether some probe value of `t` changes a frame of the animal's states (the live value is put back after). */
async function changes(stage: Stage, animal: Animal, base: readonly number[], t: Tunable): Promise<boolean> {
  const was = valueOf(t.key);
  try {
    for (const v of probeValues(t)) {
      setValue(t.key, v);
      const got = await sweep(stage, animal, base);
      if (got.length !== base.length || got.some((x, i) => x !== base[i])) return true;
    }
    return false;
  } finally {
    setValue(t.key, was);
  }
}

/** Every value listed under `animal` that leaves all of its states drawn the same. */
async function undrawn(stage: Stage, animal: Animal): Promise<string[]> {
  stage.setAnimal(animal);
  const base = await sweep(stage, animal);
  expect(new Set(base).size, `${animal}'s states and times draw distinct frames`).toBeGreaterThan(1);
  const missed: string[] = [];
  for (const t of tunables(animal)) {
    if (ALLOWED[t.key]) continue;
    if (!(await changes(stage, animal, base, t))) missed.push(t.key);
  }
  expect(await sweep(stage, animal), `${animal} draws its baseline again once every value is back`).toEqual(base);
  return missed;
}

describe('shown means drawn (S1.1 decision 3)', () => {
  for (const animal of ANIMALS) {
    it(`every value listed under the ${animal} changes a frame one of its states draws`, async () => {
      const stage = await createStage(document.createElement('canvas'), { animal });
      try {
        expect(await undrawn(stage, animal)).toEqual([]);
      } finally {
        disposeStage(stage);
      }
    }, 120_000);
  }

  it('allowlists only values the workspace lists', () => {
    const listed = new Set(ANIMALS.flatMap((a) => tunables(a).map((t) => t.key)));
    for (const k of Object.keys(ALLOWED)) expect(listed.has(k), k).toBe(true);
  });
});
