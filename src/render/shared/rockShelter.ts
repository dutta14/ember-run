import type { RefugeDef, RefugeDefOf } from '../../sim/terrain';
import { rockColumnHash } from '../../sim/refugeTerrain';
import type { Species } from '../../sim/species';
import { REFUGE_KINDS } from '../../config/rules/animals';
import { ROCK_OUTCROP_3D, ROCK_SHELTER_3D } from '../../config/look/three/refuges';
import { RENDER3D } from '../../config/look/camera';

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

/** The drawn fox's widest height at actor base scale `base` (m). */
export function foxDrawn(base: number): number {
  const O = ROCK_OUTCROP_3D;
  return O.FOX_M * base * O.WIDE_MAX;
}

/**
 * Decision 66: how much rock `def`'s height is lifted as `formation` at actor base scale `base`, so the pile's top is
 * `PILE_FOX` and the knoll's peak `KNOLL_FOX` drawn foxes tall at the widest framing (1 at least, `LIFT_MAX` at most).
 */
export function rockLift(def: RefugeDefOf<'rock'>, formation: RockFormation, base: number): number {
  const O = ROCK_OUTCROP_3D;
  const k = formation === 'pile' ? O.PILE_FOX : O.KNOLL_FOX;
  return Math.min(O.LIFT_MAX, Math.max(1, (k * foxDrawn(base)) / def.mass.height));
}

/**
 * The drawn opening of rock `def` (decision 74), in metres from the def with heights over the crack floor, so the
 * procedural outcrop draws it and the slots fit it (an authored rock can supply its own): its middle `m`, its floor
 * half-width `hw`, its apex's x `ax` and height `apex`, and each side's (left, right) pointedness `pw` and wobble phase.
 */
export interface RockOpening {
  m: number;
  hw: number;
  ax: number;
  apex: number;
  pw: readonly [number, number];
  ph: readonly [number, number];
}

/** Rock `def`'s opening drawn as `formation` at actor base scale `actorBase`. */
export function rockOpening(def: RefugeDefOf<'rock'>, formation: RockFormation, actorBase: number): RockOpening {
  const O = ROCK_OUTCROP_3D;
  const isPile = formation === 'pile';
  const H = def.mass.height * rockLift(def, formation, actorBase);
  const m = (def.shelter.x0 + def.shelter.x1) / 2;
  // Decision 71: the pile's gap is a little wider (`PILE_GAP_WIDEN`), so a sheltered rabbit's silhouette shows.
  const hw = (def.shelter.x1 - def.shelter.x0) / 2 + O.GAP_PAD + (isPile ? O.PILE_GAP_WIDEN : 0);
  const mid = O.GAP_MID + (isPile ? O.PILE_GAP_MID_ADD : 0);
  const [sL, sR, phL, phR, sAx] = O.OPEN_SALTS;
  const h = (salt: number): number => rockColumnHash(def.mass.seed, salt);
  // The side's power from its share at half height (GAP_MID ± jitter): 1 − ½^pw = mid.
  const pw = (salt: number): number =>
    Math.log(1 - Math.min(O.OPEN_MID_MAX, Math.max(O.OPEN_MID_MIN, mid + (h(salt) - 0.5) * 2 * O.GAP_JITTER))) / Math.log(0.5);
  return {
    m,
    hw,
    ax: m + (h(sAx) - 0.5) * O.AX_K * hw,
    apex: isPile ? Math.max(mouthHeight(def), O.PILE_GAP_FOX * O.FOX_M * actorBase) : O.KNOLL_GAP_K * H,
    pw: [pw(sL), pw(sR)],
    ph: [h(phL) * Math.PI * 2, h(phR) * Math.PI * 2],
  };
}

/**
 * The opening's width share on `side` at share `t` of the apex: 1 at the floor, 0 at the apex, its side bowing out
 * (`1 − t^pw`, so it reads pointed, never a straight-sided triangle) with a low wobble that is 0 at both ends. Its
 * foot (`FOOT_T`) stands at the full floor width, so the sim's mouth is open air at trail level (decision 74).
 */
export function openingShare(o: RockOpening, side: -1 | 1, t: number): number {
  const O = ROCK_OUTCROP_3D;
  const i = side < 0 ? 0 : 1;
  const tt = Math.min(1, Math.max(0, t));
  const wob = O.GAP_JITTER * 0.5 * Math.sin(Math.PI * tt) * Math.sin(2 * Math.PI * tt + o.ph[i]);
  const pointed = 1 - tt ** o.pw[i] + wob;
  return Math.min(1, Math.max(0, pointed, 1 - ease(O.FOOT_T[0], O.FOOT_T[1], tt)));
}

