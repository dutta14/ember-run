import { isError, measureRun } from './difficulty/sweep';

/** The sweep's own record for one run (`scripts/m13-sweep.mjs`): its end cause and `warnS` (0 if it didn't end in heat). */
function run(seed: number, policy: 'autopilot' | 'baseline'): { heat: boolean; warnS: number } {
  const r = measureRun(seed, policy, 'test');
  if (isError(r)) throw new Error(r.error);
  return { heat: r.cause === 'heat', warnS: r.endHeat?.warnS ?? 0 };
}

const median = (xs: readonly number[]): number => {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)] ?? 0;
};

describe('M13.5 heat warning lead (criterion 53, decision 36)', () => {
  // The owner's preview seeds 1–5 under the sweep's reference policy (the autopilot, whose median run the warnS target
  // judges). Before the radiant pre-heat every one died with a 0.25–0.43 s lead.
  it('shows the warning for at least 3.0 s before the autopilot\'s heat deaths on seeds 1–5 (median run)', () => {
    const runs = [1, 2, 3, 4, 5].map((s) => run(s, 'autopilot'));
    expect(runs.every((r) => r.heat)).toBe(true);
    expect(median(runs.map((r) => r.warnS))).toBeGreaterThanOrEqual(3.0);
  }, 120_000);

  // Seed 2 hands-off: the E2E's run (e2e/m135-heat-warning.spec.ts). A fox that never steers closes on the head fastest,
  // so its lead is the shortest kind (median 2.3 s over seeds 1–200); seed 2's is 3.9 s.
  it('ends seed 2 hands-off in a heat death after at least 3.0 s of warning', () => {
    const r = run(2, 'baseline');
    expect(r.heat).toBe(true);
    expect(r.warnS).toBeGreaterThanOrEqual(3.0);
  }, 60_000);
});
