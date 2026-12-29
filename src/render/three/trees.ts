import { Color } from 'three';
import type { BiomePresentation } from '../../biomes/presentation';
import type { BiomeSampler } from '../../biomes/sampler';
import { pickSide } from '../../biomes/schedule';
import { TREE_ART } from '../../config/look/trees';
import { LAYER, LAYERS } from '../../config/rules/engine';
import { FIRE_FX } from '../../config/look/fire';
import { CELL_BURNING, CELL_BURNT, type FireGrid } from '../../sim/fire';
import type { Terrain } from '../../sim/terrain';
import type { Forest } from './forest';
import { smooth01 } from './colorMath';
import type { Frame } from './frame';
import { pickSpecies, treeHash, type Species } from './treeSpecies';
import { TREE_SPECIES_3D, TREES_3D } from '../../config/look/three/trees';
import { liveColor } from './liveColor';

const TAU = Math.PI * 2;

export const C_EM_IGNITE = liveColor(() => TREES_3D.C_EM_IGNITE);
export const C_EM_BURN = liveColor(() => TREES_3D.C_EM_BURN);
export const C_CRACK_HOT = liveColor(() => TREES_3D.C_CRACK_HOT);
export const C_CRACK_MID = liveColor(() => TREES_3D.C_CRACK_MID);
export const C_CRACK_COLD = liveColor(() => TREES_3D.C_CRACK_COLD);

/** z of a sim tree: taller trees stand further back so crowns don't cover the strip. */
export function treeZ(H: number): number {
  return -(0.2 * H + 0.3);
}

/** easeInOutSine on 0..1. */
export const easeInOutSine = (k: number): number => 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, Math.max(0, k)));

/** Crack colour #ffb060 → #ff5a1e → #8a1a10 as `cool` goes 1 → 0 (M2 §5). */
export function crackColor(cool: number, out: Color): Color {
  if (cool > 0.5) return out.copy(C_CRACK_MID()).lerp(C_CRACK_HOT(), (cool - 0.5) * 2);
  return out.copy(C_CRACK_COLD()).lerp(C_CRACK_MID(), cool * 2);
}

/** Canopy heat of a column, 0..1 of the ignition threshold (render-only read of the sim). */
function canopyHeat01(fire: FireGrid, col: number): number {
  if (!fire.inGrid(col)) return 0;
  const k = (col - fire.minCol) * LAYERS + LAYER.CANOPY;
  return Math.min(1, ((fire.heatWild[k] ?? 0) + (fire.heatBack[k] ?? 0)) / fire.table.IGNITION_HEAT);
}

/**
 * Species of a sim tree (stable per column) from the biome picked for its column (§5.1 rule 3); aspen never stands
 * within `aspenRefugeM` of a refuge (§B.1).
 */
function gameplaySpecies(t: Pick<Terrain, 'refuges'>, biomes: BiomeSampler<BiomePresentation>, col: number, x: number): Species {
  const v = biomes.def(pickSide(biomes.blendAt(x), col)).vegetation;
  const sp = pickSpecies(col, v.shares[0]);
  if (sp !== 'aspen') return sp;
  const m = v.aspenRefugeM;
  for (const r of t.refuges) if (x > r.x0 - m && x < r.x1 + 1 + m) return 'fir';
  return sp;
}

/**
 * The sim's trees (gameplay row), written into the shared Forest: three species with sway,
 * a permanent bottom-up scorch from canopy heat, the ignition wipe and glow, crown collapse
 * into charred stubs, and bark-masked cooling cracks (design spec §B.7).
 */
export class TreesView {
  /** Crown flares near the fox shake the camera (set by the renderer). */
  onCrownFlare: (x: number) => void = () => {};
  private readonly flared = new Set<number>();
  /** Per-column eased scorch (never decreases within a run). */
  private readonly scorch = new Map<number, number>();
  private readonly c = new Color();

  constructor(private readonly forest: Forest) {}

  reset(): void {
    this.flared.clear();
    this.scorch.clear();
  }

