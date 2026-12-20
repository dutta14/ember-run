import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Quaternion,
  Vector3,
} from 'three';
import { LAYER } from '../../config';
import { CELL_BURNING, CELL_BURNT } from '../../sim/fire';
import { fbm1D } from '../../sim/noise';
import { FIXED } from '../shared/palette';
import { fgTrunkScale, halfWidthAt, h01, stripX, type Frame } from './frame';
import { backdropPine, fgTrunk, skeleton } from './geometry';
import { emissiveLambert, lambert, type FogUniforms } from './materials';
import { floorY, meander } from './terrain';

const RIDGE_N = 96;
interface RidgeDef {
  z: number;
  base: number;
  amp: number;
  freq: number;
  layer: 0 | 1 | 2;
}
/** Far → near (design spec §2: R3 −320, R2 −200, R1 −110). */
const RIDGES: readonly RidgeDef[] = [
  { z: -320, base: 34, amp: 40, freq: 0.006, layer: 0 },
  { z: -200, base: 18, amp: 26, freq: 0.01, layer: 1 },
  { z: -110, base: 8, amp: 14, freq: 0.018, layer: 2 },
];

interface PineRow {
  z: number;
  spacing: number;
  hMin: number;
  hMax: number;
}
/** Backdrop pine rows B1–B3 (B1 doubles as the burn proxy behind the strip). */
const ROWS: readonly PineRow[] = [
  { z: -60, spacing: 2.6, hMin: 7, hMax: 12 },
  { z: -30, spacing: 2.4, hMin: 6, hMax: 11 },
  { z: -12, spacing: 3.4, hMin: 7, hMax: 13 },
];
const PINE_CAP = 900;
const SKEL_CAP = 400;
const FG_CAP = 16;

const C_CHAR = new Color(FIXED.charcoal);
const C_BURN = new Color(0x3a2418);
const C_EMIT = new Color(0xff6a20);
const C_CRACK_HOT = new Color(0xffb060);
const C_CRACK_MID = new Color(0xff5a1e);
const C_CRACK_COLD = new Color(0x8a1a10);

/** Mountain ridges, backdrop pine rows (with burn proxy) and foreground trunk silhouettes. */
export class Backdrop {
  readonly ridges: Mesh<BufferGeometry, MeshBasicMaterial>[] = [];
  readonly pines: InstancedMesh;
  readonly skels: InstancedMesh;
  readonly fg: InstancedMesh;
  private readonly pineEm: Float32Array;
  private readonly pineEmAttr: InstancedBufferAttribute;
  private readonly skelEm: Float32Array;
  private readonly skelEmAttr: InstancedBufferAttribute;
  private readonly m = new Matrix4();
  private readonly q = new Quaternion();
  private readonly v = new Vector3();
  private readonly s = new Vector3();
  private readonly ax = new Vector3(0, 1, 0);
  private readonly c = new Color();
  private seed = 1;

  constructor(fog: FogUniforms) {
    for (let i = 0; i < RIDGES.length; i++) {
      const g = new BufferGeometry();
      const pos = new Float32Array((RIDGE_N + 1) * 2 * 3);
      g.setAttribute('position', new BufferAttribute(pos, 3).setUsage(DynamicDrawUsage));
      const idx = new Uint16Array(RIDGE_N * 6);
      for (let k = 0; k < RIDGE_N; k++) {
        const a = k * 2;
        idx.set([a, a + 1, a + 2, a + 2, a + 1, a + 3], k * 6);
      }
      g.setIndex(new BufferAttribute(idx, 1));
      const mesh = new Mesh(g, new MeshBasicMaterial({ color: 0x6f8f95 }));
      mesh.frustumCulled = false;
      mesh.renderOrder = -900 + i;
      this.ridges.push(mesh);
    }

    const pg = backdropPine();
    this.pineEm = new Float32Array(PINE_CAP * 4);
    this.pineEmAttr = new InstancedBufferAttribute(this.pineEm, 4).setUsage(DynamicDrawUsage);
    pg.setAttribute('aEm', this.pineEmAttr);
    this.pines = new InstancedMesh(pg, emissiveLambert(fog, { vertexColors: true }, 'crown'), PINE_CAP);
    this.pines.instanceMatrix.setUsage(DynamicDrawUsage);
    this.pines.frustumCulled = false;
    this.pines.count = 0;

    const sg = skeleton();
    this.skelEm = new Float32Array(SKEL_CAP * 4);
    this.skelEmAttr = new InstancedBufferAttribute(this.skelEm, 4).setUsage(DynamicDrawUsage);
    sg.setAttribute('aEm', this.skelEmAttr);
    this.skels = new InstancedMesh(sg, emissiveLambert(fog, { color: FIXED.charcoal }, 'crack'), SKEL_CAP);
    this.skels.instanceMatrix.setUsage(DynamicDrawUsage);
    this.skels.frustumCulled = false;
    this.skels.count = 0;

    this.fg = new InstancedMesh(fgTrunk(), lambert(fog, { color: 0x1c1512 }, 'er-fog-fg'), FG_CAP);
    this.fg.instanceMatrix.setUsage(DynamicDrawUsage);
    this.fg.frustumCulled = false;
    this.fg.count = 0;
  }

