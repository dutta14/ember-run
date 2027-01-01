import { SIM } from '../../../config/rules/engine';
import { DIFFICULTY } from './definitions';

/** How a run ended: the fox's heat reached 1, the step cap, or anything else (PM symbols). */
export type EndCause = 'heat' | 'cap' | 'other';

export const STAGE_COUNT = DIFFICULTY.STAGE_STARTS.length;

/** Whole steps at `s` seconds; stages and survival compare steps, never float time. */
export const stepsAt = (s: number): number => Math.round(s / SIM.DT);

/** The stage holding step `n`: a step at exactly 60, 300 or 600 s belongs to the later stage (PM criterion 12). */
export function stageOfStep(n: number): number {
  let s = 0;
  for (let i = 1; i < STAGE_COUNT; i++) if (n >= stepsAt(DIFFICULTY.STAGE_STARTS[i] ?? Infinity)) s = i;
  return s;
}

/**
 * Alive at `b` s (PM criterion 13): the run's last step came after `b`, or it reached the cap at or after `b` (the cap
 * boundary counts as alive). A run ending at exactly `b` isn't.
 */
export function aliveAt(endSteps: number, cause: EndCause, b: number): boolean {
  const at = stepsAt(b);
  return endSteps > at || (cause === 'cap' && endSteps >= at);
}

/** Every run enters the first stage; a later one only if the run was alive at its start. */
export const entered = (endSteps: number, cause: EndCause, stage: number): boolean =>
  aliveAt(endSteps, cause, DIFFICULTY.STAGE_STARTS[stage] ?? Infinity);

/** The last stage the run entered, where its quiet tail and end-of-run heat belong: a death on a boundary step stays in the earlier stage (decision 35). */
export function endStageOf(endSteps: number, cause: EndCause): number {
  let s = 0;
  for (let i = 1; i < STAGE_COUNT; i++) if (entered(endSteps, cause, i)) s = i;
  return s;
}
