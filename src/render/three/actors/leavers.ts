import { LAYER } from '../../../config/rules/engine';
import { EXIT_3D } from '../../../config/look/actors/exit';
import { SHAKE_3D } from '../../../config/look/actors/shake';
import { ROCK_OUTCROP_3D, ROCK_SHELTER_3D } from '../../../config/look/three/refuges';
import { CELL_BURNT, type FireGrid } from '../../../sim/fire';
import type { Species } from '../../../sim/species';
import type { RefugeDefOf, Terrain } from '../../../sim/terrain';
import type { RefugeKind } from '../../../sim/types';
import type { LeaverFact, LeaverPhase } from '../../diagnostics';
import { smoothstep } from '../colorMath';
import { h01 } from '../frame';
import { DEG } from '../species/kit';
import { meander } from '../terrain';
import type { FollowerMem } from './parts';

/**
 * M9.99 (D17): a saved animal's exit, drawn by the renderer after the sim marks it `escaping` and kept after the sim
 * removes it. Its route is laid out once, at its first escaping frame, in meander-adjusted x (`xp`: the sim column a
 * drawn point stands on is `floor(x - meander(z))`); every pose after that is a pure function of its age on the sim
 * clock, so it pauses, freezes on run over and replays with the sim (P19).
 */
export interface Leaver {
  readonly id: number;
  readonly kind: Species;
  readonly refuge: RefugeKind;
  readonly refugeId: number;
  /** Sim time of escape start (the animal's `stateT`), and its lane in its refuge's group. */
  readonly t0: number;
  readonly lane: number;
  /** The memory it was drawn with as a follower (gait phase, blends), carried on. */
  readonly mem: FollowerMem;
  /** Comes out of water (wet fur), and shakes or pauses on the bank (stream rabbits and deer). */
  wet: boolean;
  shakeS: number;
  /** Reduced motion was on during its bank shake: a still pause for the rest of it (criterion 42), the rolls easing out by `shakeK`. */
  still: boolean;
  shakeK: number;
  /** Start delay, the climb's length, and the end of each phase (seconds from `t0`). */
  delay: number;
  climbS: number;
  climbEnd: number;
  shakeEnd: number;
  walkEnd: number;
  /** Steady walk pace (m/s): the default walk's, or the rock's, which must clear the face and get away behind it. */
  walkV: number;
  /** Seconds from `t0` a fast fade started (replaced, blocked or out of the pool); NaN while it hasn't. */
  fastAt: number;
  /** The climb: P0 (drawn start) → P1 → P2 in (xp, z); the walk: P2 → W1, then along `dir` kept in `[lo, hi]`. */
  readonly p: Float64Array;
  y0: number;
  yaw0: number;
  dirX: number;
  dirZ: number;
  lo: number;
  hi: number;
  /** No burnt ground within reach: it walks off over dry ground instead (criterion 13). */
  fallback: boolean;
  /** Last placed root (drawn x, y, z), its speed, the drawn ground under it, its fur soak and age, for diagnostics and the per-frame speed. */
  x: number;
  v: number;
  y: number;
  z: number;
  ground: number;
  soak: number;
  age: number;
}

/** What laying out a route reads: the sim's terrain and fire (read only) and the actor scale `S`. */
export interface ExitGround {
  readonly terrain: Terrain;
  readonly fire: FireGrid;
  readonly S: number;
}

/** One refuge kind's exit: where the climb ends and which way the walk goes. */
interface ExitRow<K extends RefugeKind> {
  /** Out of water: wet fur, and the bank shake for a species that has one. */
  readonly wet: boolean;
  plan(l: Leaver, def: RefugeDefOf<K>, g: ExitGround): void;
}

/** Route slots in `Leaver.p`, each an (xp, z) pair: the climb's P0 → P1 → P2, then the walk's turn W1. */
enum Slot {
  P0 = 0,
  P1 = 2,
  P2 = 4,
  W1 = 6,
  N = 8,
}
const { P0, P1, P2, W1 } = Slot;