  setSeed(seed: number): void {
    this.seed = seed >>> 0;
  }

  update(f: Frame): void {
    this.updateRidges(f);
    this.updatePines(f);
    this.updateFg(f);
  }

  private updateRidges(f: Frame): void {
    for (let i = 0; i < RIDGES.length; i++) {
      const r = RIDGES[i];
      const mesh = this.ridges[i];
      if (!r || !mesh) continue;
      mesh.material.color.copy(f.colors.layers[r.layer]);
      const half = halfWidthAt(f, r.z, 1.25);
      const step = (half * 2) / RIDGE_N;
      const x0 = Math.floor((f.camX - half) / step) * step;
      const pos = mesh.geometry.getAttribute('position') as BufferAttribute;
      const P = pos.array as Float32Array;
      const baseY = f.camY * 0.9 + r.base;
      for (let k = 0; k <= RIDGE_N; k++) {
        const x = x0 + k * step;
        const n = fbm1D(x * r.freq, this.seed + 77 * (i + 1), 4);
        const top = baseY + r.amp * (0.55 + 0.55 * n);
        P[k * 6] = x;
        P[k * 6 + 1] = top;
        P[k * 6 + 2] = r.z;
        P[k * 6 + 3] = x;
        P[k * 6 + 4] = baseY - 160;
        P[k * 6 + 5] = r.z;
      }
      pos.needsUpdate = true;
    }
  }

  private updatePines(f: Frame): void {
    const t = f.world.terrain;
    const fire = f.title ? null : f.world.fire;
    const front = f.frontX;
    let n = 0;
    let ns = 0;
    for (let ri = 0; ri < ROWS.length; ri++) {
      const row = ROWS[ri];
      if (!row) continue;
      const half = halfWidthAt(f, row.z, 1.15);
      const i0 = Math.floor((f.camX - half) / row.spacing);
      const i1 = Math.ceil((f.camX + half) / row.spacing);
      const m = meander(row.z);
      for (let i = i0; i <= i1; i++) {
        const hs = h01(i, 1000 + ri * 17);
        if (hs < 0.12) continue;
        const x = i * row.spacing + (h01(i, 1100 + ri) - 0.5) * row.spacing * 0.8;
        const col = Math.floor(x - m);
        if (t.isWater(col) || t.isWater(col - 1) || t.isWater(col + 1) || t.isWater(col + 2)) continue;
        const z = row.z + (h01(i, 1200 + ri) - 0.5) * 4;
        const y = floorY(t, x, z) - 0.2;
        const H = row.hMin + (row.hMax - row.hMin) * h01(i, 1300 + ri);
        const gs = fire ? fire.cellState(col, LAYER.GROUND) : 0;
        const cs = fire ? fire.cellState(col, LAYER.CANOPY) : 0;
        const bt = fire && gs === CELL_BURNT ? (fire.burntAt[t.idx(col)] ?? -1) : -1;
        const age = bt >= 0 && fire ? fire.time - bt : 99;
        // Burn proxy: trees near the live front burn; behind it they stand as charcoal.
        const nearFront = front !== null && x > front - 14 && x < front + 2;
        const burning = fire !== null && (cs === CELL_BURNING || gs === CELL_BURNING || (gs === CELL_BURNT && nearFront && age < 6));
        if (gs === CELL_BURNT && !burning) {
          if (ns >= SKEL_CAP) continue;
          this.v.set(x, y, z);
          this.q.setFromAxisAngle(this.ax, hs * 6.28);
          this.s.set(H, H * 0.92, H);
          this.m.compose(this.v, this.q, this.s);
          this.skels.setMatrixAt(ns, this.m);
          const cool = Math.max(0, 1 - age / 14);
          this.crackColor(cool, ns, this.skelEm, 1.6 * Math.pow(cool, 1.6));
          ns++;
          continue;
        }
        if (n >= PINE_CAP) continue;
        this.v.set(x, y, z);
        this.q.setFromAxisAngle(this.ax, hs * 6.28);
        this.s.set(H * (0.9 + 0.2 * hs), H, H * (0.9 + 0.2 * hs));
        this.m.compose(this.v, this.q, this.s);
        this.pines.setMatrixAt(n, this.m);
        const c = this.c.copy(f.colors.foliage);
        c.offsetHSL(0, 0, (h01(i, 1400 + ri) - 0.5) * 0.05 - ri * 0.0);
        let er = 0;
        let eg = 0;
        let eb = 0;
        if (burning && fire) {
          const I = Math.max(fire.layerIntensity(col, LAYER.CANOPY), fire.layerIntensity(col, LAYER.GROUND), 0.4);
          const fl = f.flags.reducedFlash ? 1 : 0.8 + 0.2 * Math.sin(f.time * 9 + i * 2.3);
          c.copy(C_BURN).lerp(C_CHAR, 0.5);
          const k = (0.8 + 1.2 * I) * fl * (ri === 2 ? 1.4 : 1);
          er = C_EMIT.r * k;
          eg = C_EMIT.g * k;
          eb = C_EMIT.b * k;
        }
        this.pines.setColorAt(n, c);
        this.pineEm[n * 4] = er;
        this.pineEm[n * 4 + 1] = eg;
        this.pineEm[n * 4 + 2] = eb;
        this.pineEm[n * 4 + 3] = 2;
        n++;
      }
    }
    this.pines.count = n;
    this.pines.instanceMatrix.needsUpdate = true;
    if (this.pines.instanceColor) this.pines.instanceColor.needsUpdate = true;
    this.pineEmAttr.needsUpdate = true;
    this.skels.count = ns;
    this.skels.instanceMatrix.needsUpdate = true;
    this.skelEmAttr.needsUpdate = true;
  }

