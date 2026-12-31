import { ROCK_KIT_3D, ROCK_OUTCROP_3D } from '../../../config/look/three/refuges';
import { KIT_CORES, KIT_WINGS, type KitPartName } from '../../../content/contract';
import type { RefugeDefOf } from '../../../sim/terrain';
import { crackFloor, rockFormation, rockLift, rockOpening, type RockFormation, type RockOpening } from '../../shared/rockShelter';
import type { QualityTier } from '../../types';
import { h01 } from '../frame';
import { plantRise, type RockPlant } from './rockDressing';
import type { KitInterior } from './rockInterior';

/**
 * The authored rock's assembler (M9.982 architecture §3, decisions 5–9): from a rock def, a tier and the actor scale,
 * where each kit piece goes. The core's mouth sockets land on the sim's mouth (`shelter.x0`, `shelter.x1`) at the crack
 * floor; wing pieces, chosen and ordered from the rock's seed, fill each side out to the rock's ends (`x0`, `x1`),
 * overlapping their neighbour; plants go at the pieces' feet. Pure and deterministic: it reads only the def, the tier,
 * the actor scale, the drawn ground and the kit's measured shapes, and returns placements (part, matrix), so it is
 * tested without three.js. Wings are authored for the right-hand side (inner end at −x) and mirrored for the left.
 */

export type V3 = readonly [number, number, number];

/** One kit part as measured from the loaded file: its bounds in its own frame, its mouth sockets (cores), its triangles. */
export interface KitPartShape {
  min: V3;
  max: V3;
  sockets?: { l: V3; r: V3 };
  triangles: number;
  /** A core's crack as authored (`rockInterior.ts`), measured at load; absent on a kit with no open crack. */
  interior?: KitInterior;
  /** The top within `END_M` of its −x and +x ends (its own frame), measured at load: the pile's staircase reads them. */
  ends?: [number, number];
}

/** A formation's kit as measured: the parts the file holds. */
export type KitShapes = Partial<Record<KitPartName, KitPartShape>>;

/** A placed piece: its part, its column-major 4×4 matrix (scale, mirror in x, translate; no rotation) and its extent. */
export interface KitPlacement {
  part: KitPartName;
  matrix: number[];
  sx: number;
  sy: number;
  sz: number;
  /** Mirrored in x (the matrix's x scale is negative): the mesh's winding flips. */
  mirrored: boolean;
  /** World extent along the trail, its bottom and top. */
  x0: number;
  x1: number;
  y: number;
  top: number;
  /** −1 a left wing, 1 a right wing, 0 the core. */
  side: -1 | 0 | 1;
}

export interface RockAssembly {
  formation: RockFormation;
  core: KitPartName;
  /** The core first, then each side's wings from the core outward (left, then right). */
  placements: KitPlacement[];
  plants: RockPlant[];
  /** World x of `socket_mouth_l` and `socket_mouth_r`. */
  sockets: [number, number];
  /** The pieces' highest point, and the lifted target it follows (`min(mass.height × lift, TOP_M)`). */
  top: number;
  target: number;
  /** Triangles of the placed pieces, each copy counted. */
  triangles: number;
  lift: number;
  /** The crack floor (trail level at the mouth) and the opening the dressing and the slots fit. */
  floor: number;
  opening: RockOpening;
}

