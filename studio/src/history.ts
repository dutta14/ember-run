/**
 * Undo and redo (design-spec §6.7): a step is one or more value changes; 100 steps, the oldest dropped silently; a new
 * step clears redo; keyboard nudges on one row within the nudge window merge into one step. Pure: the store keeps it.
 */

export interface ValueChange {
  key: string;
  before: number;
  after: number;
}

export type StepKind = 'edit' | 'reset' | 'discard' | 'conflict';

export interface Step {
  kind: StepKind;
  changes: readonly ValueChange[];
  /** Merges with the previous step when both carry the same tag within `NUDGE_MS` (keyboard nudges on one row). */
  merge?: string;
  /** The animal picked when the step was made (names the step: "Undo: Rabbit, …"). */
  animal?: string;
  at: number;
}

export interface History {
  past: readonly Step[];
  future: readonly Step[];
}

export const HISTORY_LIMIT = 100;
/** `--st-nudge-window` in tokens.css. */
const NUDGE_MS = 1000;

export const emptyHistory = (): History => ({ past: [], future: [] });

export function push(h: History, step: Step): History {
  const last = h.past[h.past.length - 1];
  if (step.merge && last?.merge === step.merge && step.at - last.at <= NUDGE_MS) {
    const merged = mergeChanges(last.changes, step.changes);
    const past = h.past.slice(0, -1);
    return { past: merged.length ? [...past, { ...last, changes: merged, at: step.at }] : past, future: [] };
  }
  const past = [...h.past, step];
  return { past: past.length > HISTORY_LIMIT ? past.slice(past.length - HISTORY_LIMIT) : past, future: [] };
}

/** First `before` of each key, last `after`; keys back where they started drop out. */
function mergeChanges(a: readonly ValueChange[], b: readonly ValueChange[]): ValueChange[] {
  const out = new Map<string, ValueChange>();
  for (const c of [...a, ...b]) {
    const prev = out.get(c.key);
    out.set(c.key, prev ? { key: c.key, before: prev.before, after: c.after } : { ...c });
  }
  return [...out.values()].filter((c) => c.before !== c.after);
}

export function undo(h: History): { history: History; step: Step } | null {
  const step = h.past[h.past.length - 1];
  if (!step) return null;
  return { history: { past: h.past.slice(0, -1), future: [...h.future, step] }, step };
}

export function redo(h: History): { history: History; step: Step } | null {
  const step = h.future[h.future.length - 1];
  if (!step) return null;
  return { history: { past: [...h.past, step], future: h.future.slice(0, -1) }, step };
}
