import { LAYER } from '../../../config/rules/engine';
import { EXIT_3D } from '../../../config/look/actors/exit';
import { FOLLOWERS_VIEW_3D } from '../../../config/look/actors/motion';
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
import { FOLLOWER_MOTION } from '../species/motion';
import { footPlant, type FootPlant } from '../species/types';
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
  /** Seconds it stands on the bank after its shake before it walks (its group gathers, `groupLeavers`), and the walk's own length. */
  holdS: number;
  walkS: number;
  /** Steady walk pace (m/s): the default walk's, or the rock's, which must clear the face and get away behind it. */
  walkV: number;
  /** The ground its walk must cover (m): `WALK_M` × S, or at the rock the face to W1, the arc round the end and `AWAY_M` × S. */
  need: number;
  /** Its feet, held where they touched down (criterion 12). */
  plant: FootPlant;
  /** The rock: the radius (m) and angle (rad) of the arc from the face onto the heading past W1; angle 0 walks straight on. */
  turn: number;
  arc: number;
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
  /** Its glance back (design §1.6): seconds into the walk it starts, NaN for none; a deer's halt for it (s of walk lost, 0 for none). */
  glanceIn: number;
  halt: number;
  /** Droplets flung so far in its shake; its feet down last frame (bit per foot), touchdowns counted, and its last two puffs' ages. */
  drops: number;
  feet: number;
  steps: number;
  readonly puffs: Float64Array;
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
      standSpot(l, g.S);
    },
  },
};

/** Meadow: the stand-up's step forward along the heading, kept in `[lo, hi]`. */
function standSpot(l: Leaver, S: number): void {
  const x = clamp((l.p[P0] ?? 0) + l.dirX * EXIT_3D.STAND_M * S, l.lo, l.hi);
  const z = (l.p[P0 + 1] ?? 0) + l.dirZ * EXIT_3D.STAND_M * S;
  setP(l, P1, x, z);
  setP(l, P2, x, z);
  setP(l, W1, x, z);
}

/** A new leaver from an animal drawn at (x, y, z) with `yaw` on the previous frame; its route is laid out by `plan`. */
export function createLeaver(id: number, kind: Species, refuge: RefugeKind, refugeId: number, t0: number, lane: number, mem: FollowerMem, x: number, y: number, z: number, yaw: number): Leaver {
  const p = new Float64Array(Slot.N);
  p[P0] = x - meander(z);
  p[P0 + 1] = z;
  return { id, kind, refuge, refugeId, t0, lane, mem, wet: false, shakeS: 0, still: false, shakeK: 1, delay: 0, climbS: 0, climbEnd: 0, shakeEnd: 0, walkEnd: 0, holdS: 0, walkS: 0, walkV: 0, need: 0, turn: 0, arc: 0, plant: footPlant(), fastAt: Number.NaN, p, y0: y, yaw0: yaw, dirX: 0, dirZ: -1, lo: -Infinity, hi: Infinity, fallback: false, glanceIn: Number.NaN, halt: 0, drops: 0, feet: 0, steps: 0, puffs: new Float64Array(EXIT_3D.puff.MAX).fill(-Infinity), x, v: 0, y, z, ground: y, soak: 0, age: 0 };
}

/** Lay out `l`'s route at its refuge and its phase times (`shakeS`: the bank shake or pause, 0 for none). */
export function planLeaver<K extends RefugeKind>(l: Leaver, def: RefugeDefOf<K>, g: ExitGround, shakeS: number): void {
  const row = EXITS[def.kind as K];
  row.plan(l, def, g);
  l.wet = row.wet;
  l.shakeS = row.wet ? shakeS : 0;
  l.holdS = 0;
  lay(l, g.S);
  pace(l, baseV(g.S), longest(l));
}

/** The climb's times and the walk's length off the route's points (again after a rock spot moves, `spreadFile`). */
function lay(l: Leaver, S: number): void {
  const E = EXIT_3D;
  l.climbS = clamp((dist(l.p, P0, P1) + dist(l.p, P1, P2)) / E.CLIMB_V, E.CLIMB_S, E.CLIMB_MAX_S);
  l.delay = Math.min(E.DELAY_S * (l.lane % E.DELAY_LANES), E.CLIMB_MAX_S - l.climbS);
  l.climbEnd = l.delay + l.climbS;
  l.shakeEnd = l.climbEnd + l.shakeS;
  const face = dist(l.p, P2, W1);
  l.turn = E.TURN_M * S;
  // The arc from the face's heading (±x) onto the walk's: 90° less the heading's angle off −z.
  l.arc = face > 0 ? Math.PI / 2 - Math.asin(Math.min(1, Math.abs(l.dirX))) : 0;
  l.need = l.refuge === 'rock' ? face + l.turn * l.arc + E.AWAY_M * S : E.WALK_M * S;
}

