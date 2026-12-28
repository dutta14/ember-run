import { describe, expectTypeOf, it } from 'vitest';
import type { ObjectiveId } from '../config/rules/world';
import type { BaseEvent } from '../kernel/events';
import type { Species, WindShiftKind } from './model';
import type { CoreEvent, EmberOutReason, FireEvent, GameEvent, RefugeKind } from './types';

/** `GameEvent` exactly as it was at `610cbe6`, before the M9.5 split (PM criterion 32). */
type GameEventAt610cbe6 =
  | { type: 'followerJoined'; id: number; species: Species }
  | { type: 'lineFull'; id: number; species: Species; cap: 'line' | 'species' }
  | { type: 'followerScattered'; id: number; species: Species }
  | { type: 'idleFled'; id: number }
  | { type: 'sheltered'; refugeId: number; n: number; kind: RefugeKind }
  | { type: 'refugeBanked'; refugeId: number; n: number; protected: boolean; points: number; kind: RefugeKind }
  | { type: 'refugeFailed'; refugeId: number; n: number; kind: RefugeKind }
  | { type: 'rabbitsEscaping'; refugeId: number; kind: RefugeKind; n: number; protected: boolean }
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
  | { type: 'runOver'; reason: 'heat' }
  | { type: 'windWarning'; kind: WindShiftKind }
  | { type: 'windShift'; kind: WindShiftKind }
  | { type: 'windSettled' }
  | { type: 'followerCarried'; id: number; species: Species }
  | { type: 'owletCalling'; id: number; x: number; behind: number; species: Species }
  | { type: 'owletRescuedByParent'; id: number; x: number; species: Species }
  | { type: 'refugeFull'; refugeId: number; kind: RefugeKind; n: number; left: number }
  | { type: 'refugeCloseCall'; refugeId: number; kind: RefugeKind; points: number }
  | { type: 'meadowQualified'; refugeId: number; x0: number; x1: number }
  | { type: 'refugeEntered'; refugeId: number; kind: RefugeKind };

describe('GameEvent split (M9.5 WP-3, decision 11)', () => {
  it('is CoreEvent | FireEvent and structurally the same union as before the split', () => {
    expectTypeOf<GameEvent>().toEqualTypeOf<GameEventAt610cbe6>();
    expectTypeOf<GameEvent>().toEqualTypeOf<CoreEvent | FireEvent>();
    expectTypeOf<GameEvent>().toExtend<BaseEvent>();
  });

  it('puts every event type in exactly one of CoreEvent and FireEvent', () => {
    expectTypeOf<Extract<CoreEvent['type'], FireEvent['type']>>().toBeNever();
    expectTypeOf<CoreEvent['type']>().toEqualTypeOf<
      'emberPicked' | 'emberDropped' | 'followerJoined' | 'refugeBanked' | 'refugeFailed' | 'closeCall' | 'runOver' | 'lowStamina'
    >();
  });
});
