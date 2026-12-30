import type { RefugeDef, RefugeDefOf } from '../../sim/terrain';
import { rockColumnHash } from '../../sim/refugeTerrain';
import type { Species } from '../../sim/species';
import { REFUGE_KINDS } from '../../config/rules/animals';
import { ROCK_OUTCROP_3D, ROCK_SHELTER_3D } from '../../config/look/three/refuges';

/**
 * The rock shelter laid out in metres from the def (design-spec §2.1, §4.2): the drawn mouth, the crack's floor steps,
 * the apron's drawn bare patches and the sheltered animals' slots. The procedural outcrop, the followers and an
 * authored M16 rock all read these, never the mesh.
 */

/** The mouth's crawl height for effects (shimmer, anchor): clamp(0.3 · mass.height, 1.9, 2.5) m. */
export function mouthHeight(def: RefugeDefOf<'rock'>): number {
  const O = ROCK_OUTCROP_3D;
  return Math.min(O.MOUTH_H_MAX, Math.max(O.MOUTH_H_MIN, O.MOUTH_H_K * def.mass.height));
}

/** M9.98 decision 57: the two drawn formations of a rock refuge. */
export type RockFormation = 'pile' | 'knoll';

/**
 * Which formation rock `def` is drawn as: the boulder pile (A) or the cave knoll (D), about half each, hashed from the
 * drawn mass's seed (itself hashed from the id and x0). Render only: the sim's def, mouth, apron and capacity are the same
 * for both.
 */
export function rockFormation(def: RefugeDefOf<'rock'>): RockFormation {
  const O = ROCK_OUTCROP_3D;
  return rockColumnHash(def.mass.seed, O.PICK_SALT) < O.PILE_SHARE ? 'pile' : 'knoll';
}

/** The crack floor's drawn rise above the trail at `depth` metres in from the face (ledges B and C). */
export function crackRise(depth: number): number {
  const O = ROCK_OUTCROP_3D;
  return depth >= O.LEDGE_C_AT ? O.LEDGE_C_Y : depth >= O.LEDGE_B_AT ? O.LEDGE_B_Y : 0;
}

/** Hermite ease of `v` from `a` to `b` (0 → 1). */
function ease(a: number, b: number, v: number): number {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (1 + 2 * (1 - t));
}

/**
 * A crawling animal's rise above the crack floor at `depth` in from the face (negative: in front of it): the ledges
 * as small eased steps (design-spec §4.1). The trail runs flush into the mouth over the worn patch (no sill).
 */
export function crawlRise(depth: number): number {
  const O = ROCK_OUTCROP_3D;
  const w = ROCK_SHELTER_3D.STEP_W;
  return O.LEDGE_B_Y * ease(O.LEDGE_B_AT - w, O.LEDGE_B_AT, depth) + (O.LEDGE_C_Y - O.LEDGE_B_Y) * ease(O.LEDGE_C_AT - w, O.LEDGE_C_AT, depth);
}

/** The crack's drawn floor: the highest trail height across the mouth, so the ground never shows through it. */
export function crackFloor(def: RefugeDefOf<'rock'>, heightAt: (x: number) => number): number {
  const { x0, x1 } = def.shelter;
  return Math.max(heightAt(x0), heightAt((x0 + x1) / 2), heightAt(x1 - 0.01));
}

export interface RockAnchor {
  x: number;
  z: number;
  half: number;
}

/**
 * Where effects anchor on a rock: the mouth's middle, just in front of the face, and the mouth's half-width. Fills
 * `out` (it runs every frame for every rock in view; callers read it at once).
 */
export function rockAnchor(def: RefugeDefOf<'rock'>, out: RockAnchor): RockAnchor {
  out.x = (def.shelter.x0 + def.shelter.x1) / 2;
  out.z = ROCK_OUTCROP_3D.FACE_Z + 0.5;
  out.half = (def.shelter.x1 - def.shelter.x0) / 2;
  return out;
}

/** The rock refuge whose span widened by `margin` either side contains `x` (`[x0 − margin, x1 + margin)`), or null. */
export function rockNear(defs: readonly RefugeDef[], x: number, margin: number): RefugeDefOf<'rock'> | null {
  for (const d of defs) if (d.kind === 'rock' && x >= d.x0 - margin && x < d.x1 + margin) return d;
  return null;
}

/** How a column of a rock's span and apron is drawn (decision 9). */
export type ApronCell = 'none' | 'vegetated' | 'bare' | 'sparse';

/** Longest run of low columns looked back over (a longer run is vanishingly rare: 0.3¹⁶). */
const RUN_SCAN = 16;