/** Every refuge kind's exit (pm-spec criterion 1): a kind added to `RefugeKind` without a row fails the typecheck. */
export const EXITS: { readonly [K in RefugeKind]: ExitRow<K> } = {
  stream: {
    wet: true,
    plan(l, d, g) {
      const { S } = g;
      const E = EXIT_3D;
      // The bank nearer the backburn (the x0 side) unless it isn't burnt and the far one is (criterion 5).
      const near = burnt(g, d.x0 - 1) || !burnt(g, d.x1);
      const away = near ? -1 : 1;
      const edge = near ? d.x0 : d.x1;
      const row = l.lane % E.BANK_ROWS;
      const col = Math.floor(l.lane / E.BANK_ROWS);
      const want = edge + away * (E.BANK_M + col * E.COL_M) * S;
      region(l, g, want, away);
      const bx = clamp(want, l.lo, l.hi);
      const bz = Math.min(l.p[P0 + 1] ?? 0, (E.BANK_Z - E.ROW_M * row) * S);
      setP(l, P1, bx, bz);
      setP(l, P2, bx, bz);
      heading(l, away);
      setP(l, W1, bx, bz);
    },
  },
  rock: {
    wet: false,
    plan(l, d, g) {
      const { S } = g;
      const sx = l.p[P0] ?? 0;
      const tz = ROCK_OUTCROP_3D.FACE_Z + ROCK_SHELTER_3D.THRESHOLD;
      const fz = Math.max(tz, ROCK_OUTCROP_3D.FACE_Z + EXIT_3D.FACE_M * S);
      setP(l, P1, sx, tz);
      setP(l, P2, sx, fz);
      // Out of the mouth, then along the face round the nearer end of the outcrop (tie: −x), then away.
      const left = d.x0 - EXIT_3D.END_M * S;
      const right = d.x1 + EXIT_3D.END_M * S;
      const away = sx - left <= right - sx ? -1 : 1;
      const end = away < 0 ? left : right;
      setP(l, W1, end, fz);
      region(l, g, end, away);
      heading(l, away);
    },
  },
  meadow: {
    wet: false,
    plan(l, _d, g) {
      region(l, g, l.p[P0] ?? 0, -1);
      heading(l, -1);
      const x = clamp((l.p[P0] ?? 0) + l.dirX * EXIT_3D.STAND_M * g.S, l.lo, l.hi);
      const z = (l.p[P0 + 1] ?? 0) + l.dirZ * EXIT_3D.STAND_M * g.S;
      setP(l, P1, x, z);
      setP(l, P2, x, z);
      setP(l, W1, x, z);
    },
  },
};

/** A new leaver from an animal drawn at (x, y, z) with `yaw` on the previous frame; its route is laid out by `plan`. */
export function createLeaver(id: number, kind: Species, refuge: RefugeKind, refugeId: number, t0: number, lane: number, mem: FollowerMem, x: number, y: number, z: number, yaw: number): Leaver {
  const p = new Float64Array(Slot.N);
  p[P0] = x - meander(z);
  p[P0 + 1] = z;
  return { id, kind, refuge, refugeId, t0, lane, mem, wet: false, shakeS: 0, still: false, shakeK: 1, delay: 0, climbS: 0, climbEnd: 0, shakeEnd: 0, walkEnd: 0, walkV: 0, fastAt: Number.NaN, p, y0: y, yaw0: yaw, dirX: 0, dirZ: -1, lo: -Infinity, hi: Infinity, fallback: false, x, v: 0, y, z, ground: y, soak: 0, age: 0 };
}

