import { FOX } from '../../../config/rules/fox';
import { WORLD } from '../../../config/rules/world';
import { DIFFICULTY } from './definitions';
import { heatBin } from './heat';
import { stepsAt } from './stage';
import { mergeShards, partVerdict, summarize, type Shard } from './summary';
import { isError, measureRun, type RunRecord, type SweepRecord } from './sweep';

const BUILD = 'abc1234';
/** Short runs: every one reaches this cap inside the first stage. */
const CAP = 900;
const SEEDS = Array.from({ length: 21 }, (_, i) => i + 1);

const records = (policies: readonly string[], seeds: readonly number[] = SEEDS): SweepRecord[] =>
  seeds.flatMap((seed) => policies.map((p) => measureRun(seed, p, BUILD, CAP)));
const shard = (rs: readonly SweepRecord[], over: Partial<Shard> = {}, requested: readonly SweepRecord[] = rs): Shard => ({
  recordVersion: DIFFICULTY.RECORD_VERSION,
  build: BUILD,
  definitions: rs[0]?.definitions ?? '',
  requested: { seeds: [...new Set(requested.map((r) => r.seed))], policies: [...new Set(requested.map((r) => r.policy))] },
  records: rs,
  ...over,
});

describe('mergeShards (PM criterion 35)', () => {
  const rs = records(['autopilot', 'baseline'], [1, 2, 3]);

  it('refuses no shards, a mixed build, mixed definitions or record version, and a repeated seed and policy', () => {
    expect(() => mergeShards([])).toThrow(/no shards/);
    expect(() => mergeShards([shard(rs), shard([], { build: 'fff0000' })])).toThrow(/build/);
    expect(() => mergeShards([shard(rs), shard([], { definitions: '00000000' })])).toThrow(/definitions/);
    expect(() => mergeShards([shard(rs), shard([], { recordVersion: DIFFICULTY.RECORD_VERSION + 1 })])).toThrow(/recordVersion/);
    expect(() => mergeShards([shard(rs), shard(rs.slice(0, 1), {}, rs)])).toThrow(/seed 1 under autopilot appears twice/);
  });

  it('refuses a partial set when a worker died before writing its shard, naming the first missing run (decision 49)', () => {
    const odd = rs.filter((r) => r.seed % 2 === 1);
    expect(() => mergeShards([shard(odd, {}, rs)])).toThrow('shards hold 4 of 6 requested runs (first missing: seed 2 under autopilot); rerun the sweep into an empty folder');
    expect(() => mergeShards([shard(odd, {}, rs), shard(rs.filter((r) => r.seed === 2), {}, rs)])).not.toThrow();
  });

  it('refuses shards from different requests, or a run nobody asked for (decision 49)', () => {
    const odd = rs.filter((r) => r.seed % 2 === 1);
    const even = rs.filter((r) => r.seed % 2 === 0);
    expect(() => mergeShards([shard(odd, {}, rs), shard(even, {}, even)])).toThrow(/disagree on the seeds and policies requested/);
    expect(() => mergeShards([shard(rs, {}, odd)])).toThrow(/seed 2 under autopilot wasn't requested/);
  });

  it('gives seed then policy order whatever the sharding, so the summary is the same for any worker count', () => {
    const odd = rs.filter((r) => r.seed % 2 === 1).reverse();
    const even = rs.filter((r) => r.seed % 2 === 0);
    const merged = mergeShards([shard(even, {}, rs), shard(odd, {}, rs)]);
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

  it('pools end-of-run heat by the stage each heat death happened in, and judges warning time on the reference', () => {
    const heat = (r: SweepRecord, endStage: number, warnS: number, heats: readonly number[]): SweepRecord => ({
      ...r,
      cause: 'heat',
      endSteps: endStage === 0 ? CAP : stepsAt(100),
      endHeat: { sum: heats.reduce((a, b) => a + b, 0), steps: heats.length, warn: heats.filter((h) => h >= FOX.HEAT_WARN).length, hist: heats.map((h) => [heatBin(h), 1] as const), warnS },
    });
    const died = rs.map((r) => (r.policy === 'autopilot' ? heat(r, r.seed % 4 === 0 ? 1 : 0, r.seed % 4 === 0 ? 1 : 4, [0.5, 1]) : r));
    const e = summarize(died);
    const end = e.byPolicy.autopilot?.endHeat;
    expect(end?.all.deaths).toBe(SEEDS.length);
    expect(end?.stages.map((x) => x.deaths)).toEqual([16, 5, 0, 0]);
    expect(end?.stages[1]?.values.warnS?.v).toBe(1);
    expect(end?.all.values).toMatchObject({ heatMean: { v: 0.75, n: 2 * SEEDS.length }, heatWarn: { v: 50 }, warnS: { v: 4, n: SEEDS.length } });
    expect(end?.all.values.heatP90?.v).toBeCloseTo(1, 9);
    expect(e.verdicts.endHeat).toEqual([expect.objectContaining({ id: 'warnS', policy: 'autopilot', verdict: 'within' })]);
    expect(s.byPolicy.autopilot?.endHeat.all.deaths).toBe(0);
    expect(s.verdicts.endHeat[0]?.verdict).toBe('noData');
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

describe('summarize at the edges (QA, PM §5)', () => {
  const runs = records(['autopilot']).filter((r): r is RunRecord => !isError(r));
  /** A run that reached the cap, reading like its first stage in every stage. */
  const toCap = (r: RunRecord): RunRecord => ({
    ...r,
    endSteps: DIFFICULTY.CAP_STEPS,
    endS: DIFFICULTY.CAP_STEPS / 60,
    cause: 'cap',
    stages: r.stages.map(() => r.stages[0] as RunRecord['stages'][number]),
  });
  const verdictOf = (sum: ReturnType<typeof summarize>, s: number, id: string): string | undefined => sum.verdicts.stages[s]?.find((v) => v.id === id)?.verdict;

  it('gives a later stage with fewer than 20 entrants too few runs for its values, but still judges its survival', () => {
    const sum = summarize(runs.map((r, i) => (i < 5 ? toCap(r) : r)));
    expect(sum.byPolicy.autopilot?.stages.map((x) => x.entrants)).toEqual([21, 5, 5, 5]);
    expect(verdictOf(sum, 1, 'heatMean')).toBe('tooFew');
    expect(verdictOf(sum, 1, 'perMin')).toBe('tooFew');
    expect(sum.verdicts.stages[1]?.find((v) => v.id === 'alive300')?.parts[0]).toMatchObject({ v: (5 / 21) * 100, n: 21, verdict: 'below' });
    expect(verdictOf(sum, 3, 'aliveCap')).toBe('within');
  });

  it('judges an empty last stage: no data for every value, and survival at 0 % below its target', () => {
    const sum = summarize(runs);
    expect(sum.byPolicy.autopilot?.stages[3]?.entrants).toBe(0);
    const rows = sum.verdicts.stages[3] ?? [];
    expect(rows.filter((v) => v.id !== 'aliveCap').every((v) => v.verdict === 'noData')).toBe(true);
    expect(rows.find((v) => v.id === 'aliveCap')?.parts[0]).toMatchObject({ v: 0, n: 21, verdict: 'below' });
  });

  it('gives a run with no refuge in the first minute no first-refuge time, and counts it against allThree', () => {
    const firsts = (r: RunRecord): RunRecord => ({ ...r, firsts: { animal: 1, ember: 2, refuge: r.seed === 1 ? null : 3 } });
    const s0 = summarize(runs.map(firsts)).byPolicy.autopilot?.stages[0]?.values;
    expect(s0?.firstRefuge).toMatchObject({ v: 3, n: 20 });
    expect(s0?.allThree).toMatchObject({ v: (20 / 21) * 100, n: 21 });
  });

  it('measures the first refuge’s distance only over seeds that have one, and shows that n', () => {
    const sum = summarize(runs.map((r): RunRecord => ({ ...r, refuges: r.seed <= 3 ? [] : [[300, 310, 'stream']] })));
    expect(sum.spacing.firstRefugeAt).toMatchObject({ median: 300 - WORLD.FOX_START_X, n: 18 });
    expect(sum.verdicts.stages[0]?.find((v) => v.id === 'firstRefugeAt')?.verdict).toBe('tooFew');
  });

  it('gives a two-part row the verdict of its first part that misses', () => {
    const gap = (median: number, p10: number) => (r: RunRecord): RunRecord => ({
      ...r,
      stages: r.stages.map((st, i) => (i === 0 ? { ...st, fire: { ...st.fire, gapMedian: median, gapP10: p10 } } : st)),
    });
    const row = (median: number, p10: number) => summarize(runs.map(gap(median, p10))).verdicts.stages[0]?.find((v) => v.id === 'gap');
    expect(row(50, 20)?.verdict).toBe('within');
    expect(row(50, 5)).toMatchObject({ verdict: 'below', parts: [{ verdict: 'within' }, { verdict: 'below' }] });
    expect(row(100, 5)).toMatchObject({ verdict: 'above', parts: [{ verdict: 'above' }, { verdict: 'below' }] });
  });

  /**
   * QA bug, fixed in decision 51: a heat death on a boundary step (endSteps = stepsAt(300)) was filed under stage 2,
   * which it never entered, and its quiet tail was dropped from every stage (decision 35).
   */
  it('files a heat death on a boundary step, and its quiet tail, in the stage the run was in', () => {
    const endSteps = stepsAt(300);
    const boundary = (r: RunRecord): RunRecord => ({
      ...r,
      endSteps,
      endS: 300,
      cause: 'heat',
      quietTail: 7,
      endHeat: { sum: 1, steps: 1, warn: 1, hist: [[heatBin(1), 1]], warnS: 4 },
    });
    const a = summarize(runs.map((r, i) => (i === 0 ? boundary(r) : r))).byPolicy.autopilot;
    expect(a?.stages[1]?.entrants).toBe(1);
    expect(a?.stages[2]?.entrants).toBe(0);
    expect(a?.endHeat.stages.map((x) => x.deaths)).toEqual([0, 1, 0, 0]);
    expect(a?.stages[1]?.values.quietTail).toMatchObject({ v: 7, n: 1 });
  });
});

describe('partVerdict at the bounds (QA, PM criterion 39)', () => {
  it('treats a value exactly on either bound of a range, or on a one-sided bound, as within', () => {
    expect(partVerdict({ value: 'spread', min: 2.5, max: 5.5 }, 'speed', { v: 2.5, n: 20 }, 20, false).verdict).toBe('within');
    expect(partVerdict({ value: 'spread', min: 2.5, max: 5.5 }, 'speed', { v: 5.5, n: 20 }, 20, false).verdict).toBe('within');
    expect(partVerdict({ value: 'heatMean', max: 0.05 }, 'heat', { v: 0.0549, n: 20 }, 20, false).verdict).toBe('within');
    expect(partVerdict({ value: 'heatMean', max: 0.05 }, 'heat', { v: 0.0551, n: 20 }, 20, false).verdict).toBe('above');
    expect(partVerdict({ value: 'allThree', min: 90 }, 'pct', { v: 89.95, n: 20 }, 20, false).verdict).toBe('within');
  });

  it('judges a stage at exactly 20 entrants, and gives too few at 19', () => {
    const part = { value: 'spread', min: 2.5 } as const;
    expect(partVerdict(part, 'speed', { v: 3, n: 20 }, 20, false).verdict).toBe('within');
    expect(partVerdict(part, 'speed', { v: 3, n: 20 }, 19, false).verdict).toBe('tooFew');
  });
});