/** The opening's edge on `side` at share `t` of the apex (0 the floor, 1 the apex). */
export function openingEdge(o: RockOpening, side: -1 | 1, t: number): number {
  return o.ax + (o.m + side * o.hw - o.ax) * openingShare(o, side, t);
}

/** The interior's scale at `d` metres in from the face: across (`sx`) and up (`sy`), into `out`. */
export function openingTaper(d: number, out: { sx: number; sy: number }): { sx: number; sy: number } {
  const O = ROCK_OUTCROP_3D;
  const t = Math.max(0, d) / O.CRACK_DEPTH;
  out.sx = 1 - 0.5 * O.TUNNEL_TAPER * t;
  out.sy = 1 - O.TUNNEL_TAPER * t;
  return out;
}

const tap = { sx: 1, sy: 1 };

/**
 * The opening's `side` edge at depth `d` in from the face and height `y` over the crack floor, exactly as the
 * interior's ring of `RING_N` + 1 points per side draws it (M9.98's tunnel, the dressing's veils), or NaN above its apex.
 */
export function openingEdgeAt(o: RockOpening, side: -1 | 1, d: number, y: number): number {
  const O = ROCK_OUTCROP_3D;
  const { sx, sy } = openingTaper(d, tap);
  const n = O.RING_N;
  const lo = -O.RING_DROP;
  let px = o.m + (openingEdge(o, side, 0) - o.m) * sx;
  let py = lo;
  if (y <= py) return px;
  for (let i = 1; i <= n; i++) {
    const qx = o.m + (openingEdge(o, side, i / n) - o.m) * sx;
    const qy = lo + ((o.apex * i) / n - lo) * sy;
    if (y <= qy) return px + ((qx - px) * (y - py)) / (qy - py);
    px = qx;
    py = qy;
  }
  return Number.NaN;
}

const fitSpan = { lo: 0, hi: 0 };

/**
 * Decision 74 (R2 row 21): the span of x where a head `top` over the crack floor at `depth` in is seen through opening
 * `o` along the camera's rising view (`VIEW_RISE`), `FIT_PAD` inside its edges at every depth on the way out; when no
 * x fits, the middle of the narrowest point (lo = hi). Reused; read at once.
 */