  /** Crack colour #ffb060 → #ff5a1e → #8a1a10 as `cool` goes 1 → 0 (design spec §5). */
  crackColor(cool: number, i: number, out: Float32Array, strength: number): void {
    const c = this.c;
    if (cool > 0.5) c.copy(C_CRACK_MID).lerp(C_CRACK_HOT, (cool - 0.5) * 2);
    else c.copy(C_CRACK_COLD).lerp(C_CRACK_MID, cool * 2);
    out[i * 4] = c.r;
    out[i * 4 + 1] = c.g;
    out[i * 4 + 2] = c.b;
    out[i * 4 + 3] = strength;
  }

  private updateFg(f: Frame): void {
    const t = f.world.terrain;
    const half = halfWidthAt(f, 6, 1.3);
    const SP = 52;
    const i0 = Math.floor((f.camX - half) / SP);
    const i1 = Math.ceil((f.camX + half) / SP);
    let n = 0;
    for (let i = i0; i <= i1 && n < FG_CAP; i++) {
      if (h01(i, 2000) < 0.3) continue;
      const x = i * SP + h01(i, 2001) * 18;
      let nearRefuge = false;
      for (const r of t.refuges) {
        if (x > r.x0 - 12 && x < r.x1 + 12) {
          nearRefuge = true;
          break;
        }
      }
      if (nearRefuge) continue;
      const z = 4 + 3 * h01(i, 2002);
      const H = 40;
      // Thin out (no popping) as the trunk's on-screen position nears the fox, so a held camera never parks one over the action.
      const k = fgTrunkScale(stripX(f, x, z), f.world.fox.x);
      if (k <= 0.02) continue;
      const w = (1.3 + 0.7 * h01(i, 2003)) * k;
      this.v.set(x, t.heightAt(x) - (z - 3) / 17 - 0.5, z);
      this.q.identity();
      this.s.set(w, H, w);
      this.m.compose(this.v, this.q, this.s);
      this.fg.setMatrixAt(n, this.m);
      n++;
    }
    this.fg.count = n;
    this.fg.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    for (const r of this.ridges) {
      r.geometry.dispose();
      r.material.dispose();
    }
    for (const im of [this.pines, this.skels, this.fg]) {
      im.geometry.dispose();
      (im.material as MeshLambertMaterial).dispose();
      im.dispose();
    }
  }
}
