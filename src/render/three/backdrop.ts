import { type Camera, Color, DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, Matrix4, type MeshLambertMaterial, Quaternion, Vector3 } from 'three';
import { pickSide } from '../../biomes/schedule';
import { TREE_ART } from '../../config/look/trees';
import { LAYER } from '../../config/rules/engine';
import { CELL_BURNING, CELL_BURNT } from '../../sim/fire';
import { type HandleOf, kitGeometry } from './content/kit';
import type { Forest } from './forest';
import { createFgUniforms, fgAspectScale, fgGroundedZ, fgInnerEdgeNdc, fgSpansFrame, fgTrunkAlpha, fgTrunkMaterial, fgTrunkRadius, fgTrunkScreenScale, type FgUniforms } from './fgTrunk';
import { createRowTrees, genRow, rowSpecies, type RowParams } from './backdropRows';
import { fgTrunkScale, halfWidthAt, h01, stripX, type Frame } from './frame';
import type { FogUniforms } from './materials';
import { floorY, meander } from './terrain';
import { treeHash } from './treeSpecies';
import { crackColor, easeInOutSine } from './trees';
import { BACKDROP_3D, FG_TRUNK_3D, TREE_SPECIES_3D, BACKDROP_PINE_ROWS_3D } from '../../config/look/three/trees';
import { liveColor } from './liveColor';

interface PineRow extends RowParams {
  z: number;
}
/** Backdrop pine rows B3, B2, B1 (B1 doubles as the burn proxy behind the strip); M4.94 clumping from TREE_ART.BACKDROP. */
/** One row read live from config (decision 28): the far/mid/near placement and its TREE_ART.BACKDROP clumping. */
function pineRow(at: 'far' | 'mid' | 'near', i: 0 | 1 | 2): PineRow {
  const b = () => TREE_ART.BACKDROP[i];
  return {
    get z(): number {
      return BACKDROP_PINE_ROWS_3D[at].z;
    },
    get spacing(): number {
      return BACKDROP_PINE_ROWS_3D[at].spacing;
    },
    get hMin(): number {
      return BACKDROP_PINE_ROWS_3D[at].hMin;
    },
    get hMax(): number {
      return BACKDROP_PINE_ROWS_3D[at].hMax;
    },
    get wave(): number {
      return b().wave;
    },
    get clear(): number {
      return b().clear;
    },
    get clearW(): readonly [number, number] {
      return b().clearW;
    },
    get clearP(): number {
      return b().clearP;
    },
    get jitter(): number {
      return b().jitter;
    },
    get tall(): number {
      return b().tall;
    },
    get tallH(): number {
      return b().tallH;
    },
  };
}
export const ROWS: readonly PineRow[] = [pineRow('far', 0), pineRow('mid', 1), pineRow('near', 2)];
const FG_CAP = 16;
const UP = new Vector3(0, 1, 0);

export const C_EMIT = liveColor(() => BACKDROP_3D.C_EMIT);

function smooth(a: number, b: number, x: number): number {
  const k = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
}

/** Backdrop pine rows (into the shared Forest, with the B1 burn proxy) and foreground trunk silhouettes. */
export class Backdrop {
  readonly fg: InstancedMesh;
  readonly fgU: FgUniforms = createFgUniforms();
  /** Per visible fg trunk: world x, y, z and width scale (QA: screen-band check). */
  readonly fgPlaced: number[] = [];
  private readonly m = new Matrix4();
  private readonly q = new Quaternion();
  private readonly v = new Vector3();
  private readonly s = new Vector3();
  private readonly c = new Color();
  private readonly rowOut = createRowTrees();
  /** M96-9: per-instance opacity (aFgA). */
  private readonly fgA = new Float32Array(FG_CAP);
  private readonly fgAAttr = new InstancedBufferAttribute(this.fgA, 1).setUsage(DynamicDrawUsage);

  constructor(
    fog: FogUniforms,
    private readonly forest: Forest,
    /** The foreground trunk's content (the `trunk` scenery kit). */
    trunk: HandleOf<'kit'>,
  ) {
    const fgGeo = kitGeometry(trunk);
    fgGeo.setAttribute('aFgA', this.fgAAttr);
    this.fg = new InstancedMesh(fgGeo, fgTrunkMaterial(fog, this.fgU), FG_CAP);
    // After the actor glows (30), so a fading trunk's depth write can't cut holes in them (M96-9 review).
    this.fg.renderOrder = 31;
    this.fg.instanceMatrix.setUsage(DynamicDrawUsage);
    this.fg.frustumCulled = false;
    this.fg.count = 0;
  }

  /** `cssW`: the main view's width in css px (M96-9 fg trunk width cull). */
  update(f: Frame, camera: Camera, cssW = 1280): void {
    this.updatePines(f);
    this.updateFg(f, camera, cssW);
  }

