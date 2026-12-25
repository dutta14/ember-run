import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  DynamicDrawUsage,
  IcosahedronGeometry,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  MeshLambertMaterial,
  Quaternion,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GROUND_ART } from '../../../config/art/ground';
import { LAYER } from '../../../config/engine';
import { CELL_BURNING, CELL_BURNT } from '../../../sim/fire';
import { h01, type Frame } from '../frame';
import { emissiveLambert, lambert, type FogUniforms } from '../materials';
import { C_CHAR, C_EMBER, C_MEADOW, C_PATCH, C_TRAMPLE, GRID_COLS, TRAMPLE_FLAT, TRAMPLE_TILT, TRAMPLE_TINT, trampleK } from './shared';

// M96-1: low dark stubble (L* 16, ~9 L* under the ash), not black spikes.
const C_STUBBLE = new Color(GROUND_ART.ASH.stubble);

// ── M4.5 W6 grass and understorey geometry ──
/** Per-channel base/tip ratio (linear), so the vertex colour × the per-tuft tip colour gives the base colour. */
function grassBaseRatio(): Color {
  const b = new Color(GROUND_ART.GRASS.base);
  const t = new Color(GROUND_ART.GRASS.tip);
  return new Color(b.r / t.r, b.g / t.g, b.b / t.b);
}