interface Wing {
  part: KitPartName;
  flipped: boolean;
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
const width = (p: KitPartShape): number => p.max[0] - p.min[0];
const height = (p: KitPartShape): number => p.max[1] - p.min[1];
/**
 * A core's height as the choice between cores reads it (decision 64): to `CORE_H_STEP`, so each rock picks the same
 * core on every tier, whose authored heights differ by a few centimetres (knoll `core_low` 6.45 / 6.38 / 6.33 m).
 */
const nominal = (p: KitPartShape): number => Math.round(height(p) / ROCK_KIT_3D.CORE_H_STEP) * ROCK_KIT_3D.CORE_H_STEP;

/** Column-major scale (mirrored in x when `m` is −1) then translate. */
function matrixOf(m: number, sx: number, sy: number, sz: number, tx: number, ty: number, tz: number): number[] {
  return [m * sx, 0, 0, 0, 0, sy, 0, 0, 0, 0, sz, 0, tx, ty, tz, 1];
}

/** The lowest drawn ground over `[a, b]` (sampled each metre and at both ends). */
function lowest(footAt: (x: number) => number, a: number, b: number): number {
  let y = Math.min(footAt(a), footAt(b));
  for (let x = Math.ceil(a); x < b; x++) y = Math.min(y, footAt(x));
  return y;
}

/**
 * Candidate wing sequences for one side, inner to outer, in groups tried in order. The pile: descending subsets of the
 * trails (they shrink outward), the full run continued by `trail_s` alone, each repeat flipped against its neighbour
 * (design-spec §2.1). The knoll: a shoulder then caps alternating `cap_l` / `cap_r` from a seeded start, so the crown's
 * seam heights continue (design-spec §2.2) and it always ends on a cap (pm-spec 11); caps alone only where no shoulder
 * fits. A cap that comes round again is flipped against its last copy.
 */
function candidates(formation: RockFormation, shapes: KitShapes, shoulder: KitPartName | null, seed: number): Wing[][][] {
  const K = ROCK_KIT_3D;
  const out: Wing[][] = [];
  if (formation === 'pile') {
    const trails = KIT_WINGS.pile.filter((p) => shapes[p]);
    for (let mask = 1; mask < 1 << trails.length; mask++) {
      const seq: Wing[] = trails.filter((_, i) => (mask >> i) & 1).map((part) => ({ part, flipped: false }));
      out.push(seq);
      const last = trails[trails.length - 1];
      if (last !== 'trail_s' || seq[seq.length - 1]?.part !== last) continue;
      for (let n = seq.length; n < K.MAX_WINGS; n++) {
        const prev = out[out.length - 1] as Wing[];
        out.push([...prev, { part: last, flipped: !(prev[prev.length - 1] as Wing).flipped }]);
      }
    }
    return [out];
  }
  const caps = KIT_WINGS.knoll.filter((p) => p.startsWith('cap_') && shapes[p]);
  if (caps.length === 0) return [];
  const first = Math.floor(h01(seed + K.CAP_SALT, 1) * caps.length) % caps.length;
  return (shoulder ? [[shoulder], []] : [[]]).map((lead) => {
    const group: Wing[][] = [];
    const seq: Wing[] = lead.map((part) => ({ part, flipped: false }));
    const seen = new Map<KitPartName, boolean>();
    for (let n = 0; seq.length < K.MAX_WINGS; n++) {
      const part = caps[(first + n) % caps.length] as KitPartName;
      const was = seen.get(part);
      const flipped = was === undefined ? false : !was;
      seen.set(part, flipped);
      seq.push({ part, flipped });
      group.push([...seq]);
    }
    return group;
  });
}

/** A sequence's reach past the core's end (overlaps counted), at common scale `c` and overlap `o`. */
const reachOf = (len: number, n: number, c: number, o: number): number => c * len - n * o;

interface Fit {
  seq: Wing[];
  scales: number[];
  overlap: number;
}

/** The side's wings from the first group that reaches the end (`fitGroup`). */
function fitSide(groups: Wing[][][], shapes: KitShapes, need: number, seed: number, salt: number): Fit | null {
  for (const g of groups) {
    const fit = fitGroup(g, shapes, need, seed, salt);
    if (fit) return fit;
  }
  return null;
}

/** The sequence whose natural scale is nearest 1 (a seeded pick among near ties), then its scales. */
function fitGroup(seqs: Wing[][], shapes: KitShapes, need: number, seed: number, salt: number): Fit | null {
  const K = ROCK_KIT_3D;
  const aim = need + K.AIM_PAST;
  const midO = (K.OVERLAP_MIN + K.OVERLAP_MAX) / 2;
  const scored: { seq: Wing[]; len: number; score: number }[] = [];
  for (const seq of seqs) {
    const len = seq.reduce((a, w) => a + width(shapes[w.part] as KitPartShape), 0);
    const n = seq.length;
    const lo = reachOf(len, n, K.WING_S_MIN, K.OVERLAP_MAX);
    const hi = reachOf(len, n, K.WING_S_MAX, K.OVERLAP_MIN);
    if (hi < need || lo > need + K.OVERHANG_M) continue;
    scored.push({ seq, len, score: Math.abs(Math.log((aim + n * midO) / len)) });
  }
  if (scored.length === 0) return null;
  const best = Math.min(...scored.map((s) => s.score));
  const pool = scored.filter((s) => s.score <= best + K.WING_JITTER);
  const pick = pool[Math.floor(h01(seed + K.SEQ_SALT + salt, 1) * pool.length) % pool.length] as (typeof pool)[number];
  const n = pick.seq.length;
  const c = clamp((aim + n * midO) / pick.len, K.WING_S_MIN, K.WING_S_MAX);
  const solve = (scales: number[]): Fit | null => {
    const sum = scales.reduce((a, s, i) => a + s * width(shapes[(pick.seq[i] as Wing).part] as KitPartShape), 0);
    const o = clamp((sum - aim) / n, K.OVERLAP_MIN, K.OVERLAP_MAX);
    const reach = sum - n * o;
    return reach >= need && reach <= need + K.OVERHANG_M ? { seq: pick.seq, scales, overlap: o } : null;
  };
  // A seeded wobble around the common scale, sorted so the side never grows outward (pm-spec 11: the pile thins).
  const wobble = pick.seq
    .map((_, i) => clamp(c * (1 + K.WING_JITTER * (2 * h01(seed + K.JITTER_SALT + salt, i + 1) - 1)), K.WING_S_MIN, K.WING_S_MAX))
    .sort((a, b) => b - a);
  return solve(wobble) ?? solve(pick.seq.map(() => c));
}

/**
 * The placement plan for rock `def` drawn from a kit measured as `shapes`, on tier `tier` at actor base scale
 * `actorBase`, its feet on the drawn ground `footAt`. Null when the kit can't build it (no core with sockets, or no
 * wing sequence reaches an end): the caller draws the procedural rock instead.
 */
export function assembleRock(
  def: RefugeDefOf<'rock'>,
  tier: QualityTier,
  actorBase: number,
  shapes: KitShapes,
  footAt: (x: number) => number = () => def.waterY,
): RockAssembly | null {
  const K = ROCK_KIT_3D;
  const O = ROCK_OUTCROP_3D;
  const formation = rockFormation(def);
  const lift = rockLift(def, formation, actorBase);
  const target = Math.min(def.mass.height * lift, O.TOP_M);
  const ceiling = def.waterY + O.TOP_M;
  const floor = crackFloor(def, footAt);
  const seed = def.mass.seed;

  let core: KitPartName | null = null;
  for (const c of KIT_CORES) {
    const s = shapes[c];
    if (!s?.sockets) continue;
    const best = core ? (shapes[core] as KitPartShape) : null;
    if (!best || Math.abs(Math.log(target / nominal(s))) < Math.abs(Math.log(target / nominal(best)))) core = c;
  }
  // Decision 64: the lift (decision 66) floors every rock's target at a few fox heights, so at the game's scales the
  // nearest core is always `core_tall`. A rock the planner made low (unlifted) takes `core_low` whenever its y scale
  // (within `ASPECT_MAX` of x, under the ceiling) still reaches the lifted target.
  const low = shapes.core_low;
  if (core && core !== 'core_low' && low?.sockets && def.mass.height <= K.LOW_MASS_M) {
    const lsx = clamp((def.shelter.x1 - def.shelter.x0) / (low.sockets.r[0] - low.sockets.l[0]), 1 - K.CORE_S_TOL, 1 + K.CORE_S_TOL);
    const reach = nominal(low) * Math.min(K.ASPECT_MAX * lsx, (ceiling - floor) / (low.max[1] - low.sockets.l[1]));
    if (reach >= target * (1 - K.LOW_REACH_TOL)) core = 'core_low';
  }
  if (!core) return null;
  const cs = shapes[core] as KitPartShape;
  const sock = cs.sockets as { l: V3; r: V3 };
  const { shelter } = def;
  const sx = clamp((shelter.x1 - shelter.x0) / (sock.r[0] - sock.l[0]), 1 - K.CORE_S_TOL, 1 + K.CORE_S_TOL);
  const ctx = (shelter.x0 + shelter.x1) / 2 - (sx * (sock.l[0] + sock.r[0])) / 2;
  const sy = Math.min(clamp(target / height(cs), K.ASPECT_MIN * sx, K.ASPECT_MAX * sx), (ceiling - floor) / (cs.max[1] - sock.l[1]));
  const ty = floor - sy * sock.l[1];
  const depth = def.mass.depth * Math.min(lift, O.DEPTH_LIFT_MAX);
  const sz = clamp(depth / (sock.l[2] - cs.min[2]), K.ASPECT_MIN * sx, K.ASPECT_MAX * sx);
  const tz = Math.min(O.FACE_Z - sz * sock.l[2], O.FACE_Z + K.FRONT_OUT - sz * cs.max[2]);
  const coreAt: KitPlacement = {
    part: core,
    matrix: matrixOf(1, sx, sy, sz, ctx, ty, tz),
    sx,
    sy,
    sz,
    mirrored: false,
    x0: ctx + sx * cs.min[0],
    x1: ctx + sx * cs.max[0],
    y: ty + sy * cs.min[1],
    top: ty + sy * cs.max[1],
    side: 0,
  };
  const placements: KitPlacement[] = [coreAt];

  // Wings are authored against the tall core: they keep that core's height ratio to whichever core is drawn.
  const tall = shapes.core_tall ?? cs;
  const hf = (sy * height(cs)) / height(tall);
  const needL = coreAt.x0 - def.x0;
  const needR = def.x1 - coreAt.x1;
  const sh = { l: shapes.shoulder_l ? 'shoulder_l' : null, r: shapes.shoulder_r ? 'shoulder_r' : null } as const;
  // The knoll's long shoulder goes on the side with further to fill (design-spec §2.2).
  const longRight = needR >= needL;
  const shoulderOf = (side: -1 | 1): KitPartName | null =>
    (side === 1) === longRight ? (sh.r ?? sh.l) : (sh.l ?? sh.r);
  for (const side of [-1, 1] as const) {
    const need = side < 0 ? needL : needR;
    if (need <= 0) continue;
    // A short side tucks its first wing further into the core (never nearer the mouth than `MOUTH_CLEAR`).
    const edge0 = side < 0 ? coreAt.x0 : coreAt.x1;
    const all = candidates(formation, shapes, shoulderOf(side), seed + side);
    // The pile tries first the runs whose first wing can come down to the staircase off the core's end at its
    // smallest and most sunk (decision 42): a low core end starts with a smaller trail rather than step up.
    const coreEnd = formation === 'pile' && cs.ends ? ty + sy * (side < 0 ? cs.ends[0] : cs.ends[1]) - footAt(edge0) : Infinity;
    const lowestIn = (p: KitPartShape): number =>
      p.ends ? K.ASPECT_MIN * K.WING_S_MIN * (p.ends[0] - p.min[1] - K.WING_BURY * height(p)) : 0;
    const stairs = Number.isFinite(coreEnd)
      ? all.map((g) => g.filter((seq) => lowestIn(shapes[(seq[0] as Wing).part] as KitPartShape) <= K.STAIR_RISE * coreEnd))
      : [];
    const groups = [...stairs, ...all];
    const room = side * (edge0 - (side < 0 ? ctx + sx * sock.l[0] : ctx + sx * sock.r[0])) - K.OVERLAP_MAX - K.MOUTH_CLEAR;
    let fit: Fit | null = null;
    let tuck = 0;
    for (let i = 0; !fit && i * K.TUCK_STEP <= Math.min(K.TUCK_MAX, room); i++) {
      tuck = i * K.TUCK_STEP;
      fit = fitSide(groups, shapes, need + tuck, seed, side);
    }
    if (!fit) return null;
    let inner = edge0 - side * tuck;
    let prevTop = coreAt.top;
    // The pile's staircase (design-spec §2.1): the outer end's top of the piece a wing joins (the core is never mirrored).
    const coreEnds = cs.ends;
    let prevOuter = coreEnds ? ty + sy * (side < 0 ? coreEnds[0] : coreEnds[1]) : coreAt.top;
    fit.seq.forEach((w, i) => {
      const p = shapes[w.part] as KitPartShape;
      const s = fit.scales[i] as number;
      const edge = inner - side * fit.overlap;
      const outer = edge + side * s * width(p);
      const mirrored = side < 0 !== w.flipped;
      const m = mirrored ? -1 : 1;
      const tx = edge - m * s * (w.flipped ? p.max[0] : p.min[0]);
      const a = Math.min(edge, outer);
      const b = Math.max(edge, outer);
      const ground = lowest(footAt, a, b) - K.SINK;
      // Never above its inner neighbour (pm-spec 11) nor `TOP_M`: scaled down to the aspect limit, then sunk, at most
      // `WING_BURY` of its height (pm-spec 12's half-buried allowance).
      const limit = Math.min(ceiling, prevTop);
      // On the pile its inner end also stays within `STAIR_RISE` of that outer end, over the ground (local, from its foot).
      const base = ground + K.SINK;
      const ends = formation === 'pile' ? p.ends : undefined;
      const innerAtMax = side < 0 === (m > 0);
      const rin = ends ? (innerAtMax ? ends[1] : ends[0]) - p.min[1] : 0;
      const rout = ends ? (innerAtMax ? ends[0] : ends[1]) - p.min[1] : 0;
      const stair = base + K.STAIR_RISE * Math.max(0, prevOuter - base);
      const fitY = Math.min((limit - ground) / p.max[1], rin > 0 ? (stair - ground) / rin : Infinity);
      // The knoll's shoulder keeps the core's own height scale and sinks until its inner end meets the core's end
      // (decision 43): on `core_low` (ends 3.8 m against the shoulders' 5 m) that hides the core's turf end walls.
      const meet = formation === 'knoll' && i === 0 && w.part.startsWith('shoulder') && coreEnds && p.ends ? prevOuter : null;
      const hw = meet === null ? hf : sy;
      const wy = Math.max(K.ASPECT_MIN * s, Math.min(clamp(hw, K.ASPECT_MIN * s, K.ASPECT_MAX * s), fitY));
      const shIn = meet === null || !p.ends ? 0 : (innerAtMax ? p.ends[1] : p.ends[0]) - p.min[1];
      const over = Math.max(
        ground + wy * height(p) - limit,
        ends ? ground + wy * rin - stair : 0,
        meet === null ? 0 : ground + wy * shIn - meet,
      );
      const y = ground - Math.max(0, Math.min(over, K.WING_BURY * wy * height(p)));
      const wz = clamp(Math.min(sz, depth / (p.max[2] - p.min[2])), K.ASPECT_MIN * s, K.ASPECT_MAX * s);
      const wty = y - wy * p.min[1];
      const top = wty + wy * p.max[1];
      placements.push({
        part: w.part,
        matrix: matrixOf(m, s, wy, wz, tx, wty, O.FACE_Z - wz * p.max[2]),
        sx: s,
        sy: wy,
        sz: wz,
        mirrored,
        x0: a,
        x1: b,
        y,
        top,
        side,
      });
      prevTop = top;
      prevOuter = ends ? y + wy * rout : top;
      inner = outer;
    });
  }

  const top = Math.max(...placements.map((p) => p.top));
  const triangles = placements.reduce((a, p) => a + (shapes[p.part]?.triangles ?? 0), 0);
  return {
    formation,
    core,
    placements,
    plants: plantsAt(def, tier, formation, placements, footAt),
    sockets: [ctx + sx * sock.l[0], ctx + sx * sock.r[0]],
    top,
    target,
    triangles,
    lift,
    floor,
    opening: rockOpening(def, formation, actorBase),
  };
}

/**
 * Plants at the pieces' feet (pm-spec 17): tufts at every join and at each side's outer foot, a few shrubs at seeded
 * joins, all in front of the face, never on the mouth or its worn patch, sized down near `TOP_M` (decision 74) and
 * capped by the tier's counts (decisions 69, 74).
 */
function plantsAt(
  def: RefugeDefOf<'rock'>,
  tier: QualityTier,
  formation: RockFormation,
  placements: readonly KitPlacement[],
  footAt: (x: number) => number,
): RockPlant[] {
  const K = ROCK_KIT_3D;
  const O = ROCK_OUTCROP_3D;
  const seed = def.mass.seed + K.PLANT_SALT;
  const feet: number[] = [];
  const core = placements[0] as KitPlacement;
  for (const side of [-1, 1] as const) {
    const wings = placements.filter((p) => p.side === side);
    let inner = side < 0 ? core.x0 : core.x1;
    for (const w of wings) {
      const outer = side < 0 ? w.x0 : w.x1;
      const edge = side < 0 ? w.x1 : w.x0;
      feet.push((inner + edge) / 2);
      inner = outer;
    }
    feet.push(inner);
  }
  const plants: RockPlant[] = [];
  const add = (kind: RockPlant['kind'], px: number, pz: number, s: number, salt: number): void => {
    const { shelter } = def;
    if (px > shelter.x0 - O.WORN_PAD && px < shelter.x1 + O.WORN_PAD) return;
    if (px < def.x0 - K.PLANT_PAD || px > def.x1 + K.PLANT_PAD) return;
    const y = footAt(px) - K.SINK;
    const fit = Math.min(s, (def.waterY + O.TOP_M - y) / plantRise(kind));
    if (fit < s * 0.5) return;
    plants.push({ kind, x: px, y, z: pz, s: fit, yaw: h01(salt, 1) * Math.PI * 2, tint: h01(salt, 2) });
  };
  const shrubs = tier === 'low' ? O.SHRUBS_LOW : tier === 'medium' ? O.SHRUBS_MEDIUM : O.SHRUBS_HIGH;
  const order = feet.map((x, i) => ({ x, k: h01(seed + i, 0) })).sort((a, b) => a.k - b.k);
  order.slice(0, shrubs).forEach(({ x }, i) => add('shrub', x, O.FACE_Z - K.PLANT_Z_IN, K.SHRUB_S + K.SHRUB_S_ADD * h01(seed + i, 1), seed + i));
  // Round the feet, so the tier's cap thins every foot alike and each join keeps its first tuft.
  for (let n = 0; n < K.FOOT_TUFTS; n++)
    feet.forEach((fx, f) => {
      const salt = seed + f * K.FOOT_TUFTS + n;
      const px = fx + K.TUFT_SPREAD * (2 * h01(salt, 0) - 1);
      const pz = O.FACE_Z + O.TUFT_CLEAR - K.PLANT_Z_IN * h01(salt, 2);
      add('tuft', px, pz, K.TUFT_S + K.TUFT_S_ADD * h01(salt, 1), salt);
    });
  const most = formation === 'pile' ? Math.min(O.TUFTS_HIGH, O.PILE_TUFTS) : O.TUFTS_HIGH;
  const cap = Math.min(most, tier === 'low' ? O.TUFTS_LOW : tier === 'medium' ? O.TUFTS_MEDIUM : O.TUFTS_HIGH);
  let tufts = 0;
  return plants.filter((p) => p.kind !== 'tuft' || ++tufts <= cap);
}