  update(f: Frame): void {
    const t = f.world.terrain;
    const fire = f.title ? null : f.world.fire;
    const rm = f.flags.reducedMotion;
    const rf = f.flags.reducedFlash;
    const lod = f.art.lod[0];
    const aw = Math.abs(f.weather.windVis);
    const kE = 1 - Math.exp(-f.dt / TREE_ART.TREE.scorchTau);
    const fo = this.forest;
    for (const tree of t.trees) {
      if (tree.x < f.c0 - 4 || tree.x > f.c1 + 4) continue;
      const H = tree.height;
      const id = tree.col;
      const sp = gameplaySpecies(t, f.biomes, id, tree.x);
      const spec = TREE_ART.TREE[sp];
      const it = fo.green();
      it.x = tree.x;
      it.y = t.heightAt(tree.x) - 0.1;
      it.z = treeZ(H);
      it.H = H;
      it.yaw = treeHash(id, 5) * TAU;
      it.sxz = 0.92 + 0.16 * treeHash(id, 6);
      it.value = 0.85 + 0.15 * treeHash(id, 2);
      it.phase = treeHash(id, 3) * TAU;
      it.gap = sp === 'pine' && treeHash(id, 7) < 0.33 ? TREE_SPECIES_3D.GAP_WHORL : -1;
      let swayK = 1;
      let freqK = 1;
      const st = fire ? fire.cellState(id, LAYER.CANOPY) : 0;
      // Scorch: eased up from canopy heat, never down; a burning/burnt crown is fully scorched.
      let sc = this.scorch.get(id) ?? 0;
      if (fire) {
        const tgt = st !== 0 ? 1 : smooth(0.15, 0.7, canopyHeat01(fire, id));
        if (tgt > sc) sc += (tgt - sc) * kE;
        if (sc > 0.002) this.scorch.set(id, sc);
      }
      it.scorch = sc;
      swayK *= 1 + 0.3 * sc;
      if (st === CELL_BURNING && fire) {
        const ig = fire.canopyIgnitedAt[id - fire.minCol] ?? -1;
        const age = ig >= 0 ? fire.time - ig : 99;
        const I = fire.layerIntensity(id, LAYER.CANOPY);
        const f0 = fire.cellFuel0(id, LAYER.CANOPY) || 1;
        const b = Math.min(1, Math.max(0, 1 - fire.cellFuel(id, LAYER.CANOPY) / f0));
        const fl = rf ? 1 : 0.85 + 0.15 * Math.sin(f.time * 11 + tree.x * 3.1);
        it.burn = b;
        if (age < TREES_3D.IGNITE_S) {
          it.wipe = (age / TREES_3D.IGNITE_S) * 1.02;
          em(it, C_EM_IGNITE(), (1.4 + 1.2 * I) * fl);
        } else {
          it.wipe = 1.02;
          em(it, C_EM_BURN(), (0.6 + 0.8 * I) * 2.2 * fl);
        }
        it.crack = b > 0.5 ? (b - 0.5) * 0.8 : 0;
        if (!this.flared.has(id)) {
          this.flared.add(id);
          this.onCrownFlare(tree.x);
        }
        swayK *= 1.6;
        freqK = 1.3;
      } else if (st === CELL_BURNT && fire) {
        const bt = fire.burntAt[t.idx(id)] ?? -1;
        const age = bt >= 0 ? fire.time - bt : 99;
        const cool = Math.max(0, 1 - age / FIRE_FX.CRACK_COOL_S);
        const k = rm ? 1 : easeInOutSine(age / TREES_3D.COLLAPSE_S);
        it.burn = 1;
        it.collapse = Math.max(0.001, k);
        it.wipe = 1.02;
        crackColor(cool, this.c);
        it.er = this.c.r;
        it.eg = this.c.g;
        it.eb = this.c.b;
        it.crack = 1.6 * Math.pow(cool, 1.6);
        // M4.9 (audit §3.5): the collapsed crown's char and the fresh cracks smoulder on for TREE_ART.AFTERGLOW.crownS,
        // easing out, rather than going dark with the 0.9 s collapse.
        const g = TREE_ART.AFTERGLOW.crownK * (1 - smooth01(age / TREE_ART.AFTERGLOW.crownS));
        if (g > 0) {
          it.er += C_EM_BURN().r * g;
          it.eg += C_EM_BURN().g * g;
          it.eb += C_EM_BURN().b * g;
        }
        swayK *= 0.3;
      }
      const A = spec.sway * aw * 0.1 * swayK;
      it.swayF = spec.freq * Math.sqrt(10 / H) * freqK;
      if (rm) {
        // §H: a static downwind lean of 0.5·A (sway is frozen in the shader by uTime = 0 phase use).
        it.swayA = 0.5 * A;
        it.swayF = 0;
        it.phase = Math.asin(0.15);
      } else it.swayA = A;
      fo.add(sp, lod);
    }
  }

  dispose(): void {
    this.scorch.clear();
  }
}

function smooth(a: number, b: number, x: number): number {
  const k = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
}

function em(it: { er: number; eg: number; eb: number }, c: Color, k: number): void {
  it.er = c.r * k;
  it.eg = c.g * k;
  it.eb = c.b * k;
}
