import type { ObjectiveId } from '../config/rules/world';
import type { FollowerSummary, Species, WindShiftKind, WindTrend } from './model';

export interface Input {
  right: boolean;
  left: boolean;
  jumpHeld: boolean;
  /** Edge-triggered: true for exactly one sim step per physical press. */
  jumpPressed: boolean;
  dashPressed: boolean;
  emberPressed: boolean;
}

export const NO_INPUT: Readonly<Input> = Object.freeze({
  right: false,
  left: false,
  jumpHeld: false,
  jumpPressed: false,
  dashPressed: false,
  emberPressed: false,
});

export type RefugeStatus = 'idle' | 'sheltering' | 'banked' | 'failed';

/** M4 A5–A9: every refuge kind. Rules per kind live in `sim/refugeKinds.ts` (one table row each). */
export type RefugeKind = 'stream' | 'rock' | 'meadow';

export type EmberOutReason = 'expired' | 'water';

/**
 * The events any run-gather-carry-deliver game emits (M9.5 K4, decision 11), as Ember Run's existing event types:
 * picked, dropped, joined, delivered (`refugeBanked`), failed (`refugeFailed`), close call, run over and the mover's
 * `lowStamina`. Type-level only: every event keeps its shape and `type` string.
 */
export type CoreEvent =
  | { type: 'followerJoined'; id: number; species: Species }
  | { type: 'refugeBanked'; refugeId: number; n: number; protected: boolean; points: number; kind: RefugeKind }
  | { type: 'refugeFailed'; refugeId: number; n: number; kind: RefugeKind }
  | { type: 'emberPicked'; source: 'fire' | 'drift' }
  | { type: 'emberDropped'; x: number }
  | { type: 'closeCall'; points: number }
  | { type: 'lowStamina' }
  | { type: 'runOver'; reason: 'heat' };

/** Ember Run's own events: fire, wind, species, refuge-kind and objective moments. */
export type FireEvent =
  /** `cap`: the whole line is full, or this species is at its own max (deer 2, owlets 2 carried). */
  | { type: 'lineFull'; id: number; species: Species; cap: 'line' | 'species' }
  | { type: 'followerScattered'; id: number; species: Species }
  | { type: 'idleFled'; id: number }
  | { type: 'sheltered'; refugeId: number; n: number; kind: RefugeKind }
  /** D6: rabbits of a banked refuge start their escape downstream ("Rabbits saved" moment). */
  | { type: 'rabbitsEscaping'; refugeId: number; kind: RefugeKind; n: number; protected: boolean }
  | { type: 'emberFading' }
  | { type: 'emberOut'; reason: EmberOutReason }
  | { type: 'noEmber' }
  | { type: 'nothingToBurn' }
  | { type: 'soaked' }
  | { type: 'heatWarning' }
  | { type: 'spotFire'; fromX: number; toX: number }
  | { type: 'objectiveComplete'; id: ObjectiveId }
  // M4 T3: wind shifts (A10)
  | { type: 'windWarning'; kind: WindShiftKind }
  | { type: 'windShift'; kind: WindShiftKind }
  | { type: 'windSettled' }
  // M4 T1: followers (A2, A3)
  /** An animal climbed onto the fox's back (owlets). */
  | { type: 'followerCarried'; id: number; species: Species }
  /** The scheduler placed a calling owlet at the foot of a tree. */
  | { type: 'owletCalling'; id: number; x: number; behind: number; species: Species }
  /** The fire reached an uncollected owlet first: its parent carried it off (neutral). */
  | { type: 'owletRescuedByParent'; id: number; x: number; species: Species }
  // M4 T2: refuge kinds (A5–A8)
  /** A refuge with a capacity took the front `n` of the line; `left` keep following. */
  | { type: 'refugeFull'; refugeId: number; kind: RefugeKind; n: number; left: number }
  /** A banked refuge whose exposure peaked above its kind's close-call line. */
  | { type: 'refugeCloseCall'; refugeId: number; kind: RefugeKind; points: number }
  /** A burnt meadow qualified as a refuge (A6). */
  | { type: 'meadowQualified'; refugeId: number; x0: number; x1: number }
  /** The fox set foot on a refuge so its kind's commit rule holds (landing cues: stone scrape). */
  | { type: 'refugeEntered'; refugeId: number; kind: RefugeKind };

export type GameEvent = CoreEvent | FireEvent;

export interface RefugeSnapshot {
  id: number;
  x0: number;
  x1: number;
  kind: RefugeKind;
  state: RefugeStatus;
  count: number;
  /** 0..1 render/UI hint of how close the refuge is to failing. */
  danger: number;
  failAccum: number;
  protected: boolean;
}

export interface RunStats {
  score: number;
  distance: number;
  saved: number;
  /** Scattered followers + rabbits from failed refuges. */
  ranOff: number;
  refugesProtected: number;
  stillSheltering: number;
  objectivesCompleted: ObjectiveId[];
}

export interface Snapshot {
  seed: number;
  time: number;
  distance: number;
  score: number;
  heat: number;
  stamina: number;
  smoky: boolean;
  following: number;
  saved: number;
  carryingEmber: boolean;
  emberLife: number;
  soaked: boolean;
  soakT: number;
  wind: number;
  /** fox.x − frontX; negative when fire is ahead. */
  fireGap: number;
  /** The next refuge whose x0 is ahead of the fox (metres and kind), or null. */
  nearestRefugeAhead: { readonly dist: number; readonly kind: RefugeKind } | null;
  refuges: RefugeSnapshot[];
  objectives: Record<ObjectiveId, boolean>;
  foxX: number;
  frontX: number;
  over: RunStats | null;
  /** M4 T1: species in the line, carried count, nearest idle animal per species. */
  readonly animals: Readonly<FollowerSummary>;
  /** M4 A11: visibility smoke at the fox, 0..1 (smoothed). */
  readonly smoke: number;
  /** M4 A10: the coming or current wind shift, or null when the wind is at its base. */
  readonly windTrend: WindTrend | null;
}
