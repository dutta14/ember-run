import { Color, DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, Matrix4, type MeshLambertMaterial, Quaternion, Vector3 } from 'three';
import { FIRE_FX, LAYER } from '../../config';
import { CELL_BURNING, CELL_BURNT } from '../../sim/fire';
import { FIXED } from '../shared/palette';
import type { Frame } from './frame';
import { pineCrown, pineTrunk, skeleton } from './geometry';
import { emissiveLambert, type FogUniforms } from './materials';

const CAP = 220;
const IGNITE_S = 1.2;
const COLLAPSE_S = 0.9;

const C_CHAR = new Color(FIXED.charcoal);
const C_IGNITE = new Color(0x5a3a22);
const C_BURN = new Color(0x3a2418);
const C_EM_IGNITE = new Color(0xff7a2e);
const C_EM_BURN = new Color(0xff6a20);
const C_CRACK_HOT = new Color(0xffb060);
const C_CRACK_MID = new Color(0xff5a1e);
const C_CRACK_COLD = new Color(0x8a1a10);

/** z of a sim tree: taller trees stand further back so crowns don't cover the strip. */
export function treeZ(H: number): number {
  return -(0.2 * H + 0.3);
}

/**
 * The sim's trees, instanced: crowns (with the bottom-up ignition wipe and burning glow),
 * trunks (charring, cooling cracks) and charcoal skeletons for burnt trees.
 */
export class TreesView {
  readonly crowns: InstancedMesh;
  readonly trunks: InstancedMesh;
  readonly skels: InstancedMesh;
  private readonly crownEm = new Float32Array(CAP * 4);
  private readonly trunkEm = new Float32Array(CAP * 4);
  private readonly skelEm = new Float32Array(CAP * 4);
  private readonly attrs: InstancedBufferAttribute[] = [];
  private readonly m = new Matrix4();
  private readonly q = new Quaternion();
  private readonly v = new Vector3();
  private readonly s = new Vector3();
  private readonly ax = new Vector3(0, 0, 1);
  private readonly c = new Color();
  private readonly ec = new Color();
  /** Crown flares near the fox shake the camera (set by the renderer). */
  onCrownFlare: (x: number) => void = () => {};
  private readonly flared = new Set<number>();

  constructor(fog: FogUniforms) {
    const mk = (geo: ReturnType<typeof pineCrown>, arr: Float32Array, mat: MeshLambertMaterial): InstancedMesh => {
      const a = new InstancedBufferAttribute(arr, 4).setUsage(DynamicDrawUsage);
      geo.setAttribute('aEm', a);
      this.attrs.push(a);
      const im = new InstancedMesh(geo, mat, CAP);
      im.instanceMatrix.setUsage(DynamicDrawUsage);
      im.frustumCulled = false;
      im.count = 0;
      return im;
    };
    this.crowns = mk(pineCrown(4), this.crownEm, emissiveLambert(fog, {}, 'crown'));
    this.trunks = mk(pineTrunk(), this.trunkEm, emissiveLambert(fog, {}, 'crack'));
    this.skels = mk(skeleton(), this.skelEm, emissiveLambert(fog, { color: FIXED.charcoal }, 'crack'));
  }

  reset(): void {
    this.flared.clear();
  }

