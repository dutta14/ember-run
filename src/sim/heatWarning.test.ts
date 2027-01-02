import { describe, expect, it } from 'vitest';
import { FOX } from '../config/rules/fox';
import { SIM } from '../config/rules/engine';
import { NO_INPUT } from './types';
import { World } from './world';

/**
 * Seconds the fox's heat sat at or above FOX.HEAT_WARN, unbroken, up to the end of a hands-off run (0 if it ended below).
 * The same measure as the sweep's `warnS` (scripts/m13-sweep.mjs).
 */
function lastWarnStretch(seed: number): { warnS: number; heat: number; time: number } {
  const w = new World({ seed });
  let since = -1;
  while (!w.over && w.time < 900) {
    w.step(NO_INPUT);
    w.drainEvents();
    if (w.fox.heat >= FOX.HEAT_WARN) {
      if (since < 0) since = w.steps;
    } else since = -1;
  }
  return { warnS: since < 0 ? 0 : (w.steps - since) * SIM.DT, heat: w.fox.heat, time: w.time };
}

describe('M13.5 heat warning lead (criterion 53)', () => {
  // Seed 1, hands-off: the first seed of the owner's preview sheet. The front overtakes the fox at 146.9 s at the M13.5
  // candidate (103–208 s on seeds 1–5, every one a heat death with a 0.22–0.33 s lead), so it's a typical death, not a
  // picked outlier.
  it('ends seed 1 hands-off in a heat death', () => {
    const r = lastWarnStretch(1);
    expect(r.heat).toBeGreaterThanOrEqual(1);
  });

  // Expected failure until the warning lead is fixed (engineer decision 34): value tuning alone leaves it at about
  // 0.3 s, because exposure falls off as 1/(1+d²) and only passes the warning level about 1 s before contact. When a
  // fix lands, this starts passing, `it.fails` turns red, and the fixer flips it to `it`.
  it.fails('shows the warning for at least 3.0 s before a heat death (seed 1, hands-off)', () => {
    expect(lastWarnStretch(1).warnS).toBeGreaterThanOrEqual(3.0);
  });
});