/** The default walk's steady pace (m/s): `WALK_M` × S over `WALK_S`, less half the ease up. */
const baseV = (S: number): number => (EXIT_3D.WALK_M * S) / (EXIT_3D.WALK_S - EXIT_3D.ACCEL_S / 2);

/** The longest walk-off, hold included (s): criterion 20's bound, or the rock's, whose face leg is exempt (decision 36). */
const longest = (l: Leaver): number => (l.refuge === 'rock' ? EXIT_3D.ROCK_WALK_MAX_S : EXIT_3D.WALK_MAX_S);

/**
 * Walk `l.need` at pace `v` after its hold, at least `WALK_S`; the walk-off ends by `max` after the shake. A glancing
 * deer off the rock halts for its look, its walk lengthened by the halt as far as `max` allows and its pace raised
 * (to at most `WALK_V_MAX`) so it still walks as far as it would have; else it looks back without stopping.
 */
function pace(l: Leaver, v: number, max: number): void {
  const a = EXIT_3D.ACCEL_S / 2;
  const walk = Math.max(l.need / v + a, EXIT_3D.WALK_S);
  const halt = haltS(l);
  const room = Math.min(walk + halt, max - l.holdS);
  const fast = halt > 0 ? Math.max(v, (v * (walk - a)) / Math.max(Number.EPSILON, room - halt - a)) : v;
  l.halt = halt > 0 && fast <= Math.max(v, EXIT_3D.WALK_V_MAX) ? halt : 0;
  l.walkV = l.halt > 0 ? fast : v;
  l.walkS = l.halt > 0 ? room : Math.min(walk, max - l.holdS);
  l.walkEnd = l.shakeEnd + l.holdS + l.walkS;
}

/** The walk a deer's halt would lose (s): eased to a stop and back over `EASE` each way, `LOOK` s stopped. */
function haltS(l: Leaver): number {
  const D = EXIT_3D.glance.deer;
  return l.kind === 'deer' && l.refuge !== 'rock' && !Number.isNaN(l.glanceIn) ? D.EASE + D.LOOK : 0;
}

/** Whether a halted deer is easing down, stopped or easing back up at `tau` s into its walk. */
export function halting(l: Leaver, tau: number): boolean {
  const D = EXIT_3D.glance.deer;
  return l.halt > 0 && tau >= l.glanceIn && tau <= l.glanceIn + 2 * D.EASE + D.LOOK;
}

/** Seconds of walking clock at `tau` s into the walk: a halted deer's clock stands still through its look. */
function walkClock(l: Leaver, tau: number): number {
  if (l.halt <= 0) return tau;
  const E = EXIT_3D.glance.deer.EASE;
  const L = EXIT_3D.glance.deer.LOOK;
  const u = tau - l.glanceIn;
  // Lost time under a pace falling linearly to 0 over E, held L, rising back over E.
  let lost: number;
  if (u <= 0) lost = 0;
  else if (u < E) lost = (u * u) / (2 * E);
  else if (u < E + L) lost = E / 2 + (u - E);
  else if (u < 2 * E + L) {
    const v = u - E - L;
    lost = E / 2 + L + v - (v * v) / (2 * E);
  } else lost = E + L;
  return tau - lost;
}

/** Seconds from `t0` the walk itself starts (after the shake and the hold). */
export const walkStart = (l: Leaver): number => l.shakeEnd + l.holdS;

/**
 * Decision 37 (finish pass): one refuge's leavers leave as a loose group. Every leaver of it not yet walking at sim time
 * `now` (and not fast-fading) waits on its spot until the last of them has finished its climb and shake, or `GROUP_S`
 * at most. Decision 56: they then set off front first (the rock: nearest the end, `FILE_S` apart; else furthest along
 * the walk, the group's `STAGGER_S` × (`DELAY_LANES` − 1) shared out), so no one walks into the one ahead; at the rock
 * at one shared pace, their spots along the face spread to `GAP` apart first. `keepApart` then checks the walks and
 * holds back whoever would still come within `GAP`. Render only: the sim escapes them all on one step; called on every
 * spawn, in spawn order (replays repeat).
 */
