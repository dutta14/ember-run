import { SCORE, type ObjectiveDef, type ObjectiveId } from '../config/rules/world';

export interface ScoreState {
  distance: number;
  bankPoints: number;
  closeCallPoints: number;
  saved: number;
  ranOff: number;
  refugesProtected: number;
}

export function createScore(): ScoreState {
  return { distance: 0, bankPoints: 0, closeCallPoints: 0, saved: 0, ranOff: 0, refugesProtected: 0 };
}

/** Points per banked rabbit; deeper refuges are worth more (PM OQ3: uses refuge x0). */
export function rabbitPoints(refugeX0: number): number {
  return Math.floor(SCORE.RABBIT_BASE * (1 + Math.max(0, refugeX0) * SCORE.RABBIT_PER_M));
}

/** `weight` is rabbit-equivalents (A4: rabbit 1, deer 2, owlet 2.5; see `species.scoreWeight`). */
export function bankPoints(weight: number, refugeX0: number, isProtected: boolean): number {
  return Math.floor(weight * rabbitPoints(refugeX0)) + (isProtected ? SCORE.PROTECTED_BONUS : 0);
}

/** Distance in whole metres from the start; never decreases. */
export function distanceFrom(maxX: number, startX: number): number {
  return Math.max(0, Math.floor(maxX - startX));
}

export function totalScore(s: ScoreState): number {
  return s.distance + s.bankPoints + s.closeCallPoints;
}

function objectiveMet(def: ObjectiveDef, s: ScoreState): boolean {
  switch (def.kind) {
    case 'savedInRun':
      return s.saved >= def.target;
    case 'protectedRefuges':
      return s.refugesProtected >= def.target;
    case 'distance':
      return s.distance >= def.target;
  }
}

/** Objectives that are met now but weren't completed before. */
export function newlyCompleted(defs: readonly ObjectiveDef[], s: ScoreState, done: ReadonlySet<ObjectiveId>): ObjectiveId[] {
  const out: ObjectiveId[] = [];
  for (const d of defs) if (!done.has(d.id) && objectiveMet(d, s)) out.push(d.id);
  return out;
}
