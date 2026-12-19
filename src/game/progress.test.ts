import { describe, expect, it } from 'vitest';
import type { RunStats } from '../sim/types';
import { completeObjective, completedObjectives, loadProgress, markHintSeen, PROGRESS_KEY, recordRunOver } from './progress';
import { SafeStorage } from './storage';

const stats = (patch: Partial<RunStats> = {}): RunStats => ({
  score: 100,
  distance: 200,
  saved: 0,
  ranOff: 0,
  refugesProtected: 0,
  stillSheltering: 0,
  objectivesCompleted: [],
  ...patch,
});

describe('progress', () => {
  it('loads defaults when nothing is stored', () => {
    const p = loadProgress(new SafeStorage(null));
    expect(p.bestScore).toBe(0);
    expect(completedObjectives(p)).toEqual([]);
  });

  it('loads defaults when the stored value is corrupt JSON', () => {
    const s = new SafeStorage(null);
    s.set(PROGRESS_KEY, '{"bestScore": 12');
    expect(loadProgress(s).bestScore).toBe(0);
  });

  it('keeps valid fields and drops invalid ones individually', () => {
    const s = new SafeStorage(null);
    s.set(PROGRESS_KEY, JSON.stringify({ bestScore: 'lots', bestDistance: 321.7, objectives: { reach800: true, bogus: true, save3InRun: 'yes' } }));
    const p = loadProgress(s);
    expect(p.bestScore).toBe(0);
    expect(p.bestDistance).toBe(321);
    expect(completedObjectives(p)).toEqual(['reach800']);
  });

  it('does not flag a new best on the very first run', () => {
    const s = new SafeStorage(null);
    const p = loadProgress(s);
    expect(recordRunOver(s, p, stats({ score: 500 })).newBest).toBe(false);
    expect(p.bestScore).toBe(500);
  });

  it('flags a new best only when an earlier best is beaten', () => {
    const s = new SafeStorage(null);
    const p = loadProgress(s);
    recordRunOver(s, p, stats({ score: 500 }));
    expect(recordRunOver(s, p, stats({ score: 400 })).newBest).toBe(false);
    expect(recordRunOver(s, p, stats({ score: 501 })).newBest).toBe(true);
    expect(loadProgress(s).bestScore).toBe(501);
  });

  it('persists a completed objective immediately so it survives quitting mid-run', () => {
    const s = new SafeStorage(null);
    completeObjective(s, loadProgress(s), 'backburnRefuge');
    expect(completedObjectives(loadProgress(s))).toEqual(['backburnRefuge']);
  });

  it('remembers seen hints across reloads', () => {
    const storage = new SafeStorage(null);
    markHintSeen(storage, loadProgress(storage), 'jump');
    expect(loadProgress(storage).hintsSeen).toContain('jump');
  });
});