export function groupLeavers(all: Iterable<Leaver>, refugeId: number, now: number, S: number): void {
  const E = EXIT_3D;
  const group: Leaver[] = [];
  for (const l of all) if (l.refugeId === refugeId && Number.isNaN(l.fastAt) && now - l.t0 < walkStart(l)) group.push(l);
  if (group.length === 0) return;
  const rock = group[0]?.refuge === 'rock';
  if (rock) {
    group.sort((a, b) => dist(a.p, P2, W1) - dist(b.p, P2, W1) || a.id - b.id);
    spreadFile(group, S);
  } else {
    let dx = 0;
    let dz = 0;
    for (const l of group) {
      dx += l.dirX;
      dz += l.dirZ;
    }
    const along = (l: Leaver): number => (l.p[P2] ?? 0) * dx + (l.p[P2 + 1] ?? 0) * dz;
    group.sort((a, b) => along(b) - along(a) || a.id - b.id);
    fanOut(group, S);
  }
  let last = -Infinity;
  for (const l of group) last = Math.max(last, l.t0 + l.shakeEnd);
  const step = rock ? E.FILE_S : (E.STAGGER_S * (E.DELAY_LANES - 1)) / Math.max(1, group.length - 1);
  // The rock's two ends are two files, each started front first; a stream or meadow group is one.
  for (const end of rock ? [-1, 1] : [0]) {
    const file = rock ? group.filter((l) => fileOf(l) === end) : group;
    let prev = -Infinity;
    for (const l of file) {
      const ready = l.t0 + l.shakeEnd;
      prev = Math.max(ready, Math.min(ready + longest(l) - E.WALK_S, Math.max(Math.min(last, ready + E.GROUP_S), prev + step)));
      l.holdS = prev - ready;
    }
    // A start held to its walk's bound before the one in front's: that one goes no later (if it is out by then).
    for (let i = file.length - 2; i >= 0; i--) {
      const l = file[i] as Leaver;
      const next = file[i + 1] as Leaver;
      l.holdS = Math.max(0, Math.min(l.holdS, next.t0 + walkStart(next) - l.t0 - l.shakeEnd));
    }
  }
  const a = E.ACCEL_S / 2;
  let v = baseV(S);
  for (const l of group) v = Math.max(v, l.need / Math.max(Number.EPSILON, longest(l) - l.holdS - a));
  // Past the rock's fastest pace a leaver fades short of its turn (QA flags such a rock).
  v = Math.min(v, Math.max(baseV(S), E.WALK_V_MAX));
  for (const l of group) pace(l, rock ? v : baseV(S), longest(l));
  keepApart(group, S);
}

/** A drawn body's length (m) at actor scale `S`: its look's length at the followers' render scale. */
const bodyM = (k: Species, S: number): number => (FOLLOWER_MOTION[k].look?.length ?? 0) * S * FOLLOWERS_VIEW_3D.update.sr * FOLLOWER_MOTION[k].scale;

/** The root spacing two leavers keep through the walk-off (m): `GAP` × the larger body (criterion 19). */
const gapM = (a: Leaver, b: Leaver, S: number): number => EXIT_3D.GAP * Math.max(bodyM(a.kind, S), bodyM(b.kind, S));

/**
 * The rock's files, one per end, each nearest the end first: a file's spots on the face close up toward its end until
 * each stands `GAP` ahead of the one behind it (two animals sheltered at one x would stand on one spot), the back one
 * staying put; only if that puts the front one past the end does the file move back. Spots of leavers from an earlier
 * escape, whose climbs have been drawn, stay put.
 */
function spreadFile(file: readonly Leaver[], S: number): void {
  let t0 = -Infinity;
  for (const l of file) t0 = Math.max(t0, l.t0);
  for (const end of [-1, 1]) {
    const mine = file.filter((l) => fileOf(l) === end);
    const u = mine.map((l) => dist(l.p, P2, W1));
    for (let i = mine.length - 2; i >= 0; i--) if (mine[i]?.t0 === t0) u[i] = Math.min(u[i] ?? 0, (u[i + 1] ?? 0) - gapM(mine[i] as Leaver, mine[i + 1] as Leaver, S));
    for (let i = 0; i < mine.length; i++) if (mine[i]?.t0 === t0) u[i] = Math.max(u[i] ?? 0, 0, i > 0 ? (u[i - 1] ?? 0) + gapM(mine[i] as Leaver, mine[i - 1] as Leaver, S) : 0);
    mine.forEach((l, i) => {
      const d = u[i] ?? 0;
      if (d === dist(l.p, P2, W1)) return;
      l.p[P2] = (l.p[W1] ?? 0) - end * d;
      lay(l, S);
    });
  }
}

