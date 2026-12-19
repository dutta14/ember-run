import { LEVEL_1_OBJECTIVES, type ObjectiveId } from '../config';
import type { RunStats } from '../sim/types';
import { parseRecord, type SafeStorage } from './storage';

export const PROGRESS_KEY = 'emberrun.progress';

export interface Progress {
  v: 1;
  bestScore: number;
  bestDistance: number;
  objectives: Partial<Record<ObjectiveId, true>>;
  hintsSeen: string[];
}

export function defaultProgress(): Progress {
  return { v: 1, bestScore: 0, bestDistance: 0, objectives: {}, hintsSeen: [] };
}

const isCount = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const OBJECTIVE_IDS = new Set<string>(LEVEL_1_OBJECTIVES.map((o) => o.id));

/** Load progress; invalid fields are dropped individually so one bad value never wipes the rest. */
export function loadProgress(storage: SafeStorage): Progress {
  const out = defaultProgress();
  const rec = parseRecord(storage.get(PROGRESS_KEY));
  if (!rec) return out;
  if (isCount(rec.bestScore)) out.bestScore = Math.floor(rec.bestScore);
  if (isCount(rec.bestDistance)) out.bestDistance = Math.floor(rec.bestDistance);
  const objs = rec.objectives;
  if (objs && typeof objs === 'object' && !Array.isArray(objs)) {
    for (const [id, done] of Object.entries(objs as Record<string, unknown>)) {
      if (done === true && OBJECTIVE_IDS.has(id)) out.objectives[id as ObjectiveId] = true;
    }
  }
  if (Array.isArray(rec.hintsSeen)) {
    out.hintsSeen = rec.hintsSeen.filter((h): h is string => typeof h === 'string');
  }
  return out;
}

export function saveProgress(storage: SafeStorage, p: Progress): void {
  storage.set(PROGRESS_KEY, JSON.stringify(p));
}

export function completedObjectives(p: Progress): ObjectiveId[] {
  return LEVEL_1_OBJECTIVES.filter((o) => p.objectives[o.id] === true).map((o) => o.id);
}

/** Mark an objective done and persist immediately (survives quit / tab close). */
export function completeObjective(storage: SafeStorage, p: Progress, id: ObjectiveId): void {
  if (p.objectives[id]) return;
  p.objectives[id] = true;
  saveProgress(storage, p);
}

export function markHintSeen(storage: SafeStorage, p: Progress, id: string): void {
  if (p.hintsSeen.includes(id)) return;
  p.hintsSeen.push(id);
  saveProgress(storage, p);
}

/** Apply a finished run. Best values only change here (never on quit). Returns whether the best score was beaten. */
export function recordRunOver(storage: SafeStorage, p: Progress, stats: RunStats): { newBest: boolean } {
  // A first-ever run has no best to beat, so it never shows the "new best" badge.
  const newBest = p.bestScore > 0 && stats.score > p.bestScore;
  if (stats.score > p.bestScore) p.bestScore = stats.score;
  if (stats.distance > p.bestDistance) p.bestDistance = stats.distance;
  for (const id of stats.objectivesCompleted) p.objectives[id] = true;
  saveProgress(storage, p);
  return { newBest };
}