  /** QA: how many visible fg trunks end inside the frame (a floating bottom or a cut top); must be 0. */
  fgFloating(camera: Camera): number {
    let c = 0;
    const p = this.fgPlaced;
    for (let i = 0; i + 3 < p.length; i += 4) if (!fgSpansFrame(camera, p[i] as number, p[i + 1] as number, p[i + 2] as number)) c++;
    return c;
  }

  /** QA: NDC distance from the screen centre to the nearest fg trunk inner edge (Infinity if none on screen). */
  fgMinInnerNdc(camera: Camera): number {
    let m = Infinity;
    const p = this.fgPlaced;
    for (let i = 0; i + 3 < p.length; i += 4) m = Math.min(m, fgInnerEdgeNdc(camera, p[i] as number, p[i + 1] as number, p[i + 2] as number, p[i + 3] as number));
    return m;
  }

  /**
   * Backdrop rows into the shared Forest (§B.1, §B.7): B1 is the burn proxy with the full
   * stages (scorch from the distance to the front), B2 scorch + burning tint, B3 tint only.
   */
  private updatePines(f: Frame): void {
    const t = f.world.terrain;
    const fire = f.title ? null : f.world.fire;
    const front = f.frontX;
    const rm = f.flags.reducedMotion;
    const fo = this.forest;
    const aw = Math.abs(f.weather.windVis);
    const dens = f.art.density;
    for (let ri = 0; ri < ROWS.length; ri++) {
      const row = ROWS[ri];
      if (!row) continue;
      // ROWS are far → near: 0 = B3, 1 = B2, 2 = B1.
      const b = 3 - ri;
      const lod = f.art.lod[b === 1 ? 0 : b === 2 ? 1 : 2];
      const half = halfWidthAt(f, row.z, 1.15);
      const m = meander(row.z);
      // M4.94 W16: clumped row (stable per run seed and row); the budget is the old even row's slot count.
      const cap = Math.ceil((2 * half) / row.spacing) + 2;
      const trees = genRow(row, (Math.imul(f.world.seed | 0, 7919) + ri * 1009) | 0, f.camX - half, f.camX + half, dens, cap, this.rowOut);
      for (let k = 0; k < trees.n; k++) {
        const i = trees.slot[k] ?? 0;
        const hs = h01(i, 1000 + ri * 17);
        const x = trees.x[k] ?? 0;
        const col = Math.floor(x - m);
        if (t.isWater(col) || t.isWater(col - 1) || t.isWater(col + 1) || t.isWater(col + 2)) continue;
        const id = i * 7 + ri * 100003;
        const H = trees.h[k] ?? row.hMin;
        // §5.1 rule 3: each tree takes its own biome's row shares, picked by its id at its x.
        const veg = f.biomes.def(pickSide(f.biomes.blendAt(x), id)).vegetation;
        const sp = rowSpecies(id, veg.shares[b] ?? veg.shares[3], H, row.hMax);
        const spec = TREE_ART.TREE[sp];
        const it = fo.green();
        it.z = row.z + (h01(i, 1200 + ri) - 0.5) * 4;
        it.x = x;
        it.y = floorY(t, x, it.z) - 0.2;
        it.H = H;
        it.yaw = hs * 6.28;
        it.sxz = 0.9 + 0.2 * hs;
        it.value = 0.85 + 0.15 * h01(i, 1400 + ri);
        it.phase = treeHash(id, 3) * 6.283 + ri;
        it.gap = sp === 'pine' && treeHash(id, 7) < 0.33 ? TREE_SPECIES_3D.GAP_WHORL : -1;
        let swayK = b === 3 ? 0.5 : 1;
        let freqK = 1;
        if (fire) {
          const gs = fire.cellState(col, LAYER.GROUND);
          const cs = fire.cellState(col, LAYER.CANOPY);
          const bt = gs === CELL_BURNT ? (fire.burntAt[t.idx(col)] ?? -1) : -1;
          const age = bt >= 0 ? fire.time - bt : 99;
          // Burn proxy: trees near the live front burn; behind it they stand as charcoal.
          const nearFront = front !== null && x > front - 14 && x < front + 2;
          const burning = cs === CELL_BURNING || gs === CELL_BURNING || (gs === CELL_BURNT && nearFront && age < 6);
          if (b < 3) it.scorch = gs === CELL_BURNT || burning ? 1 : front !== null ? smooth(18, 4, x - front) : 0;
          if (burning) {
            const I = Math.max(fire.layerIntensity(col, LAYER.CANOPY), fire.layerIntensity(col, LAYER.GROUND), 0.4);
            const fl = f.flags.reducedFlash ? 1 : 0.8 + 0.2 * Math.sin(f.time * 9 + i * 2.3);
            const k = (0.8 + 1.2 * I) * fl * (b === 1 ? 1.4 : 1);
            it.er = C_EMIT().r * k;
            it.eg = C_EMIT().g * k;
            it.eb = C_EMIT().b * k;
            it.burn = 0.5;
            it.wipe = 1.02;
            swayK *= 1.6;
            freqK = 1.3;
          } else if (gs === CELL_BURNT) {
            it.burn = 1;
            it.wipe = 1.02;
            if (b === 1) {
              const since = nearFront ? age - 6 : age;
              it.collapse = rm ? 1 : Math.max(0.001, easeInOutSine(since / 0.9));
              const cool = Math.max(0, 1 - age / 14);
              crackColor(cool, this.c);
              it.er = this.c.r;
              it.eg = this.c.g;
              it.eb = this.c.b;
              it.crack = 1.6 * Math.pow(cool, 1.6);
              swayK *= 0.3;
            }
          }
        }
        const A = spec.sway * aw * 0.1 * swayK * (1 + 0.3 * it.scorch);
        if (rm) {
          it.swayA = 0.5 * A;
          it.swayF = 0;
          it.phase = Math.asin(0.15);
        } else {
          it.swayA = A;
          it.swayF = spec.freq * Math.sqrt(10 / H) * freqK;
        }
        fo.add(sp, lod);
      }
    }
  }