/** Lay out `l`'s route at its refuge and its phase times (`shakeS`: the bank shake or pause, 0 for none). */
export function planLeaver<K extends RefugeKind>(l: Leaver, def: RefugeDefOf<K>, g: ExitGround, shakeS: number): void {
  const row = EXITS[def.kind as K];
  const E = EXIT_3D;
  row.plan(l, def, g);
  l.wet = row.wet;
  l.shakeS = row.wet ? shakeS : 0;
  l.climbS = clamp((dist(l.p, P0, P1) + dist(l.p, P1, P2)) / E.CLIMB_V, E.CLIMB_S, E.CLIMB_MAX_S);
  l.delay = Math.min(E.DELAY_S * (l.lane % E.DELAY_LANES), E.CLIMB_MAX_S - l.climbS);
  l.climbEnd = l.delay + l.climbS;
  l.shakeEnd = l.climbEnd + l.shakeS;
  const a = E.ACCEL_S / 2;
  const v = (E.WALK_M * g.S) / (E.WALK_S - a);
  // The rock's walk runs the face to W1 first, then must get AWAY_M × S behind the outcrop before the fade: a longer
  // walk, then a quicker one, up to WALK_V_MAX (past it the leaver fades short of the turn; QA flags such a rock).
  const need = def.kind === 'rock' ? dist(l.p, P2, W1) + E.AWAY_M * g.S : E.WALK_M * g.S;
  const walkS = clamp(need / v + a, E.WALK_S, E.WALK_MAX_S);
  l.walkV = Math.min(Math.max(v, E.WALK_V_MAX), need / (walkS - a));
  l.walkEnd = l.shakeEnd + walkS;
}

/** Seconds from `t0` the leaver is gone (its fade, or its fast fade, finished). */
export function leaverEnd(l: Leaver): number {
  const end = l.walkEnd + EXIT_3D.FADE_S;
  return Number.isNaN(l.fastAt) ? end : Math.min(end, l.fastAt + EXIT_3D.FAST_FADE_S);
}

/** Opacity at `age`: 1 until the fade, falling to 0 over `FADE_S` (or `FAST_FADE_S` from a fast fade). */
export function leaverAlpha(l: Leaver, age: number): number {
  const slow = 1 - clamp((age - l.walkEnd) / EXIT_3D.FADE_S, 0, 1);
  const fast = Number.isNaN(l.fastAt) ? 1 : 1 - clamp((age - l.fastAt) / EXIT_3D.FAST_FADE_S, 0, 1);
  return Math.min(slow, fast);
}

export function leaverPhase(l: Leaver, age: number, reduced: boolean): LeaverPhase {
  if (age < l.climbEnd) return 'climbOut';
  if (age < l.shakeEnd) return reduced || l.still ? 'pause' : 'shake';
  if (age < l.walkEnd && Number.isNaN(l.fastAt)) return 'walkOff';
  return 'fade';
}

/**
 * Fur soak at `age` (pm-spec criteria 38, 39): soaked through the climb, falling to `DAMP` through the shake or pause,
 * then dry over `DRY_S` of the walk (a stream owlet, which doesn't shake, from soaked over its whole walk off), dry by
 * the fade. 0 when it never was in water.
 */
export function leaverSoak(l: Leaver, age: number): number {
  if (!l.wet || age < l.climbEnd) return l.wet ? 1 : 0;
  const W = SHAKE_3D.wet;
  if (age < l.shakeEnd) return 1 - (1 - W.DAMP) * ((age - l.climbEnd) / l.shakeS);
  // A species with no shake (the owlet) dries over its whole walk off (criterion 39).
  const walk = l.walkEnd - l.shakeEnd;
  const shook = l.shakeS > 0;
  return (shook ? W.DAMP : 1) * (1 - clamp((age - l.shakeEnd) / (shook ? Math.min(W.DRY_S, walk) : walk), 0, 1));
}

/** Seconds into the leaver's current phase. */
export function phaseAge(l: Leaver, age: number, phase: LeaverPhase): number {
  switch (phase) {
    case 'climbOut':
      return age;
    case 'shake':
    case 'pause':
      return age - l.climbEnd;
    case 'walkOff':
      return age - l.shakeEnd;
    case 'fade':
      return age - (Number.isNaN(l.fastAt) ? l.walkEnd : Math.min(l.walkEnd, l.fastAt));
  }
}

