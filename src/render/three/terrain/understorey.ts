import {
  Color,
  DoubleSide,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  MeshLambertMaterial,
  Quaternion,
  Vector3,
} from 'three';
import { GROUND_ART } from '../../../config/look/ground';
import { LAYER } from '../../../config/rules/engine';
import { CELL_BURNING, CELL_BURNT } from '../../../sim/fire';
import { type HandleOf, kitGeometry } from '../content/kit';
import { h01, type Frame } from '../frame';
import { emissiveLambert, lambert, type FogUniforms } from '../materials';
import { C_CHAR, C_EMBER, C_MEADOW, C_PATCH, C_TRAMPLE, GRID_COLS, TRAMPLE_TILT, trampleK } from './shared';
import { TERRAIN_SHARED_3D } from '../../../config/look/three/terrain';
import { liveColor } from '../liveColor';
import { REFUGE_KINDS } from '../../../config/rules/animals';
import { ROCK_APRON_3D, ROCK_OUTCROP_3D, ROCK_OUTCROP_COLORS_3D } from '../../../config/look/three/refuges';
import { rockApronAt, rockNear } from '../../shared/rockShelter';
import type { RefugeDefOf } from '../../../sim/terrain';

/** The understorey's content: the `shrub` and `tuft` scenery kits. */
export interface UnderstoreyKits {
  readonly shrub: HandleOf<'kit'>;
  readonly tuft: HandleOf<'kit'>;
}

// M96-1: low dark stubble (L* 16, ~9 L* under the ash), not black spikes.
const C_STUBBLE = liveColor(() => GROUND_ART.ASH.stubble);
/** M9.98: a rock apron's thin tufts dry toward straw. */
const C_STRAW = liveColor(() => ROCK_OUTCROP_COLORS_3D.tuft.straw);

