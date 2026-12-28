import { DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, Matrix4, PlaneGeometry, Quaternion, ShaderMaterial, Vector3, type MeshLambertMaterial, type PointLight } from 'three';
import { SKY_ART } from '../../config/look/sky';
import { TREE_ART } from '../../config/look/trees';
import { RENDER3D } from '../../config/look/camera';
import type { QualityTier } from '../types';
import type { Frame } from './frame';
import type { FogUniforms } from './materials';
import { type HandleOf, kitGeometry } from './content/kit';
import { onScreen } from './content/onScreen';
import { SPECIES, type Lod, type Species } from './treeSpecies';
import { createTreeShared, treeDepthMaterial, treeMaterial, type TreeShared } from './treeMaterial';

/** Instance caps per LOD (gameplay row + B1 / B2 / B3; Low puts the gameplay row on LOD1). */
const CAP: Record<Lod, number> = { 0: 320, 1: 420, 2: 320 };

/** Soft contact shadow under near trees (owner "weird tree" report): one instanced draw. */
const CONTACT_CAP = CAP[0] + CAP[1];
const CONTACT_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
}
`;
const CONTACT_FRAG = /* glsl */ `
uniform float uA;
varying vec2 vUv;
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r2 = dot(p, p);
  if (r2 >= 1.0) discard;
  float a = (1.0 - r2) * (1.0 - r2) * uA;
  gl_FragColor = vec4(0.03, 0.04, 0.03, 1.0) * a;
}
`;

/** One tree instance, filled by the writers (gameplay row and backdrop rows) and pushed with `add`. */
interface TreeInst {
  x: number;
  y: number;
  z: number;
  H: number;
  yaw: number;
  /** x/z scale jitter (0.92…1.08) and value jitter (0.85…1). */
  sxz: number;
  value: number;
  scorch: number;
  burn: number;
  collapse: number;
  crack: number;
  swayA: number;
  swayF: number;
  phase: number;
  gap: number;
  er: number;
  eg: number;
  eb: number;
  wipe: number;
}

/** A LOD slot's per-instance attributes: `aT0`, `aT1`, `aEm`. */
type TreeAttrs = readonly [InstancedBufferAttribute, InstancedBufferAttribute, InstancedBufferAttribute];

interface Slot {
  mesh: InstancedMesh;
  t0: Float32Array;
  t1: Float32Array;
  em: Float32Array;
  attrs: TreeAttrs;
  n: number;
}

/** One LOD's draw geometry: the kit's piece with the slot's per-instance attributes (`aT0`, `aT1`, `aEm`). */
function treeGeometry(kit: HandleOf<'kit'>, lod: Lod, [a0, a1, a2]: TreeAttrs): InstancedMesh['geometry'] {
  return kitGeometry(kit, lod).setAttribute('aT0', a0).setAttribute('aT1', a1).setAttribute('aEm', a2);
}

/**
 * All procedural trees (sim row and backdrop rows) as one InstancedMesh per species × LOD
 * (≤ 9 draws, 8 in practice: B3 has no aspen). Charred trees are the same instances with
 * the crown collapsed and stubs grown in the shader, so burning never swaps meshes.
 */
export class Forest {
  readonly shared: TreeShared = createTreeShared();
  readonly meshes: InstancedMesh[] = [];
  readonly contact: InstancedMesh;
  private contactN = 0;
  private readonly slots: Slot[] = [];
  private readonly mats: MeshLambertMaterial[] = [];
  private readonly m = new Matrix4();
  private readonly q = new Quaternion();
  private readonly v = new Vector3();
  private readonly s = new Vector3();
  private readonly up = new Vector3(0, 1, 0);
  readonly tmp: TreeInst = { x: 0, y: 0, z: 0, H: 1, yaw: 0, sxz: 1, value: 1, scorch: 0, burn: 0, collapse: 0, crack: 0, swayA: 0, swayF: 0.3, phase: 0, gap: -1, er: 0, eg: 0, eb: 0, wipe: 0 };

  /** `kits`: each species' content (three distance LODs), drawn in geometry of the forest's own. */
  constructor(fog: FogUniforms, kits: Readonly<Record<Species, HandleOf<'kit'>>>) {
    const cg = new PlaneGeometry(2, 2);
    cg.rotateX(-Math.PI / 2);
    const cm = new ShaderMaterial({ vertexShader: CONTACT_VERT, fragmentShader: CONTACT_FRAG, uniforms: { uA: { value: 0.5 } }, transparent: true, depthWrite: false, premultipliedAlpha: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    this.contact = new InstancedMesh(cg, cm, CONTACT_CAP);
    this.contact.instanceMatrix.setUsage(DynamicDrawUsage);
    this.contact.frustumCulled = false;
    this.contact.count = 0;
    this.contact.renderOrder = -1;
    this.contact.name = 'tree-contact';
    for (const sp of SPECIES) {
      const mat = treeMaterial(fog, sp, this.shared);
      const depth = treeDepthMaterial(sp, this.shared);
      this.mats.push(mat);
      for (const lod of [0, 1, 2] as const) {
        const cap = CAP[lod];
        const mk = (n: number): [Float32Array, InstancedBufferAttribute] => {
          const arr = new Float32Array(cap * n);
          return [arr, new InstancedBufferAttribute(arr, n).setUsage(DynamicDrawUsage)];
        };
        const [t0, a0] = mk(4);
        const [t1, a1] = mk(4);
        const [em, a2] = mk(4);
        const attrs: TreeAttrs = [a0, a1, a2];
        const im = new InstancedMesh(treeGeometry(kits[sp], lod, attrs), mat, cap);
        im.instanceMatrix.setUsage(DynamicDrawUsage);
        im.instanceColor = new InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3).setUsage(DynamicDrawUsage);
        im.frustumCulled = false;
        im.count = 0;
        im.visible = false;
        im.customDepthMaterial = depth;
        im.castShadow = lod === 0;
        im.name = `tree-${sp}-${lod}`;
        this.meshes.push(im);
        this.slots.push({ mesh: im, t0, t1, em, attrs, n: 0 });
      }
    }
  }

  /** An authored species' tier swap: its three LOD meshes move to `kit`'s pieces, then the old geometry is freed. */
  redraw(sp: Species, kit: HandleOf<'kit'>): void {
    const i = SPECIES.indexOf(sp) * 3;
    for (const lod of [0, 1, 2] as const) {
      const s = this.slots[i + lod];
      if (!s) continue;
      const old = s.mesh.geometry;
      s.mesh.geometry = treeGeometry(kit, lod, s.attrs);
      old.dispose();
    }
  }

  /** Trees of `sp` the renderer drew this frame over its three LODs (debug `content.drawn`). */
  drawnOf(sp: Species): number {
    let n = 0;
    for (let i = SPECIES.indexOf(sp) * 3, e = i + 3; i < e; i++) {
      const s = this.slots[i];
      if (s && onScreen(s.mesh)) n += s.mesh.count;
    }
    return n;
  }

  /** Trees of `sp` pushed this frame over its three LODs (none when the view holds no tree of it). */
  pushedOf(sp: Species): number {
    let n = 0;
    for (let i = SPECIES.indexOf(sp) * 3, e = i + 3; i < e; i++) n += this.slots[i]?.n ?? 0;
    return n;
  }

  begin(): void {
    for (const s of this.slots) s.n = 0;
    this.contactN = 0;
  }

  /** Push `this.tmp` as an instance of `species` at `lod`. Returns false when that mesh is full. */
  add(species: Species, lod: Lod): boolean {
    const s = this.slots[SPECIES.indexOf(species) * 3 + lod];
    if (!s) return false;
    const i = s.n;
    if (i >= s.mesh.instanceMatrix.count) return false;
    const t = this.tmp;
    this.v.set(t.x, t.y, t.z);
    this.q.setFromAxisAngle(this.up, t.yaw);
    this.s.set(t.H * t.sxz, t.H, t.H * t.sxz);
    this.m.compose(this.v, this.q, this.s);
    s.mesh.setMatrixAt(i, this.m);
    const ic = s.mesh.instanceColor;
    if (ic) {
      const a = ic.array as Float32Array;
      a[i * 3] = a[i * 3 + 1] = a[i * 3 + 2] = t.value;
    }
    const k = i * 4;
    s.t0[k] = t.scorch;
    s.t0[k + 1] = t.burn;
    s.t0[k + 2] = t.collapse;
    s.t0[k + 3] = t.crack;
    s.t1[k] = t.swayA;
    s.t1[k + 1] = t.swayF;
    s.t1[k + 2] = t.phase;
    s.t1[k + 3] = t.gap;
    s.em[k] = t.er;
    s.em[k + 1] = t.eg;
    s.em[k + 2] = t.eb;
    s.em[k + 3] = t.wipe;
    s.n = i + 1;
    if (lod < 2 && t.collapse < 1 && this.contactN < CONTACT_CAP) {
      const r = t.H * t.sxz * (species === 'aspen' ? 0.1 : 0.17) * (1 - t.collapse);
      this.v.set(t.x, t.y + 0.24, t.z);
      this.q.identity();
      this.s.set(r, 1, r * 0.8);
      this.m.compose(this.v, this.q, this.s);
      this.contact.setMatrixAt(this.contactN++, this.m);
    }
    return true;
  }

  /** Reset the per-instance burn fields of `tmp` to a green tree. */
  green(): TreeInst {
    const t = this.tmp;
    t.scorch = t.burn = t.collapse = t.crack = 0;
    t.er = t.eg = t.eb = t.wipe = 0;
    t.gap = -1;
    return t;
  }

  end(): void {
    const c = this.contact;
    c.count = this.contactN;
    c.visible = this.contactN > 0;
    if (this.contactN > 0) {
      c.instanceMatrix.clearUpdateRanges();
      c.instanceMatrix.addUpdateRange(0, this.contactN * 16);
      c.instanceMatrix.needsUpdate = true;
    }
    for (const s of this.slots) {
      const n = s.n;
      s.mesh.count = n;
      s.mesh.visible = n > 0;
      if (n === 0) continue;
      s.mesh.instanceMatrix.clearUpdateRanges();
      s.mesh.instanceMatrix.addUpdateRange(0, n * 16);
      s.mesh.instanceMatrix.needsUpdate = true;
      const ic = s.mesh.instanceColor;
      if (ic) {
        ic.clearUpdateRanges();
        ic.addUpdateRange(0, n * 3);
        ic.needsUpdate = true;
      }
      for (const a of s.attrs) {
        a.clearUpdateRanges();
        a.addUpdateRange(0, n * 4);
        a.needsUpdate = true;
      }
    }
  }

  /** Shadow casting (High: the gameplay row and B1). */
  setShadows(on: boolean): void {
    for (let i = 0; i < this.slots.length; i++) {
      const s = this.slots[i];
      if (s) s.mesh.castShadow = on && i % 3 === 0;
    }
  }

  /**
   * M4.95: card edges through alpha-to-coverage while the scene target is multisampled, else the hard alpha
   * test (Low, post off). Toggling recompiles the tree programs once (the flag is in the program key).
   */
  setAlphaToCoverage(on: boolean): void {
    this.shared.uA2C.value = on ? 1 : 0;
    for (const m of this.mats) {
      if (m.alphaToCoverage === on) continue;
      m.alphaToCoverage = on;
      m.needsUpdate = true;
    }
  }

  /** Per-frame tree uniforms: time, wind, nearness, tier/reduced-motion switches, the two strongest fire lights. */
  updateUniforms(f: Frame, tier: QualityTier, lights: readonly PointLight[]): void {
    const u = this.shared;
    const art = f.art;
    const rm = f.flags.reducedMotion;
    u.uTime.value = f.time;
    u.uWind.value = f.weather.windVis;
    u.uNear.value = f.n;
    u.uBark.value = art.bark;
    u.uTrans.value = art.translucency > 0 ? 1 : 0;
    u.uRimK.value = SKY_ART.SKY_ANCHOR.rim.k[tier];
    u.uAspTrans.value = TREE_ART.TREE_CARDS.backlight.k[tier];
    u.uGust.value = art.gusts && !rm ? 1 : 0;
    u.uSwayZ.value = art.swayZ && !rm ? 1 : 0;
    u.uFlutter.value = art.flutter && !rm ? 1 : 0;
    let a: PointLight | null = null;
    let b: PointLight | null = null;
    for (const l of lights) {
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

  dispose(): void {
    this.contact.geometry.dispose();
    (this.contact.material as ShaderMaterial).dispose();
    this.contact.dispose();
    for (const s of this.slots) {
      s.mesh.geometry.dispose();
      s.mesh.customDepthMaterial?.dispose();
      s.mesh.dispose();
    }
    for (const m of this.mats) m.dispose();
  }
}