/** Where the route puts the leaver at `age`: drawn x and z in `out` [x, z, yaw], and the climb's settle 0..1. */
export function routeAt(l: Leaver, age: number, out: Float64Array): number {
  const p = l.p;
  let xp: number;
  let z: number;
  let yaw: number;
  let settle = 1;
  if (age < l.climbEnd) {
    const u = eased(clamp((age - l.delay) / l.climbS, 0, 1), EXIT_3D.CLIMB_EASE);
    const a = dist(p, P0, P1);
    const b = dist(p, P1, P2);
    const s = u * (a + b);
    const [from, to, k] = s <= a ? [P0, P1, a > 0 ? s / a : 1] : [P1, P2, b > 0 ? (s - a) / b : 1];
    xp = lerp(p[from] ?? 0, p[to] ?? 0, k);
    z = lerp(p[from + 1] ?? 0, p[to + 1] ?? 0, k);
    const dx = (p[P2] ?? 0) - (p[P0] ?? 0);
    const dz = (p[P2 + 1] ?? 0) - (p[P0 + 1] ?? 0);
    const want = Math.hypot(dx, dz) > 0 ? Math.atan2(-dz, dx) : walkYaw(l);
    yaw = lerpAngle(l.yaw0, want, smoothstep(0, EXIT_3D.SETTLE, u));
    settle = smoothstep(0, EXIT_3D.SETTLE, u);
  } else {
    const s = walked(age - l.shakeEnd, l.walkV);
    const a = dist(p, P2, W1);
    const climbYaw = climbEndYaw(l);
    if (s < a) {
      const k = s / a;
      xp = lerp(p[P2] ?? 0, p[W1] ?? 0, k);
      z = lerp(p[P2 + 1] ?? 0, p[W1 + 1] ?? 0, k);
      yaw = lerpAngle(climbYaw, Math.atan2(-((p[W1 + 1] ?? 0) - (p[P2 + 1] ?? 0)), (p[W1] ?? 0) - (p[P2] ?? 0)), smoothstep(0, EXIT_3D.ACCEL_S, age - l.shakeEnd));
    } else {
      const r = s - a;
      xp = clamp((p[W1] ?? 0) + l.dirX * r, l.lo, l.hi);
      z = (p[W1 + 1] ?? 0) + l.dirZ * r;
      yaw = a > 0 ? walkYaw(l) : lerpAngle(climbYaw, walkYaw(l), smoothstep(0, EXIT_3D.ACCEL_S, age - l.shakeEnd));
    }
  }
  out[0] = xp + meander(z);
  out[1] = z;
  out[2] = yaw;
  return settle;
}

/** Share of the climb done at share `t` of its time: up to pace over `a`, steady, down over the last `a` (peak pace 1 / (1 − a) × the mean). */
function eased(t: number, a: number): number {
  const v = 1 / (1 - a);
  if (t < a) return (v * t * t) / (2 * a);
  if (t > 1 - a) return 1 - (v * (1 - t) * (1 - t)) / (2 * a);
  return v * (t - a / 2);
}

/** Ground walked `tau` seconds into the walk: easing up to pace `v` over `ACCEL_S`, then steady (it keeps on through the fade). */
function walked(tau: number, v: number): number {
  if (tau <= 0) return 0;
  const a = EXIT_3D.ACCEL_S;
  return tau < a ? (v * tau * tau) / (2 * a) : v * (tau - a / 2);
}

/** The leaver's facts for `diagnostics({ leavers: true })`. */
export function leaverFact(l: Leaver, g: ExitGround, reduced: boolean): LeaverFact {
  const phase = leaverPhase(l, l.age, reduced);
  const col = Math.floor(l.x - meander(l.z));
  return {
    id: l.id,
    species: l.kind,
    refuge: l.refuge,
    phase,
    phaseAge: phaseAge(l, l.age, phase),
    x: l.x,
    y: l.y,
    z: l.z,
    ground: l.ground,
    inWater: g.terrain.isWater(col),
    onBurnt: burnt(g, col),
    fallback: l.fallback,
    soak: l.soak,
    alpha: leaverAlpha(l, l.age),
  };
}

