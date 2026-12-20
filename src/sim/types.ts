import type { ObjectiveId } from '../config';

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

export type EmberOutReason = 'expired' | 'water';

export type GameEvent =
  | { type: 'followerJoined'; id: number }
  | { type: 'lineFull'; id: number }
  | { type: 'followerScattered'; id: number }
  | { type: 'idleFled'; id: number }
  | { type: 'sheltered'; refugeId: number; n: number }
  | { type: 'refugeBanked'; refugeId: number; n: number; protected: boolean; points: number }
  | { type: 'refugeFailed'; refugeId: number; n: number }
  /** D6: rabbits of a banked refuge start their escape downstream ("Rabbits saved" moment). */
  | { type: 'rabbitsEscaping'; refugeId: number; n: number; protected: boolean }
  | { type: 'emberPicked'; source: 'fire' | 'drift' }
  | { type: 'emberDropped'; x: number }
  | { type: 'emberFading' }
  | { type: 'emberOut'; reason: EmberOutReason }
  | { type: 'noEmber' }
  | { type: 'nothingToBurn' }
  | { type: 'soaked' }
  | { type: 'closeCall'; points: number }
  | { type: 'heatWarning' }
  | { type: 'lowStamina' }
  | { type: 'spotFire'; fromX: number; toX: number }
  | { type: 'objectiveComplete'; id: ObjectiveId }
  | { type: 'runOver'; reason: 'heat' };

export type GameEventType = GameEvent['type'];

export interface RefugeSnapshot {
  id: number;
  x0: number;
  x1: number;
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
  emberInReach: boolean;
  soaked: boolean;
  soakT: number;
  wind: number;
  /** fox.x − frontX; negative when fire is ahead. */
  fireGap: number;
  /** Metres to the next refuge whose x0 is ahead of the fox, or null. */
  nearestRefugeAhead: number | null;
  refuges: RefugeSnapshot[];
  objectives: Record<ObjectiveId, boolean>;
  foxX: number;
  frontX: number;
  over: RunStats | null;
}