  private updateFg(f: Frame, camera: Camera, cssW: number): void {
    const t = f.world.terrain;
    const half = halfWidthAt(f, 6, 1.3);
    const SP = 52;
    const i0 = Math.floor((f.camX - half) / SP);
    const i1 = Math.ceil((f.camX + half) / SP);
    const v = this.v;
    v.set(f.world.fox.x, t.heightAt(f.world.fox.x) + 0.5, 0).project(camera);
    const foxNdc = v.x;
    this.fgPlaced.length = 0;
    // Portrait / narrow frames: no foreground trunks at all (no room for edge framing).
    const aspectK = fgAspectScale(f.aspect);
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
      // Owner rule: the base must never be seen. Move the trunk nearer until its floor contact is below
      // the frame, and thin it by the distance ratio so its on-screen width stays the same.
      const z0 = 4 + 3 * h01(i, 2002);
      const z = fgGroundedZ(camera, x, z0, (zz) => floorY(t, x, zz));
      if (z === null) continue;
      const y = floorY(t, x, z) - FG_TRUNK_3D.FG_SINK;
      const camZ = camera.position.z;
      const w = (1 + 0.4 * h01(i, 2003)) * Math.min(1, (camZ - z) / Math.max(1e-3, camZ - z0));
      // Screen-space clearance (owner bug): sample the silhouette over the visible height and keep
      // the innermost centre / widest half-width, so a tilted camera can't sneak an edge inward.
      let cx = 0;
      let inner = Infinity;
      let hw = 0;
      let seen = false;
      for (let h = -20; h <= 40; h += 4) {
        const r = fgTrunkRadius(h) * w;
        v.set(x - r, y + h, z).project(camera);
        const l = v.x;
        if (v.z > 1 || Math.abs(v.y) > 1.15) continue;
        v.set(x + r, y + h, z).project(camera);
        const c = (l + v.x) / 2;
        const hh = Math.abs(v.x - l) / 2;
        seen = true;
        if (Math.abs(c) - hh < inner) {
          inner = Math.abs(c) - hh;
          cx = c;
        }
        hw = Math.max(hw, hh);
      }
      if (!seen || aspectK <= 0) continue;
      // Thin out (no popping) toward the central band and the fox; the M3 world-x fox clearance stays too.
      const k = Math.min(fgTrunkScreenScale(cx, hw + 0.01, foxNdc), fgTrunkScale(stripX(f, x, z), f.world.fox.x), aspectK);
      // M96-9: fade out by width scale and on-screen width (css px), culled at 0: never a hairline.
      const alpha = fgTrunkAlpha(k, hw * k * cssW);
      if (alpha <= 0) continue;
      this.fgA[n] = alpha;
      v.set(x, y, z);
      // Branch stubs point away from the screen centre.
      this.q.setFromAxisAngle(UP, cx < 0 ? Math.PI : 0);
      this.s.set(w * k, 1, w * k);
      this.m.compose(v, this.q, this.s);
      this.fg.setMatrixAt(n, this.m);
      this.fgPlaced.push(x, y, z, w * k);
      n++;
    }
    this.fg.count = n;
    this.fg.instanceMatrix.needsUpdate = true;
    this.fgAAttr.needsUpdate = true;
    // Dim fire rim on the trunks as the fire nears.
    const rk = TREE_ART.FG.rimK * Math.min(1, f.n * 1.2) * (f.frontX === null ? 0 : 1);
    this.fgU.uFgRim.value.setHex(TREE_ART.FG.rim).multiplyScalar(rk);
  }

  dispose(): void {
    this.fg.geometry.dispose();
    (this.fg.material as MeshLambertMaterial).dispose();
    this.fg.dispose();
  }
}