/** A column is burnt ground: its ground layer burnt and not water. */
export function burnt(g: ExitGround, col: number): boolean {
  return !g.terrain.isWater(col) && g.fire.cellState(col, LAYER.GROUND) === CELL_BURNT;
}

/** A column the walk may stand on: dry and not burning (burnt when `ash`). */
function walkable(g: ExitGround, col: number, ash: boolean): boolean {
  return !g.terrain.isWater(col) && !g.fire.isBurning(col) && (!ash || burnt(g, col));
}

/**
 * The xp range the walk keeps to (criteria 13, 14): the run of burnt, dry, unburning columns nearest `want` within
 * `REACH_M`, else (the fallback) the run of dry unburning ones; never nearer a water column than `BANK_M`.
 */
function region(l: Leaver, g: ExitGround, want: number, away: number): void {
  const reach = Math.ceil(EXIT_3D.REACH_M * g.S);
  const c0 = Math.floor(want);
  let start = Number.NaN;
  for (let i = 0; i <= reach && Number.isNaN(start); i++) {
    for (const c of [c0 - away * i, c0 + away * i]) {
      if (Number.isNaN(start) && walkable(g, c, true)) start = c;
    }
  }
  const ash = !Number.isNaN(start);
  l.fallback = !ash;
  if (!ash) start = walkable(g, c0, false) ? c0 : c0 + away;
  let lo = start;
  let hi = start;
  const span = reach + Math.ceil(EXIT_3D.WALK_M * g.S) + 1;
  while (lo > start - span && walkable(g, lo - 1, ash)) lo--;
  while (hi < start + span && walkable(g, hi + 1, ash)) hi++;
  const pad = EXIT_3D.BANK_M * g.S;
  const edge = EXIT_3D.EDGE_M * g.S;
  l.lo = lo + (g.terrain.isWater(lo - 1) ? pad : edge);
  l.hi = hi + 1 - (g.terrain.isWater(hi + 1) ? pad : edge);
  if (l.lo > l.hi) l.lo = l.hi = (l.lo + l.hi) / 2;
}

/** The walk's heading (pm-spec §4): `HEADING` from −z toward `away`, fanned by lane and jittered by id, capped. */
function heading(l: Leaver, away: number): void {
  const E = EXIT_3D;
  const fan = E.SPREAD * ((l.lane % E.DELAY_LANES) / Math.max(1, E.DELAY_LANES - 1) - 0.5);
  const jitter = E.JITTER * (2 * h01(l.id, 41) - 1);
  const deg = clamp(E.HEADING + fan + jitter, -E.MAX_HEADING, E.MAX_HEADING);
  l.dirX = away * Math.sin(deg * DEG);
  l.dirZ = -Math.cos(deg * DEG);
}

function walkYaw(l: Leaver): number {
  return Math.atan2(-l.dirZ, l.dirX);
}

function climbEndYaw(l: Leaver): number {
  const p = l.p;
  const dx = (p[P2] ?? 0) - (p[P0] ?? 0);
  const dz = (p[P2 + 1] ?? 0) - (p[P0 + 1] ?? 0);
  return Math.hypot(dx, dz) > 0 ? lerpAngle(l.yaw0, Math.atan2(-dz, dx), 1) : walkYaw(l);
}

function setP(l: Leaver, at: number, x: number, z: number): void {
  l.p[at] = x;
  l.p[at + 1] = z;
}

function dist(p: Float64Array, a: number, b: number): number {
  return Math.hypot((p[b] ?? 0) - (p[a] ?? 0), (p[b + 1] ?? 0) - (p[a + 1] ?? 0));
}

const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;
const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/** From angle `a` toward `b` the short way round. */
function lerpAngle(a: number, b: number, k: number): number {
  const d = ((((b - a + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI;
  return a + d * k;
}
