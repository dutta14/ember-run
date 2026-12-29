/**
 * A signature of what a stage drew, for tests that run it on a recording fake `WebGLRenderer` (no pixels): equal when
 * nothing drawn changed. Covers world and instance matrices, geometry attributes, material opacity and colours, the
 * compiled shader text (values a shader inlines) and the uniforms that text declares, skipping a rim's colour, power
 * or height while its intensity is zero (S1.1 decision 11).
 */
import { ShaderChunk, ShaderLib, type BufferAttribute, type Color, type InstancedBufferGeometry, type InstancedMesh, type Material, type Mesh, type Object3D } from 'three';

/** A running FNV-1a hash of numbers, quantised (to 32 bits: drawn values are far below 2^31 / QUANT). */
class Hash {
  private static readonly OFFSET = 2166136261;
  private static readonly PRIME = 16777619;
  /** Float noise below 1 / QUANT never counts as a change. */
  private static readonly QUANT = 1e5;
  private h = Hash.OFFSET;
  n(v: number): void {
    this.step(Number.isFinite(v) ? Math.round(v * Hash.QUANT) : -1);
  }
  s(text: string): void {
    for (let i = 0; i < text.length; i++) this.step(text.charCodeAt(i));
  }
  private step(x: number): void {
    this.h = Math.imul(this.h ^ (x | 0), Hash.PRIME) >>> 0;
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

const num = (u: Uniforms, name: string): number => {
  const v = u[name]?.value;
  return typeof v === 'number' ? v : 1;
};

/**
 * Uniforms the actor lit shader only uses multiplied by an intensity (look/materials.ts `LIT_BODY`): while that is
 * zero they can't change a pixel. The ember's position and colour are scaled by its `w`.
 */
const GATES: Readonly<Record<string, (u: Uniforms) => number>> = {
  uWarmCol: (u) => num(u, 'uWarmI'),
  uWarmPow: (u) => num(u, 'uWarmI'),
  uCoolCol: (u) => num(u, 'uCoolI'),
  uCoolPow: (u) => num(u, 'uCoolI'),
  uBacklitCol: (u) => num(u, 'uBacklit'),
  uSoakCol: (u) => num(u, 'uSoak'),
  uLegCol: (u) => num(u, 'uLegI'),
  uLegPow: (u) => num(u, 'uLegI'),
  uLegH: (u) => num(u, 'uLegI'),
  uEmberCol: (u) => (u.uEmber?.value as { w?: number } | undefined)?.w ?? 1,
  uEmber: (u) => (u.uEmber?.value as { w?: number } | undefined)?.w ?? 1,
};

/** Three's built-in shader a material compiles from, so `onBeforeCompile`'s text replacements (inlined values) apply. */
const LIBS: Readonly<Record<string, keyof typeof ShaderLib>> = { MeshLambertMaterial: 'lambert', MeshBasicMaterial: 'basic', MeshStandardMaterial: 'standard', MeshPhongMaterial: 'phong', MeshDepthMaterial: 'depth' };

/** `#include <chunk>` lines replaced by the chunk, recursively, so uniform declarations inside chunks are seen. */
function resolveIncludes(text: string): string {
  return text.replace(/^[ \t]*#include +<([\w.]+)>/gm, (_, name: string) => resolveIncludes((ShaderChunk as Record<string, string>)[name] ?? ''));
}

interface Compiled {
  uniforms: Uniforms;
  text: number;
  /** Uniform names the compiled vertex and fragment text declare. */
  declared: ReadonlySet<string>;
}

/** The uniforms and shader text a material's `onBeforeCompile` installs (materials are new per view: computed once each). */
const compiled = new WeakMap<Material, Compiled>();
function compiledOf(m: Material): Compiled {
  let c = compiled.get(m);
  if (!c) {
    const own = m as Material & { vertexShader?: string; fragmentShader?: string };
    const lib = LIBS[m.type];
    const src = (lib ? ShaderLib[lib] : undefined) ?? { vertexShader: own.vertexShader ?? '', fragmentShader: own.fragmentShader ?? '' };
    const shader = { uniforms: {} as Uniforms, vertexShader: src.vertexShader, fragmentShader: src.fragmentShader, defines: {} };
    m.onBeforeCompile(shader as never, null as never);
    const h = new Hash();
    h.s(shader.vertexShader + shader.fragmentShader + JSON.stringify(shader.defines));
    const text = resolveIncludes(shader.vertexShader + '\n' + shader.fragmentShader);
    const declared = new Set([...text.matchAll(/\buniform\s+(?:(?:lowp|mediump|highp)\s+)?\w+\s+(\w+)/g)].map((x) => x[1] ?? ''));
    c = { uniforms: shader.uniforms, text: h.value, declared };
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

function hashObject(h: Hash, o: Object3D): void {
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
    const all: Uniforms = { ...mm.uniforms, ...c.uniforms };
    for (const name of Object.keys(all).sort()) {
      if (!c.declared.has(name)) continue;
      const gate = GATES[name];
      h.s(name);
      if (gate && gate(all) === 0) continue;
      hashValue(h, all[name]?.value);
    }
  }
}

/** Whether `o` and every parent up to the root are visible. */
function shown(o: Object3D): boolean {
  for (let p: Object3D | null = o; p; p = p.parent) if (!p.visible) return false;
  return true;
}

/** A signature of `root` as last drawn; with `only`, of just those objects (and what they hold). */
export function sceneSignature(root: Object3D, only?: readonly Object3D[]): number {
  root.updateMatrixWorld(true);
  const h = new Hash();
  for (const o of only ?? [root]) if (shown(o)) o.traverseVisible((x) => hashObject(h, x));
  return h.value;
}
