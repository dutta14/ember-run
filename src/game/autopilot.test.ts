import { describe, expect, it } from 'vitest';
import { NO_INPUT } from '../sim/types';
import { World } from '../sim/world';
import { Autopilot, type AutopilotPlan } from './autopilot';

function drive(plan: AutopilotPlan, untilS = 120, seed = 1): { w: World; sheltered: number; leftAt: number; enteredX: number } {
  const w = new World({ seed });
  const ap = new Autopilot(plan);
  let sheltered = 0;
  let leftAt = -1;
  let enteredX = Number.NaN;
  const r = (): string => w.refuges.get(plan.refuge)?.state ?? 'none';
  while (w.time < untilS && !w.over && r() !== 'banked' && r() !== 'failed') {
    w.step(ap.next(w));
    for (const e of w.drainEvents()) if (e.type === 'sheltered' && e.refugeId === plan.refuge) sheltered = e.n;
    if (ap.phase === 'sheltering' && Number.isNaN(enteredX)) enteredX = w.fox.x;
    if (ap.phase === 'leaving' && leftAt < 0) leftAt = w.time;
  }
  return { w, sheltered, leftAt, enteredX };
}

describe('Autopilot (debug scripted play)', () => {
  it('backburns, shelters rabbits, runs on, and the refuge banks off screen', () => {
    const { w, sheltered, leftAt } = drive({ refuge: 1, backburnOffset: 12, mode: 'runOn', holdS: 2.5 });
    expect(sheltered).toBeGreaterThanOrEqual(2);
    expect(leftAt).toBeGreaterThan(0);
    expect(w.refuges.get(1)?.state).toBe('banked');
    expect(w.over).toBeNull();
    expect(w.fox.x).toBeGreaterThan((w.refuges.get(1)?.def.x1 ?? 0) + 25);
  });

  // Seed 3 (seed 1 until M13.5's tuning, decision 42: its refuge 1 now banks undefended; decision 31's seed 3 fails).
  it('without a backburn the same refuge fails', () => {
    const plan: AutopilotPlan = { refuge: 1, backburnOffset: 12, mode: 'runOn', holdS: 2.5 };
    expect(drive(plan, 120, 3).w.refuges.get(1)?.state).toBe('banked');
    const { w } = drive({ ...plan, backburnOffset: null }, 120, 3);
    expect(w.refuges.get(1)?.state).toBe('failed');
  });

  it('is deterministic for a fixed seed', () => {
    const a = drive({ refuge: 0, backburnOffset: 12, mode: 'stay', holdS: 1 });
    const b = drive({ refuge: 0, backburnOffset: 12, mode: 'stay', holdS: 1 });
    expect(a.w.fox.x).toBe(b.w.fox.x);
    expect(a.w.refuges.get(0)?.state).toBe('banked');
  });

  it('shelters a rock’s line in its crack mouth, not at the outcrop’s near end (M9.98 decision 12)', () => {
    const probe = new World({ seed: 1 });
    while (![...probe.refuges].some((r) => r.def.kind === 'rock')) probe.step(NO_INPUT);
    const rock = [...probe.refuges].find((r) => r.def.kind === 'rock');
    if (rock?.def.kind !== 'rock') throw new Error('no rock on seed 1');
    const { w, sheltered, enteredX } = drive({ refuge: rock.def.id, backburnOffset: 12, mode: 'stay', holdS: 2.5 }, 240);
    expect(enteredX).toBeGreaterThanOrEqual(rock.def.shelter.x0);
    expect(enteredX).toBeLessThan(rock.def.shelter.x1);
    expect(sheltered).toBeGreaterThanOrEqual(1);
    expect(w.fox.x).toBeGreaterThanOrEqual(rock.def.shelter.x0);
    expect(w.fox.x).toBeLessThan(rock.def.shelter.x1);
  });
});
