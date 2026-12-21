import { describe, expect, it } from 'vitest';
import { World } from '../sim/world';
import { Autopilot, type AutopilotPlan } from './autopilot';

function drive(plan: AutopilotPlan): { w: World; sheltered: number; leftAt: number } {
  const w = new World({ seed: 1 });
  const ap = new Autopilot(plan);
  let sheltered = 0;
  let leftAt = -1;
  const r = (): string => w.refuges.get(plan.refuge)?.state ?? 'none';
  while (w.time < 120 && !w.over && r() !== 'banked' && r() !== 'failed') {
    w.step(ap.next(w));
    for (const e of w.drainEvents()) if (e.type === 'sheltered' && e.refugeId === plan.refuge) sheltered = e.n;
    if (ap.phase === 'leaving' && leftAt < 0) leftAt = w.time;
  }
  return { w, sheltered, leftAt };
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

  it('without a backburn the same refuge fails', () => {
    const { w } = drive({ refuge: 1, backburnOffset: null, mode: 'runOn', holdS: 2.5 });
    expect(w.refuges.get(1)?.state).toBe('failed');
  });

  it('is deterministic for a fixed seed', () => {
    const a = drive({ refuge: 0, backburnOffset: 12, mode: 'stay', holdS: 1 });
    const b = drive({ refuge: 0, backburnOffset: 12, mode: 'stay', holdS: 1 });
    expect(a.w.fox.x).toBe(b.w.fox.x);
    expect(a.w.refuges.get(0)?.state).toBe('banked');
  });
});
