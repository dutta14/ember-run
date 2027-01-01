import { runBatch } from '../runner';
import { EmberEnv } from './env';
import { AUTOPILOT_PARAMS, PERSONAS } from './personas';
import * as policies from './policies';

const BUILD = { build: 'abc1234' };
const SEEDS = [1, 2, 3];
/** Long enough for the first refuges, where the personas part ways. */
const STEPS = 3600;

const rows = (name: 'autopilot' | keyof typeof PERSONAS) =>
  JSON.stringify(runBatch(new EmberEnv(STEPS), policies[name](), SEEDS, BUILD).map((r) => ({ ...r, policy: '' })));

describe('personas (M13 decisions 16 and 32)', () => {
  it('each change exactly the autopilot choices they name and keep the rest', () => {
    for (const p of Object.values(PERSONAS)) {
      const changed = (Object.keys(AUTOPILOT_PARAMS) as (keyof typeof AUTOPILOT_PARAMS)[]).filter((k) => p[k] !== AUTOPILOT_PARAMS[k]);
      expect(changed.length).toBeGreaterThan(0);
      expect(changed.length).toBeLessThanOrEqual(2);
    }
  });

  it('each play differently from the autopilot and from one another on the same seeds', () => {
    const seen = [rows('autopilot'), ...(Object.keys(PERSONAS) as (keyof typeof PERSONAS)[]).map(rows)];
    expect(new Set(seen).size).toBe(seen.length);
  }, 60_000);

  it('keeps the hands-off baseline hands-off: it never presses anything', () => {
    const b = policies.baseline();
    b.reset(1);
    expect(b.act(undefined as never)).toEqual({});
  });
});