/** On rock `d`'s worn dirt patch in front of the mouth (no tufts there). */
function worn(d: RefugeDefOf<'rock'>, x: number, z: number): boolean {
  const O = ROCK_OUTCROP_3D;
  return x > d.shelter.x0 - O.WORN_PAD && x < d.shelter.x1 + O.WORN_PAD && z < O.FACE_Z + O.WORN_D;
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

  constructor(fog: FogUniforms, kits: UnderstoreyKits) {
    // ── shrubs: M4.5 W6 leaf-mass lobes (ico(1)), value-jittered faces, darker underneath ──
    const sg = kitGeometry(kits.shrub);
    this.shrubEm = new Float32Array(GRID_COLS * 4);
    this.shrubEmAttr = new InstancedBufferAttribute(this.shrubEm, 4).setUsage(DynamicDrawUsage);
    sg.setAttribute('aEm', this.shrubEmAttr);
    this.shrubs = new InstancedMesh(sg, emissiveLambert(fog, { vertexColors: true }, 'crown'), GRID_COLS);
    this.shrubs.instanceMatrix.setUsage(DynamicDrawUsage);
    this.shrubs.frustumCulled = false;
    this.shrubs.count = 0;

    // ── tufts: M4.5 W6 clusters of tapered blades (2 tris each), dark base → light tip ──
    this.tufts = new InstancedMesh(kitGeometry(kits.tuft), lambert(fog, { vertexColors: true, side: DoubleSide }, 'er-fog-tuft-w6'), GRID_COLS * 10);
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
        col.copy(C_CHAR());
      } else if (st === CELL_BURNING && fire) {
        const I = fire.layerIntensity(c, LAYER.SHRUB);
        const left = fire.cellFuel(c, LAYER.SHRUB) / (fire.cellFuel0(c, LAYER.SHRUB) || 1);
        k = 0.55 + 0.45 * left;
        col.copy(C_CHAR()).lerp(this.tmp.setHex(0x3a2418), left);
        // M96-5: a charcoal mass with a low ember glow under the flame cards, not a salmon blob.
        const e = GROUND_ART.PROP_FIRE.shrubEm[0] + GROUND_ART.PROP_FIRE.shrubEm[1] * I;
        er = C_EMBER().r * e;
        eg = C_EMBER().g * e;
        eb = C_EMBER().b * e;
      } else {
        col.copy(f.colors.shrub);
        col.offsetHSL(0, 0, (hs - 0.5) * 0.04);
        if (fire?.isTrampled(c)) {
          ky = TERRAIN_SHARED_3D.TRAMPLE_FLAT;
          col.lerp(C_TRAMPLE, TERRAIN_SHARED_3D.TRAMPLE_TINT);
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
      // M9.98: around a rock the grass is thin (decision 9): none on bare columns, one tuft on sparse ones, short and
      // dry elsewhere; along the outcrop only in front of the face, and none on the worn patch at the mouth. Other slabs carry no tufts.
      const rock = rockNear(t.refuges, c, REFUGE_KINDS.rock.APRON_M);
      const apron = rock ? rockApronAt(rock, c) : 'none';
      if (apron === 'bare') continue;
      const inSpan = rock !== null && c >= rock.x0 - 1 && c < rock.x1;
      if (!rock && (t.refugeSurface(c) === 'slab' || t.refugeSurface(c + 1) === 'slab')) continue;
      const placed = n;
      const gs = fire ? fire.cellState(c, LAYER.GROUND) : 0;
      if (gs === CELL_BURNING) continue;
      // §4.1b: burnt grass leaves short black stubble tufts on the ash.
      const burnt = gs === CELL_BURNT;
      // M3.7 B: denser, more varied grass (a second tuft per row on tiers with litter detail).
      // M4.5 W8: charcoal stubble at 3× the old density, with height variation.
      const per = burnt ? (f.art.litter >= 1 ? GROUND_ART.ASH.stubblePer : 2) : f.art.litter >= 1 ? 2 : 1;
      for (let q = 0; q < rows * per && n < cap; q++) {
        if (apron === 'sparse' && n > placed) break;
        const r = q % rows;
        const j = Math.floor(q / rows) * 1000;
        const hs = h01(c, 200 + r + j);
        if (hs < (j ? 0.45 : 0.2)) continue;
        const x = c + h01(c, 300 + r + j);
        const z = (Understorey.TUFT_Z[r] ?? 0) + (h01(c, 400 + r + j) - 0.5) * (j ? 0.9 : 0.4);
        if (inSpan && z < ROCK_OUTCROP_3D.FACE_Z + ROCK_OUTCROP_3D.TUFT_CLEAR) continue;
        if (rock && worn(rock, x, z)) continue;
        const y = t.heightAt(x);
        const sc = (0.9 + 1.1 * hs * hs) * (burnt ? 0.8 : 1) * (j ? 0.8 : 1);
        this.v.set(x, y - 0.02, z);
        const flat = !burnt && fire !== null && fire.isTrampled(c) ? trampleK(z) : 0;
        const lean = (burnt ? 0.08 * (hs - 0.5) : sway * 0.12 * Math.sin(f.time * 1.6 + x * 0.6 + r) + 0.01 * f.weather.windVis + lean0) * (1 - flat) + TRAMPLE_TILT * flat;
        this.q.setFromAxisAngle(this.e.set(0, 0, 1), -lean);
        this.q2.setFromAxisAngle(this.e.set(0, 1, 0), hs * 9);
        this.q.multiply(this.q2);
        const short = apron === 'none' ? 1 : ROCK_APRON_3D.TUFT_H;
        this.s.set(sc, sc * short * (burnt ? GROUND_ART.ASH.stubbleH[0] + GROUND_ART.ASH.stubbleH[1] * h01(c, 510 + r + j) : 0.75 + 0.7 * h01(c, 500 + r + j)) * (1 - (1 - TERRAIN_SHARED_3D.TRAMPLE_FLAT) * flat), sc);
        this.m.compose(this.v, this.q, this.s);
        this.tufts.setMatrixAt(n, this.m);
        if (burnt) col.copy(C_STUBBLE()).offsetHSL(0, 0, (h01(c, 520 + r + j) - 0.5) * 0.08);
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
          if (flat > 0) col.lerp(C_TRAMPLE, TERRAIN_SHARED_3D.TRAMPLE_TINT * flat);
          if (apron !== 'none') col.lerp(C_STRAW(), ROCK_APRON_3D.TUFT_STRAW);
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