/** The rock: which end (−1: −x, 1: +x) a leaver files off toward (its W1 from its first spot; −x at W1 itself). */
const fileOf = (l: Leaver): number => (l.p[W1] ?? 0) > (l.p[P0] ?? 0) ? 1 : -1;

/** Sampled walk-off roots (drawn x, z; NaN off the walk) of a group for `keepApart`, reused. */
let track = new Float64Array(0);
const at = new Float64Array(3);

/** Fill `l`'s row `i` of `track` over `n` samples from sim time `from`. */
function trackOf(l: Leaver, i: number, n: number, from: number): void {
  const dt = 1 / EXIT_3D.GAP_HZ;
  for (let k = 0; k < n; k++) {
    const age = from + k * dt - l.t0;
    const o = 2 * (i * n + k);
    if (age < l.shakeEnd || age >= l.walkEnd) {
      track[o] = Number.NaN;
      continue;
    }
    routeAt(l, age, at);
    track[o] = at[0] ?? 0;
    track[o + 1] = at[1] ?? 0;
  }
}

/**
 * Criterion 19 (decision 56): walk the group's routes `GAP_HZ` times a second and hold back (a sample at a time, up to its
 * walk's bound) each leaver that would come within `GAP` of one ahead of it in the file. Spawn-time only.
 */
function keepApart(group: readonly Leaver[], S: number): void {
  const E = EXIT_3D;
  let from = Infinity;
  let to = -Infinity;
  for (const l of group) {
    from = Math.min(from, l.t0 + l.shakeEnd);
    to = Math.max(to, l.t0 + l.shakeEnd + longest(l));
  }
  const dt = 1 / E.GAP_HZ;
  const n = Math.ceil((to - from) / dt) + 1;
  if (track.length < 2 * n * group.length) track = new Float64Array(2 * n * group.length);
  group.forEach((l, i) => trackOf(l, i, n, from));
  for (let j = 1; j < group.length; j++) {
    const l = group[j] as Leaver;
    while (close(group, j, n, from, S) && l.holdS + dt <= longest(l) - E.WALK_S) {
      l.holdS += dt;
      pace(l, l.walkV, longest(l));
      trackOf(l, j, n, from);
    }
  }
}

/** Whether leaver `j`, once walking (holding it back can't part two standing spots), comes within `GAP` of any leaver before it in `group`. */
function close(group: readonly Leaver[], j: number, n: number, from: number, S: number): boolean {
  const l = group[j] as Leaver;
  const k0 = Math.max(0, Math.ceil((l.t0 + walkStart(l) - from) / (1 / EXIT_3D.GAP_HZ)));
  for (let i = 0; i < j; i++) {
    // Spots laid exactly `GAP` apart (`spreadFile`) pass: float slack only.
    const g = gapM(l, group[i] as Leaver, S) - 1e-9;
    for (let k = k0; k < n; k++) {
      const a = 2 * (i * n + k);
      const b = 2 * (j * n + k);
      if (Math.hypot((track[a] ?? 0) - (track[b] ?? 0), (track[a + 1] ?? 0) - (track[b + 1] ?? 0)) < g) return true;
    }
  }
  return false;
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
    const first = s <= a;
    const from = first ? P0 : P1;
    const to = first ? P1 : P2;
    const k = first ? (a > 0 ? s / a : 1) : b > 0 ? (s - a) / b : 1;
    xp = lerp(p[from] ?? 0, p[to] ?? 0, k);
    z = lerp(p[from + 1] ?? 0, p[to + 1] ?? 0, k);
    const dx = (p[P2] ?? 0) - (p[P0] ?? 0);
    const dz = (p[P2 + 1] ?? 0) - (p[P0 + 1] ?? 0);
    const want = Math.hypot(dx, dz) > 0 ? Math.atan2(-dz, dx) : goalYaw(l);
    // It faces its walk before it stands on the ground (a turn on planted feet slips them, criterion 12).
    yaw = lerpAngle(lerpAngle(l.yaw0, want, smoothstep(0, EXIT_3D.SETTLE, u)), goalYaw(l), smoothstep(EXIT_3D.CLIMB_TURN, 1, u));
    settle = smoothstep(0, EXIT_3D.SETTLE, u);
  } else {
    const s = walked(walkClock(l, age - walkStart(l)), l.walkV);
    const a = dist(p, P2, W1);
    if (s < a) {
      const k = s / a;
      xp = lerp(p[P2] ?? 0, p[W1] ?? 0, k);
      z = lerp(p[P2 + 1] ?? 0, p[W1 + 1] ?? 0, k);
      yaw = goalYaw(l);
    } else {
      // Round the end on an arc of radius `turn` (no turn on the spot, criterion 12), then straight on the heading.
      const r = s - a;
      const arc = l.turn * l.arc;
      const phi = Math.min(r, arc) / Math.max(Number.EPSILON, l.turn);
      const sx = p[W1] ?? 0;
      const sz = p[W1 + 1] ?? 0;
      const fx = Math.sign(sx - (p[P2] ?? 0));
      const cs = Math.cos(phi);
      const sn = Math.sin(phi);
      // Face heading (fx, 0) turned by phi toward −z: (fx cos, −sin); its arc from W1 (centre R toward −z).
      xp = sx + fx * l.turn * sn;
      z = sz - l.turn * (1 - cs);
      const rest = Math.max(0, r - arc);
      const hx = l.arc > 0 ? fx * cs : l.dirX;
      const hz = l.arc > 0 ? -sn : l.dirZ;
      if (rest > 0 || l.arc === 0) {
        xp = clamp(xp + l.dirX * rest, l.lo, l.hi);
        z += l.dirZ * rest;
      }
      yaw = rest > 0 || l.arc === 0 ? walkYaw(l) : Math.atan2(-hz, hx);
    }
  }
  out[0] = xp + meander(z);
  out[1] = z;
  out[2] = worldYaw(yaw, z);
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

