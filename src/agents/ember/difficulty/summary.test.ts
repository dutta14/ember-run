import { DIFFICULTY } from './definitions';
import { mergeShards, partVerdict, summarize, type Shard } from './summary';
import { measureRun, type SweepRecord } from './sweep';

const BUILD = 'abc1234';
/** Short runs: every one reaches this cap inside the first stage. */
const CAP = 900;
const SEEDS = Array.from({ length: 21 }, (_, i) => i + 1);

const records = (policies: readonly string[], seeds: readonly number[] = SEEDS): SweepRecord[] =>
  seeds.flatMap((seed) => policies.map((p) => measureRun(seed, p, BUILD, CAP)));
const shard = (rs: readonly SweepRecord[], over: Partial<Shard> = {}): Shard => ({
  recordVersion: DIFFICULTY.RECORD_VERSION,
  build: BUILD,
  definitions: rs[0]?.definitions ?? '',
  records: rs,
  ...over,
});

describe('mergeShards (PM criterion 35)', () => {
  const rs = records(['autopilot', 'baseline'], [1, 2, 3]);

  it('refuses no shards, a mixed build, mixed definitions or record version, and a repeated seed and policy', () => {
    expect(() => mergeShards([])).toThrow(/no shards/);
    expect(() => mergeShards([shard(rs), shard([], { build: 'fff0000' })])).toThrow(/build/);
    expect(() => mergeShards([shard(rs), shard([], { definitions: '00000000' })])).toThrow(/definitions/);
    expect(() => mergeShards([shard(rs), shard([], { recordVersion: 2 })])).toThrow(/recordVersion/);
    expect(() => mergeShards([shard(rs), shard(rs.slice(0, 1))])).toThrow(/seed 1 under autopilot appears twice/);
  });

  it('gives seed then policy order whatever the sharding, so the summary is the same for any worker count', () => {
    const odd = rs.filter((r) => r.seed % 2 === 1).reverse();
    const even = rs.filter((r) => r.seed % 2 === 0);
    const merged = mergeShards([shard(even), shard(odd)]);
    expect(merged.map((r) => `${r.seed}:${r.policy}`)).toEqual(['1:autopilot', '1:baseline', '2:autopilot', '2:baseline', '3:autopilot', '3:baseline']);
    expect(JSON.stringify(summarize(merged))).toBe(JSON.stringify(summarize(mergeShards([shard(rs)]))));
  });
});

describe('summarize', () => {
  const rs = records(['autopilot', 'baseline']);
  const s = summarize(rs);

  it('names the build, definitions, seeds, cap and policies, with no clock', () => {
    expect(s).toMatchObject({ build: BUILD, seeds: { first: 1, last: 21, count: 21 }, policies: ['autopilot', 'baseline'], errors: [] });
    expect(JSON.stringify(s)).not.toMatch(/time|date|host|worker|duration/i);
  });

  it('counts every run entering the first stage and judges it once 20 have', () => {
    expect(s.byPolicy.autopilot?.stages[0]?.entrants).toBe(SEEDS.length);
    expect(s.byPolicy.autopilot?.stages[1]?.entrants).toBe(0);
    const heat = s.verdicts.stages[0]?.find((v) => v.id === 'heatMean');
    expect(heat?.verdict).toMatch(/within|above|below/);
    expect(s.verdicts.stages[1]?.find((v) => v.id === 'spread')?.verdict).toBe('noData');
  });

  it('judges survival at any n, and a baseline row against the baseline', () => {
    const v = summarize(records(['autopilot', 'baseline'], [1, 2]));
    expect(v.verdicts.stages[0]?.find((x) => x.id === 'alive60')?.verdict).not.toBe('tooFew');
    expect(v.verdicts.stages[0]?.find((x) => x.id === 'idle60')?.policy).toBe('baseline');
    expect(v.verdicts.stages[0]?.find((x) => x.id === 'heatMean')?.verdict).toBe('tooFew');
  });

  it('counts error records apart and keeps them out of the values', () => {
    const bad = measureRun(4, 'nope', BUILD, CAP);
    const e = summarize([...rs, bad]);
    expect(e.errors).toEqual([{ seed: 4, policy: 'nope', error: expect.stringMatching(/unknown policy "nope"/) }]);
    expect(e.byPolicy.nope?.runs).toBe(0);
  });

  it('gives the same summary for the same records', () => {
    expect(JSON.stringify(summarize(rs))).toBe(JSON.stringify(s));
  });

  it('reads refuge spacing from the seed’s longest refuge list, the same whatever each policy reached', () => {
    const minute = [1, 2].flatMap((seed) => ['autopilot', 'baseline'].map((p) => measureRun(seed, p, BUILD, DIFFICULTY.CAP_STEPS / 15)));
    const full = summarize(minute);
    const cut = summarize(minute.map((r) => (r.policy === 'baseline' && 'refuges' in r ? { ...r, refuges: r.refuges.slice(0, 1) } : r)));
    expect(full.spacing.stages[0]?.n).toBeGreaterThan(0);
    expect(cut.spacing).toEqual(full.spacing);
  });
});

describe('partVerdict (PM criterion 31)', () => {
  const range = { value: 'spread', min: 2.5, max: 5.5 } as const;
  const stat = (v: number | null, n = 30): { v: number | null; n: number } => ({ v, n });

  it('compares at display precision, so a value that prints as the bound is within', () => {
    expect(partVerdict(range, 'speed', stat(5.54), 30, false).verdict).toBe('within');
    expect(partVerdict(range, 'speed', stat(5.56), 30, false).verdict).toBe('above');
    expect(partVerdict(range, 'speed', stat(2.44), 30, false).verdict).toBe('below');
  });

  it('gives too few under 20 entrants or values, and no data with no value', () => {
    expect(partVerdict(range, 'speed', stat(4, 30), 19, false).verdict).toBe('tooFew');
    expect(partVerdict(range, 'speed', stat(4, 19), 30, false).verdict).toBe('tooFew');
    expect(partVerdict(range, 'speed', stat(null), 30, false).verdict).toBe('noData');
    expect(partVerdict({ value: 'alive', min: 99 }, 'pct', stat(100, 3), 3, true).verdict).toBe('within');
  });
});