  update(f: Frame): void {
    const t = f.world.terrain;
    const fire = f.title ? null : f.world.fire;
    const sway = f.flags.reducedMotion ? 0 : 1;
    let nc = 0;
    let nt = 0;
    let ns = 0;
    for (const tree of t.trees) {
      if (tree.x < f.c0 - 4 || tree.x > f.c1 + 4) continue;
      if (nc >= CAP) break;
      const H = tree.height;
      const z = treeZ(H);
      const y = t.heightAt(tree.x) - 0.1;
      const st = fire ? fire.cellState(tree.col, LAYER.CANOPY) : 0;
      const yaw = (tree.col * 2.399) % 6.283;
      // ── trunk ──
      this.v.set(tree.x, y, z);
      this.q.identity();
      const tw = tree.trunkW * (st === CELL_BURNT ? 0.8 : 1);
      this.s.set(tw, H * (st === CELL_BURNT ? 0.35 : 1), tw);
      this.m.compose(this.v, this.q, this.s);
      this.trunks.setMatrixAt(nt, this.m);
      this.trunks.setColorAt(nt, st === 0 ? f.colors.trunk : C_CHAR);
      this.trunkEm[nt * 4 + 3] = 0;

      if (st === CELL_BURNT && fire) {
        const bt = fire.burntAt[t.idx(tree.col)] ?? -1;
        const age = bt >= 0 ? fire.time - bt : 0;
        const cool = Math.max(0, 1 - age / FIRE_FX.CRACK_COOL_S);
        this.crack(cool, nt, this.trunkEm, 1.6 * Math.pow(cool, 1.6));
        nt++;
        // Charcoal skeleton.
        this.q.setFromAxisAngle(this.v.set(0, 1, 0), yaw);
        this.v.set(tree.x, y, z);
        this.s.set(H, H, H);
        this.m.compose(this.v, this.q, this.s);
        this.skels.setMatrixAt(ns, this.m);
        this.crack(cool, ns, this.skelEm, 1.6 * Math.pow(cool, 1.6));
        ns++;
        // Crown collapsing into ash.
        if (age < COLLAPSE_S) {
          const k = 1 - age / COLLAPSE_S;
          this.v.set(tree.x, y + H * 0.25 * (1 - k), z);
          this.s.set(H * k, H * k * k, H * k);
          this.m.compose(this.v, this.q, this.s);
          this.crowns.setMatrixAt(nc, this.m);
          this.crowns.setColorAt(nc, C_CHAR);
          this.writeEm(this.crownEm, nc, C_EM_BURN, 0.8 * k, 1);
          nc++;
        }
        continue;
      }
      nt++;
      const c = this.c.copy(f.colors.foliage);
      c.offsetHSL(0, 0, ((tree.col * 0.618) % 1) * 0.05 - 0.025);
      let scale = 1;
      let lean = sway * (0.02 + 0.01 * Math.abs(f.wind)) * Math.sin(f.time * 1.3 + tree.x * 0.7);
      if (st === CELL_BURNING && fire) {
        const ig = fire.canopyIgnitedAt[tree.col - fire.minCol] ?? -1;
        const age = ig >= 0 ? fire.time - ig : 99;
        const I = fire.layerIntensity(tree.col, LAYER.CANOPY);
        const f0 = fire.cellFuel0(tree.col, LAYER.CANOPY) || 1;
        const b = Math.min(1, Math.max(0, 1 - fire.cellFuel(tree.col, LAYER.CANOPY) / f0));
        const fl = f.flags.reducedFlash ? 1 : 0.85 + 0.15 * Math.sin(f.time * 11 + tree.x * 3.1);
        if (age < IGNITE_S) {
          const w = age / IGNITE_S;
          c.lerp(C_IGNITE, w);
          this.writeEm(this.crownEm, nc, C_EM_IGNITE, (1.4 + 1.2 * I) * fl, w);
        } else {
          c.copy(C_BURN).lerp(C_CHAR, b);
          this.writeEm(this.crownEm, nc, C_EM_BURN, (0.6 + 0.8 * I) * 2.2 * fl, 1.02);
          scale = 1 - 0.45 * b;
        }
        if (!this.flared.has(tree.col)) {
          this.flared.add(tree.col);
          this.onCrownFlare(tree.x);
        }
        lean *= 2;
        // Charring trunk glows too.
        this.writeEm(this.trunkEm, nt - 1, C_EM_BURN, 0.5 + I, 1);
        this.trunks.setColorAt(nt - 1, C_BURN);
      } else {
        this.writeEm(this.crownEm, nc, C_EM_BURN, 0, 0);
      }
      this.q.setFromAxisAngle(this.ax, lean);
      this.v.set(0, 1, 0);
      this.v.set(tree.x, y, z);
      this.s.set(H * scale, H * (0.7 + 0.3 * scale), H * scale);
      this.m.compose(this.v, this.q, this.s);
      this.crowns.setMatrixAt(nc, this.m);
      this.crowns.setColorAt(nc, c);
      nc++;
    }
    this.finish(this.crowns, nc);
    this.finish(this.trunks, nt);
    this.finish(this.skels, ns);
    for (const a of this.attrs) a.needsUpdate = true;
  }

  private finish(im: InstancedMesh, n: number): void {
    im.count = n;
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
  }

  private writeEm(arr: Float32Array, i: number, c: Color, k: number, w: number): void {
    arr[i * 4] = c.r * k;
    arr[i * 4 + 1] = c.g * k;
    arr[i * 4 + 2] = c.b * k;
    arr[i * 4 + 3] = w;
  }

  private crack(cool: number, i: number, out: Float32Array, strength: number): void {
    const c = this.ec;
    if (cool > 0.5) c.copy(C_CRACK_MID).lerp(C_CRACK_HOT, (cool - 0.5) * 2);
    else c.copy(C_CRACK_COLD).lerp(C_CRACK_MID, cool * 2);
    this.writeEm(out, i, c, 1, strength);
  }

  dispose(): void {
    for (const im of [this.crowns, this.trunks, this.skels]) {
      im.geometry.dispose();
      (im.material as MeshLambertMaterial).dispose();
      im.dispose();
    }
  }
}