/** One tuft: `GROUND_ART.GRASS.blades[1]` tapered, outward-leaning blades (2 tris each), 0.15–0.45 m, base at y 0. */
function buildTuftGeometry(): BufferGeometry {
  const n = GROUND_ART.GRASS.blades[1];
  const [h0, h1] = GROUND_ART.GRASS.h;
  const pos = new Float32Array(n * 6 * 3);
  const col = new Float32Array(n * 6 * 3);
  const base = grassBaseRatio();
  let k = 0;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + h01(i, 41) * 0.9;
    const rr = 0.03 + 0.07 * h01(i, 42);
    const bx = Math.cos(a) * rr;
    const bz = Math.sin(a) * rr;
    const h = h0 + (h1 - h0) * h01(i, 43);
    const lean = 0.25 + 0.5 * h01(i, 44);
    const tx = bx + Math.cos(a) * h * lean;
    const tz = bz + Math.sin(a) * h * lean;
    const w = 0.022 + 0.012 * h01(i, 45);
    // Blade faces across its lean direction.
    const px = -Math.sin(a) * w;
    const pz = Math.cos(a) * w;
    const tw = 0.12;
    const quad = [
      [bx - px, 0, bz - pz, 0],
      [bx + px, 0, bz + pz, 0],
      [tx + px * tw, h, tz + pz * tw, 1],
      [bx - px, 0, bz - pz, 0],
      [tx + px * tw, h, tz + pz * tw, 1],
      [tx - px * tw, h, tz - pz * tw, 1],
    ] as const;
    for (const [x, y, z, top] of quad) {
      pos[k * 3] = x;
      pos[k * 3 + 1] = y;
      pos[k * 3 + 2] = z;
      col[k * 3] = top ? 1 : base.r;
      col[k * 3 + 1] = top ? 1 : base.g;
      col[k * 3 + 2] = top ? 1 : base.b;
      k++;
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setAttribute('color', new BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

/** A shrub: 4 jittered ico(1) leaf-mass lobes with per-face value jitter and under-crown darkening. */
function buildShrubGeometry(): BufferGeometry {
  const lobes: BufferGeometry[] = [];
  const L = [
    [0, 0.55, 0, 0.62],
    [0.45, 0.42, 0.15, 0.45],
    [-0.42, 0.4, -0.1, 0.48],
    [0.05, 0.85, -0.05, 0.42],
  ] as const;
  for (let i = 0; i < L.length; i++) {
    const [x, y, z, r] = L[i] ?? L[0];
    const lg = new IcosahedronGeometry(r, 1).toNonIndexed();
    const p = lg.getAttribute('position');
    for (let v = 0; v < p.count; v++) {
      const j = 0.86 + 0.28 * h01(Math.round(p.getX(v) * 997) * 13 + Math.round(p.getZ(v) * 991), Math.round(p.getY(v) * 983) + i * 7);
      p.setXYZ(v, p.getX(v) * j + x, p.getY(v) * j + y, p.getZ(v) * j + z);
    }
    lobes.push(lg);
  }
  const g = mergeGeometries(lobes) ?? new IcosahedronGeometry(1, 1);
  for (const l of lobes) l.dispose();
  g.scale(1, 0.75, 0.8);
  const p = g.getAttribute('position');
  const col = new Float32Array(p.count * 3);
  for (let v = 0; v < p.count; v += 3) {
    const cy = (p.getY(v) + p.getY(v + 1) + p.getY(v + 2)) / 3;
    const k = (0.82 + 0.3 * h01(v, 77)) * (0.6 + 0.4 * Math.min(1, Math.max(0, cy / 0.6)));
    for (let q = 0; q < 3; q++) col.fill(k, (v + q) * 3, (v + q) * 3 + 3);
  }
  g.setAttribute('color', new BufferAttribute(col, 3));
  return g;
}

/** Shrubs (leaf-mass lobes, charred stumps once burnt) and grass tufts (blade clusters, ash stubble). */
export class Understorey {
  readonly shrubs: InstancedMesh;
  readonly tufts: InstancedMesh;
  private readonly shrubEm: Float32Array;
  private readonly shrubEmAttr: InstancedBufferAttribute;
  private readonly m = new Matrix4();
  private readonly q = new Quaternion();
  private readonly q2 = new Quaternion();
  private readonly v = new Vector3();
  private readonly s = new Vector3();
  private readonly e = new Vector3(0, 0, 1);
  private readonly c = new Color();
  private readonly tmp = new Color();

  constructor(fog: FogUniforms) {
    // ── shrubs: M4.5 W6 leaf-mass lobes (ico(1)), value-jittered faces, darker underneath ──
    const sg = buildShrubGeometry();
    this.shrubEm = new Float32Array(GRID_COLS * 4);
    this.shrubEmAttr = new InstancedBufferAttribute(this.shrubEm, 4).setUsage(DynamicDrawUsage);
    sg.setAttribute('aEm', this.shrubEmAttr);
    this.shrubs = new InstancedMesh(sg, emissiveLambert(fog, { vertexColors: true }, 'crown'), GRID_COLS);
    this.shrubs.instanceMatrix.setUsage(DynamicDrawUsage);
    this.shrubs.frustumCulled = false;
    this.shrubs.count = 0;

    // ── tufts: M4.5 W6 clusters of tapered blades (2 tris each), dark base → light tip ──
    this.tufts = new InstancedMesh(buildTuftGeometry(), lambert(fog, { vertexColors: true, side: DoubleSide }, 'er-fog-tuft-w6'), GRID_COLS * 10);
    this.tufts.instanceMatrix.setUsage(DynamicDrawUsage);
    this.tufts.frustumCulled = false;
    this.tufts.count = 0;
  }

  update(f: Frame): void {
    this.updateShrubs(f);
    this.updateTufts(f);
  }

  private updateShrubs(f: Frame): void {
    const t = f.world.terrain;
    const fire = f.title ? null : f.world.fire;
    let n = 0;
    const col = this.c;
    // Step from an even world column so the sampled set doesn't flip between even and odd
    // columns as the visible range scrolls, which made every shrub blink in and out.
    for (let c = Math.ceil(f.c0 / 2) * 2; c <= f.c1 && n < GRID_COLS; c += 2) {
      if (!t.inRange(c)) continue;
      const fuel0 = t.shrubFuel[t.idx(c)] ?? 0;
      if (fuel0 < 0.08 || t.isWater(c)) continue;
      const st = fire ? fire.cellState(c, LAYER.SHRUB) : 0;
      const hs = h01(c, 91);
      const x = c + 0.5 + (hs - 0.5) * 0.8;
      const z = -0.6 + (h01(c, 92) - 0.5) * 0.5;
      const sz = 0.45 + 0.6 * fuel0 + 0.2 * hs;
      let k = 1;
      let ky = 1;
      let er = 0;
      let eg = 0;
      let eb = 0;
      if (st === CELL_BURNT) {
        // §4.1b: a small charred stump instead of vanishing.
        k = 0.32;
        ky = 0.7;
        col.copy(C_CHAR);
      } else if (st === CELL_BURNING && fire) {
        const I = fire.layerIntensity(c, LAYER.SHRUB);
        const left = fire.cellFuel(c, LAYER.SHRUB) / (fire.cellFuel0(c, LAYER.SHRUB) || 1);
        k = 0.55 + 0.45 * left;
        col.copy(C_CHAR).lerp(this.tmp.setHex(0x3a2418), left);
        // M96-5: a charcoal mass with a low ember glow under the flame cards, not a salmon blob.
        const e = GROUND_ART.PROP_FIRE.shrubEm[0] + GROUND_ART.PROP_FIRE.shrubEm[1] * I;
        er = C_EMBER.r * e;
        eg = C_EMBER.g * e;
        eb = C_EMBER.b * e;
      } else {
        col.copy(f.colors.shrub);
        col.offsetHSL(0, 0, (hs - 0.5) * 0.04);
        if (fire?.isTrampled(c)) {
          ky = TRAMPLE_FLAT;
          col.lerp(C_TRAMPLE, TRAMPLE_TINT);
        }
      }
      this.v.set(x, t.heightAt(x) - 0.05, z);
      this.q.setFromAxisAngle(this.e.set(0, 1, 0), hs * 6.28);
      this.s.set(sz * k, sz * k * ky * (0.8 + 0.3 * hs), sz * k);
      this.m.compose(this.v, this.q, this.s);
      this.shrubs.setMatrixAt(n, this.m);
      this.shrubs.setColorAt(n, col);
      this.shrubEm[n * 4] = er;
      this.shrubEm[n * 4 + 1] = eg;
      this.shrubEm[n * 4 + 2] = eb;
      this.shrubEm[n * 4 + 3] = 2;
      n++;
    }
    this.shrubs.count = n;
    this.shrubs.instanceMatrix.needsUpdate = true;
    if (this.shrubs.instanceColor) this.shrubs.instanceColor.needsUpdate = true;
    this.shrubEmAttr.needsUpdate = true;
  }

  private static readonly TUFT_Z = [-2.2, -1.0, 0.4, 1.6, 2.6] as const;

  private updateTufts(f: Frame): void {
    const t = f.world.terrain;
    const fire = f.title ? null : f.world.fire;
    const rows = Math.min(Understorey.TUFT_Z.length, f.caps.tufts);
    const cap = this.tufts.instanceMatrix.count;
    const sway = f.flags.reducedMotion ? GROUND_ART.GRASS.rmSway : 1;
    // M4 A10: tufts lean downwind ahead of and through a gust (shared/weather).
    const lean0 = sway * Math.sign(f.wind || 1) * f.weather.grassLean;
    let n = 0;
    const col = this.c;
    for (let c = Math.max(f.c0, Math.floor(f.viewL) - 4); c <= Math.min(f.c1, Math.ceil(f.viewR) + 4); c++) {
      if (t.isWater(c) || t.isWater(c - 1) || t.isWater(c + 1)) continue;
      // No tufts through the rock outcrop (it carries its own in the cracks).
      if (t.refugeSurface(c) === 'slab' || t.refugeSurface(c + 1) === 'slab') continue;
      const gs = fire ? fire.cellState(c, LAYER.GROUND) : 0;
      if (gs === CELL_BURNING) continue;
      // §4.1b: burnt grass leaves short black stubble tufts on the ash.
      const burnt = gs === CELL_BURNT;
      // M3.7 B: denser, more varied grass (a second tuft per row on tiers with litter detail).
      // M4.5 W8: charcoal stubble at 3× the old density, with height variation.
      const per = burnt ? (f.art.litter >= 1 ? GROUND_ART.ASH.stubblePer : 2) : f.art.litter >= 1 ? 2 : 1;
      for (let q = 0; q < rows * per && n < cap; q++) {
        const r = q % rows;
        const j = Math.floor(q / rows) * 1000;
        const hs = h01(c, 200 + r + j);
        if (hs < (j ? 0.45 : 0.2)) continue;
        const x = c + h01(c, 300 + r + j);
        const z = (Understorey.TUFT_Z[r] ?? 0) + (h01(c, 400 + r + j) - 0.5) * (j ? 0.9 : 0.4);
        const y = t.heightAt(x);
        const sc = (0.9 + 1.1 * hs * hs) * (burnt ? 0.8 : 1) * (j ? 0.8 : 1);
        this.v.set(x, y - 0.02, z);
        const flat = !burnt && fire !== null && fire.isTrampled(c) ? trampleK(z) : 0;
        const lean = (burnt ? 0.08 * (hs - 0.5) : sway * 0.12 * Math.sin(f.time * 1.6 + x * 0.6 + r) + 0.01 * f.weather.windVis + lean0) * (1 - flat) + TRAMPLE_TILT * flat;
        this.q.setFromAxisAngle(this.e.set(0, 0, 1), -lean);
        this.q2.setFromAxisAngle(this.e.set(0, 1, 0), hs * 9);
        this.q.multiply(this.q2);
        this.s.set(sc, sc * (burnt ? GROUND_ART.ASH.stubbleH[0] + GROUND_ART.ASH.stubbleH[1] * h01(c, 510 + r + j) : 0.75 + 0.7 * h01(c, 500 + r + j)) * (1 - (1 - TRAMPLE_FLAT) * flat), sc);
        this.m.compose(this.v, this.q, this.s);
        this.tufts.setMatrixAt(n, this.m);
        if (burnt) col.copy(C_STUBBLE).offsetHSL(0, 0, (h01(c, 520 + r + j) - 0.5) * 0.08);
        else {
          // W6: the instance colour is the blade tip (calm GROUND_ART.GRASS.tip), the vertex ramp darkens the base.
          col
            .copy(f.colors.grass)
            .lerp(this.tmp.setHex(GROUND_ART.GRASS.tip), 0.7 * (1 - f.n))
            .offsetHSL((hs - 0.5) * 0.03, 0, (h01(c, 600 + r + j) - 0.5) * 0.1);
          // Calm meadow: some tufts are dry gold, some fresh green (fades with the fire mood).
          const dk = h01(c, 700 + r + j);
          if (dk > 0.7) col.lerp(C_MEADOW, (dk - 0.7) * 2.2 * (1 - f.n));
          else if (dk < 0.18) col.lerp(C_PATCH, 0.5 * (1 - f.n));
          if (flat > 0) col.lerp(C_TRAMPLE, TRAMPLE_TINT * flat);
        }
        this.tufts.setColorAt(n, col);
        n++;
      }
    }
    this.tufts.count = n;
    this.tufts.instanceMatrix.needsUpdate = true;
    if (this.tufts.instanceColor) this.tufts.instanceColor.needsUpdate = true;
  }

  dispose(): void {
    this.shrubs.geometry.dispose();
    (this.shrubs.material as MeshLambertMaterial).dispose();
    this.shrubs.dispose();
    this.tufts.geometry.dispose();
    (this.tufts.material as MeshLambertMaterial).dispose();
    this.tufts.dispose();
  }
}