export function openingFit(o: RockOpening, depth: number, top: number): { lo: number; hi: number } {
  const S = ROCK_SHELTER_3D;
  let lo = -Infinity;
  let hi = Infinity;
  for (let k = 0; k <= S.FIT_STEPS; k++) {
    const d = (depth * k) / S.FIT_STEPS;
    const y = top + S.VIEW_RISE * (depth - d);
    const l = openingEdgeAt(o, -1, d, y);
    const r = openingEdgeAt(o, 1, d, y);
    if (Number.isNaN(l) || Number.isNaN(r)) {
      lo = hi = o.ax;
      break;
    }
    lo = Math.max(lo, l + S.FIT_PAD);
    hi = Math.min(hi, r - S.FIT_PAD);
  }
  if (lo > hi) lo = hi = (lo + hi) / 2;
  fitSpan.lo = lo;
  fitSpan.hi = hi;
  return fitSpan;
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

const tallest: Species[] = [];
const openings = new WeakMap<RefugeDefOf<'rock'>, { base: number; pile: RockOpening; knoll: RockOpening }>();
const rowSpan = { lo: 0, hi: 0 };

/** Rock `def`'s two formations' openings at actor base `actorBase`, cached per def (the planner runs every frame). */
function openingsOf(def: RefugeDefOf<'rock'>, actorBase: number): { pile: RockOpening; knoll: RockOpening } {
  let c = openings.get(def);
  if (!c || c.base !== actorBase) {
    c = { base: actorBase, pile: rockOpening(def, 'pile', actorBase), knoll: rockOpening(def, 'knoll', actorBase) };
    openings.set(def, c);
  }
  return c;
}

/**
 * Decision 74: the span where a head `top` over the floor at `depth` in shows through rock `def`'s opening in either
 * formation (the slots come from the def, not the drawn formation, so an authored M9.982 rock keeps them), within
 * `[lo, hi]`; a span that can't fit collapses to its middle. Reused; read at once.
 */
function fitRow(def: RefugeDefOf<'rock'>, actorBase: number, depth: number, top: number, lo: number, hi: number): { lo: number; hi: number } {
  const o = openingsOf(def, actorBase);
  let a = lo;
  let b = hi;
  for (const op of [o.pile, o.knoll]) {
    const f = openingFit(op, depth, top);
    a = Math.max(a, f.lo);
    b = Math.min(b, f.hi);
  }
  if (a > b) a = b = (Math.max(lo, Math.min(hi, a)) + Math.max(lo, Math.min(hi, b))) / 2;
  rowSpan.lo = a;
  rowSpan.hi = b;
  return rowSpan;
}

/** The owlet ledge slot's x on `side` of rock `def` at actor base `actorBase` (decision 74): the builder draws its ledge there. */
export function owletLedgeX(def: RefugeDefOf<'rock'>, side: -1 | 1, actorBase: number): number {
  const O = ROCK_OUTCROP_3D;
  const S = ROCK_SHELTER_3D;
  const x = side < 0 ? def.shelter.x0 + S.OWLET_IN : def.shelter.x1 - S.OWLET_IN;
  // The widest framing's owlet, so the drawn ledge and the slot agree whatever the framing.
  const top = O.SIDE_LEDGE_Y + (S.HEAD.owlet * actorBase * O.WIDE_MAX) / RENDER3D.ACTOR_SCALE;
  const f = fitRow(def, actorBase, S.LEDGE_DEPTH, top, def.shelter.x0 + S.EDGE, def.shelter.x1 - S.EDGE);
  return Math.min(f.hi, Math.max(f.lo, x));
}

/**
 * Slots for the animals sheltered in rock `def`, in arrival order (`kinds`), into `out` (grown as needed, reused):
 * rows fill front to back by species preference, centred and alternating outward, rows B and C half a slot off the row
 * in front, each row within the span its tallest head shows through the opening (decision 74; `actorBase`: the
 * outcrop's actor base scale). Past capacity (more animals, or `scale` > 1 for a larger actor scale) rows compress;
 * nobody leaves the mouth.
 */
export function planRockSlots(
  def: RefugeDefOf<'rock'>,
  kinds: readonly Species[],
  out: RockSlot[],
  scale = 1,
  actorBase = scale * RENDER3D.ACTOR_SCALE,
): void {
  const S = ROCK_SHELTER_3D;
  const lo = def.shelter.x0 + S.EDGE;
  const hi = def.shelter.x1 - S.EDGE;
  count.fill(0);
  tallest.length = 0;
  for (let r = 0; r < 3; r++) cap[r] = Math.max(1, Math.floor((S.ROW_CAP[r] ?? 1) / Math.max(1, scale)));
  for (let i = 0; i < kinds.length; i++) {
    const kind = kinds[i] ?? 'rabbit';
    const pref = PREF[kind];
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
    const t = tallest[row];
    if (t === undefined || S.HEAD[kind] > S.HEAD[t]) tallest[row] = kind;
  }
  for (let i = 0; i < kinds.length; i++) {
    const s = (out[i] ??= { x: 0, z: 0, rise: 0, row: 0 });
    const row = rowOf[i] ?? 0;
    const j = rankOf[i] ?? 0;
    s.row = row;
    if (row === 3) {
      s.x = owletLedgeX(def, j === 0 ? -1 : 1, actorBase);
      s.z = ROCK_OUTCROP_3D.FACE_Z - S.LEDGE_DEPTH;
      s.rise = ROCK_OUTCROP_3D.SIDE_LEDGE_Y;
      continue;
    }
    const depth = S.ROW_DEPTH[row] ?? 0;
    const rise = crackRise(depth);
    const f = fitRow(def, actorBase, depth, rise + S.HEAD[tallest[row] ?? 'rabbit'] * scale, lo, hi);
    const a = f.lo;
    const b = f.hi;
    const n = count[row] ?? 1;
    const sp = (b - a) / Math.max(cap[row] ?? 1, n);
    // Centre, then alternately right and left; an even row sits half a slot left so it stays symmetric.
    const p = j === 0 ? 0 : j % 2 === 1 ? (j + 1) / 2 : -j / 2;
    let x = (a + b) / 2 + p * sp - (n % 2 === 0 ? sp / 2 : 0);
    const front = row > 0 ? (count[row - 1] ?? 0) : -1;
    if (front > 0 && front % 2 === n % 2) x += sp / 2;
    s.x = Math.min(b, Math.max(a, x));
    s.z = ROCK_OUTCROP_3D.FACE_Z - depth;
    s.rise = rise;
  }
}