/**
 * Column `col` around rock `def`: outside `[x0 − APRON_M, x1 + APRON_M)` none; else vegetated when the sim's own
 * column hash is at least `BARE_DRAW_BELOW`, bare when below, except every 4th low column of a run, drawn sparse (one
 * tuft), so no bare run is wider than 3 m.
 */
export function rockApronAt(def: RefugeDefOf<'rock'>, col: number): ApronCell {
  const R = REFUGE_KINDS.rock;
  const lo = def.x0 - R.APRON_M;
  if (col < lo || col >= def.x1 + R.APRON_M) return 'none';
  if (rockColumnHash(def.id, col) >= R.BARE_DRAW_BELOW) return 'vegetated';
  let run = 0;
  for (let c = col - 1; c >= lo && run < RUN_SCAN && rockColumnHash(def.id, c) < R.BARE_DRAW_BELOW; c--) run++;
  return run % 4 === 3 ? 'sparse' : 'bare';
}

/** A sheltered animal's place in the crack: x, z, and its floor's rise above the trail; row 3 is a side ledge. */
export interface RockSlot {
  x: number;
  z: number;
  rise: number;
  row: number;
}

/** Rows A, B, C, then the side ledges, in each species' order of preference (design-spec §4.2). */
const PREF: Readonly<Record<Species, readonly number[]>> = {
  rabbit: [0, 1, 2],
  deer: [1, 2, 0],
  owlet: [3, 0, 1, 2],
};
const LEDGES = 2;
const rowOf: number[] = [];
const rankOf: number[] = [];
const count = [0, 0, 0, 0];
const cap = [0, 0, 0, LEDGES];

/**
 * Slots for the animals sheltered in rock `def`, in arrival order (`kinds`), into `out` (grown as needed, reused):
 * rows fill front to back by species preference, centred and alternating outward, rows B and C half a slot off the row
 * in front. Past capacity (more animals, or `scale` > 1 for a larger actor scale) rows compress; nobody leaves the mouth.
 */
export function planRockSlots(def: RefugeDefOf<'rock'>, kinds: readonly Species[], out: RockSlot[], scale = 1): void {
  const S = ROCK_SHELTER_3D;
  const lo = def.shelter.x0 + S.EDGE;
  const hi = def.shelter.x1 - S.EDGE;
  const w = hi - lo;
  const mid = (lo + hi) / 2;
  count.fill(0);
  for (let r = 0; r < 3; r++) cap[r] = Math.max(1, Math.floor((S.ROW_CAP[r] ?? 1) / Math.max(1, scale)));
  for (let i = 0; i < kinds.length; i++) {
    const pref = PREF[kinds[i] ?? 'rabbit'];
    let row = -1;
    for (const r of pref) {
      if ((count[r] ?? 0) < (cap[r] ?? 0)) {
        row = r;
        break;
      }
    }
    if (row < 0) {
      let best = Infinity;
      for (const r of pref) {
        if (r === 3) continue;
        const fill = (count[r] ?? 0) / (cap[r] ?? 1);
        if (fill < best) {
          best = fill;
          row = r;
        }
      }
    }
    rowOf[i] = row;
    rankOf[i] = count[row] ?? 0;
    count[row] = (count[row] ?? 0) + 1;
  }
  for (let i = 0; i < kinds.length; i++) {
    const s = (out[i] ??= { x: 0, z: 0, rise: 0, row: 0 });
    const row = rowOf[i] ?? 0;
    const j = rankOf[i] ?? 0;
    s.row = row;
    if (row === 3) {
      s.x = j === 0 ? def.shelter.x0 + 0.5 : def.shelter.x1 - 0.5;
      s.z = ROCK_OUTCROP_3D.FACE_Z - S.LEDGE_DEPTH;
      s.rise = ROCK_OUTCROP_3D.SIDE_LEDGE_Y;
      continue;
    }
    const n = count[row] ?? 1;
    const sp = w / Math.max(cap[row] ?? 1, n);
    // Centre, then alternately right and left; an even row sits half a slot left so it stays symmetric.
    const p = j === 0 ? 0 : j % 2 === 1 ? (j + 1) / 2 : -j / 2;
    let x = mid + p * sp - (n % 2 === 0 ? sp / 2 : 0);
    const front = row > 0 ? (count[row - 1] ?? 0) : -1;
    if (front > 0 && front % 2 === n % 2) x += sp / 2;
    s.x = Math.min(hi, Math.max(lo, x));
    const depth = S.ROW_DEPTH[row] ?? 0;
    s.z = ROCK_OUTCROP_3D.FACE_Z - depth;
    s.rise = crackRise(depth);
  }
}