/** The walk's heading (pm-spec §4): `HEADING` from −z toward `away`, fanned by `fan` (°) and jittered by id up to `jitter` (°), capped. */
function heading(l: Leaver, away: number, fan = EXIT_3D.SPREAD * ((l.lane % EXIT_3D.DELAY_LANES) / Math.max(1, EXIT_3D.DELAY_LANES - 1) - 0.5), jitter = EXIT_3D.JITTER): void {
  const E = EXIT_3D;
  const deg = clamp(E.HEADING + fan + jitter * (2 * h01(l.id, 41) - 1), -E.MAX_HEADING, E.MAX_HEADING);
  l.dirX = away * Math.sin(deg * DEG);
  l.dirZ = -Math.cos(deg * DEG);
}

/**
 * Decision 56: a stream or meadow group's headings fan out across it. Ranked from the trail side to the far side (across
 * the walk; front first within a file), each heads `SPREAD` / (n − 1) further away than the one before, its id's jitter
 * kept under half that step, so no two walks close in on each other. Only the newest escape's leavers turn: an earlier
 * one's climb has been drawn.
 */
function fanOut(group: readonly Leaver[], S: number): void {
  const E = EXIT_3D;
  let t0 = -Infinity;
  let dx = 0;
  let dz = 0;
  for (const l of group) {
    t0 = Math.max(t0, l.t0);
    dx += l.dirX;
    dz += l.dirZ;
  }
  const away = Math.sign(dx) || -1;
  const across = (l: Leaver): number => away * (dx * (l.p[P2 + 1] ?? 0) - dz * (l.p[P2] ?? 0));
  // `group` is front first: a stable sort keeps that order within a file.
  const ranked = [...group].sort((a, b) => across(a) - across(b));
  const n = ranked.length;
  const step = E.SPREAD / Math.max(1, n - 1);
  ranked.forEach((l, i) => {
    if (l.t0 !== t0) return;
    // One leaver keeps its lane's fan and the full jitter, as before decision 56.
    if (n > 1) heading(l, away, step * i - E.SPREAD / 2, Math.min(E.JITTER, E.FAN_JITTER * step));
    else heading(l, away);
    if (l.refuge === 'meadow') standSpot(l, S);
    lay(l, S);
  });
}
/** A heading in meander-adjusted x turned to the drawn world's (the meander bends the path; feet slip if the body doesn't follow it). */
function worldYaw(yaw: number, z: number): number {
  const slope = (meander(z + EXIT_3D.SLOPE_DZ) - meander(z - EXIT_3D.SLOPE_DZ)) / (2 * EXIT_3D.SLOPE_DZ);
  const hz = -Math.sin(yaw);
  return Math.atan2(-hz, Math.cos(yaw) + slope * hz);
}

function walkYaw(l: Leaver): number {
  return Math.atan2(-l.dirZ, l.dirX);
}

/** The yaw the walk-off starts on: along the face to its end at the rock, else the walk's heading. */
function goalYaw(l: Leaver): number {
  const p = l.p;
  const dx = (p[W1] ?? 0) - (p[P2] ?? 0);
  const dz = (p[W1 + 1] ?? 0) - (p[P2 + 1] ?? 0);
  return Math.hypot(dx, dz) > 0 ? Math.atan2(-dz, dx) : walkYaw(l);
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
