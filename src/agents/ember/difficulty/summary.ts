import { SIM } from '../../../config/rules/engine';
import { DIFFICULTY, END_HEAT_TARGETS, STAGE_TARGETS, VARIETY_TARGETS, type Target, type TargetPart, type Unit, type ValueKey } from './definitions';
import type { FireStage } from './fire';
import type { HeatStage } from './heat';
import { spreadOf } from './fire';
import type { StageRecord } from './recorder';
import { firstRefugeAt, spacingPairs, type RefugeSpan, type SpacingPair } from './spacing';
import { aliveAt, endStageOf, entered, STAGE_COUNT } from './stage';
import { histogramQuantile, mergeHistograms, quantile, sorted, spread3, type Spread3 } from './stats';
import { isError, SWEEP_POLICIES, type ErrorRecord, type RunRecord, type SweepRecord } from './sweep';
import { variety, type Variety } from './variety';

/** A measured value in its target's units (shares in %), the n behind it, and p10 / p90 or the longest where shown. */
export interface Stat {
  readonly v: number | null;
  readonly n: number;
  readonly p10?: number | null;
  readonly p90?: number | null;
  readonly max?: number | null;
}

export interface PolicyStage {
  readonly entrants: number;
  /** `fox.x` at the stage's first step, over its entrants (decision 10). */
  readonly entry: Spread3;
  readonly values: Readonly<Partial<Record<ValueKey, Stat>>>;
}

/** Heat deaths in a group of runs (decision 46b): the last `END_HEAT_S` pooled, and warning time per run. */
export interface EndHeatSummary {
  readonly deaths: number;
  /** heatMean, heatP90 and heatWarn over the window's steps; warnS per run (median, p10, p90). */
  readonly values: Readonly<Partial<Record<ValueKey, Stat>>>;
}

export interface PolicySummary {
  readonly policy: string;
  readonly runs: number;
  /** Runs alive at each `SURVIVAL_AT` boundary, and at every `CURVE_STEP_S` from 0 to the cap. */
  readonly alive: readonly number[];
  readonly curve: readonly number[];
  readonly medianEnd: number | null;
  readonly causes: Readonly<Record<'heat' | 'cap' | 'other', number>>;
  readonly stages: readonly PolicyStage[];
  readonly variety: Variety;
  readonly distance: Spread3;
  readonly saved: Spread3;
  readonly refugesProtected: Spread3;
  /** By the stage each heat death happened in, and over all of them. */
  readonly endHeat: { readonly stages: readonly EndHeatSummary[]; readonly all: EndHeatSummary };
}

export type Verdict = 'within' | 'above' | 'below' | 'tooFew' | 'noData';

export interface PartVerdict {
  readonly value: ValueKey;
  readonly v: number | null;
  readonly n: number;
  readonly verdict: Verdict;
}

export interface RowVerdict {
  readonly id: string;
  /** The policy the row judges (the reference player unless the target names another). */
  readonly policy: string;
  readonly parts: readonly PartVerdict[];
  readonly verdict: Verdict;
}

export interface Summary {
  readonly recordVersion: number;
  readonly build: string;
  readonly definitions: string;
  readonly seeds: { readonly first: number; readonly last: number; readonly count: number };
  readonly capS: number;
  readonly policies: readonly string[];
  readonly errors: readonly { readonly seed: number; readonly policy: string; readonly error: string }[];
  readonly byPolicy: Readonly<Record<string, PolicySummary>>;
  /** Terrain refuge spacing, the same for every policy: per stage by the reference fox's reach, and per 500 m band. */
  readonly spacing: {
    readonly stages: readonly Spread3[];
    readonly bands: readonly (Spread3 & { readonly fromM: number })[];
    readonly firstRefugeAt: Spread3;
  };
  readonly verdicts: {
    readonly stages: readonly (readonly RowVerdict[])[];
    readonly endHeat: readonly RowVerdict[];
    readonly variety: readonly RowVerdict[];
  };
}

/** The whole sweep a shard belongs to: every seed and policy asked for, whichever worker ran them (decision 49). */
export interface ShardRequest {
  readonly seeds: readonly number[];
  readonly policies: readonly string[];
}

/** A shard: one worker's records, with the head every record must share and the sweep's full request. */
export interface Shard {
  readonly recordVersion: number;
  readonly build: string;
  readonly definitions: string;
  readonly requested: ShardRequest;
  readonly records: readonly SweepRecord[];
}

const RERUN = 'rerun the sweep into an empty folder';

/**
 * Merges shards (PM criterion 35): throws a one-line error when there are none, when they disagree on build,
 * definitions, record version or request, when a seed and policy pair appears twice or wasn't requested, or when a
 * requested pair is missing (a worker died; decision 49). Records come back in seed then policy order, whatever the
 * sharding.
 */
export function mergeShards(shards: readonly Shard[]): SweepRecord[] {
  const head = shards[0];
  if (!head) throw new Error('no shards to summarise: run the sweep first');
  for (const s of shards) {
    for (const k of ['recordVersion', 'build', 'definitions'] as const) {
      if (s[k] !== head[k]) throw new Error(`shards disagree on ${k}: ${String(head[k])} vs ${String(s[k])}; ${RERUN}`);
    }
    if (JSON.stringify(s.requested) !== JSON.stringify(head.requested)) throw new Error(`shards disagree on the seeds and policies requested; ${RERUN}`);
  }
  const wanted = new Set(head.requested.seeds.flatMap((seed) => head.requested.policies.map((p) => `${seed}:${p}`)));
  const seen = new Set<string>();
  const out: SweepRecord[] = [];
  for (const s of shards) {
    for (const r of s.records) {
      const key = `${r.seed}:${r.policy}`;
      if (seen.has(key)) throw new Error(`seed ${r.seed} under ${r.policy} appears twice; ${RERUN}`);
      if (!wanted.has(key)) throw new Error(`seed ${r.seed} under ${r.policy} wasn't requested; ${RERUN}`);
      seen.add(key);
      out.push(r);
    }
  }
  const missing = [...wanted].filter((k) => !seen.has(k));
  if (missing.length > 0) {
    const [seed, policy] = (missing[0] ?? '').split(':');
    throw new Error(`shards hold ${seen.size} of ${wanted.size} requested runs (first missing: seed ${seed} under ${policy}); ${RERUN}`);
  }
  const order = (p: string): number => {
    const i = (SWEEP_POLICIES as readonly string[]).indexOf(p);
    return i < 0 ? SWEEP_POLICIES.length : i;
  };
  return out.sort((a, b) => a.seed - b.seed || order(a.policy) - order(b.policy) || (a.policy < b.policy ? -1 : a.policy > b.policy ? 1 : 0));
}

const pct = (share: number): number => share * DIFFICULTY.PCT;
const perRun = (values: readonly (number | null)[]): Stat => {
  const s = spread3(values.filter((v): v is number => v !== null));
  return { v: s.median, n: s.n, p10: s.p10, p90: s.p90 };
};
const minutes = (steps: number): number => (steps * SIM.DT) / DIFFICULTY.MINUTE_S;

/** Heat pooled over every step of every group: mean, p90 from the merged histogram, and the share at or above the warning. */
function pooledHeat(hs: readonly HeatStage[]): Partial<Record<ValueKey, Stat>> {
  const steps = hs.reduce((a, x) => a + x.steps, 0);
  return {
    heatMean: { v: steps === 0 ? null : hs.reduce((a, x) => a + x.sum, 0) / steps, n: steps },
    heatP90: { v: histogramQuantile(mergeHistograms(hs.map((x) => x.hist)), DIFFICULTY.HIGH_Q, DIFFICULTY.HEAT_BIN), n: steps },
    heatWarn: { v: steps === 0 ? null : pct(hs.reduce((a, x) => a + x.warn, 0) / steps), n: steps },
  };
}

function endHeatOf(runs: readonly RunRecord[]): EndHeatSummary {
  const ends = runs.flatMap((r) => (r.endHeat ? [r.endHeat] : []));
  return { deaths: ends.length, values: { ...pooledHeat(ends), warnS: perRun(ends.map((e) => e.warnS)) } };
}

function stageValues(runs: readonly RunRecord[], s: number): Partial<Record<ValueKey, Stat>> {
  const st = runs.map((r) => r.stages[s] as StageRecord);
  const fire = st.map((x) => x.fire as FireStage);
  const steps = st.reduce((a, x) => a + x.heat.steps, 0);
  const gaps = sorted(st.flatMap((x) => x.gaps));
  const tails = runs.filter((r) => endStageOf(r.endSteps, r.cause) === s).map((r) => r.quietTail);
  const out: Partial<Record<ValueKey, Stat>> = {
    spread: perRun(fire.map(spreadOf)),
    chase: perRun(fire.map((f) => f.chaseRatio)),
    chaseSpeed: perRun(fire.map((f) => f.chaseSpeed)),
    fireGapMedian: perRun(fire.map((f) => f.gapMedian)),
    fireGapP10: perRun(fire.map((f) => f.gapP10)),
    spots: perRun(fire.map((f) => f.spots)),
    rubberBands: perRun(fire.map((f) => f.rubberBands)),
    noFire: { v: fire.reduce((a, f) => a + f.noFireSeconds, 0), n: runs.length },
    ...pooledHeat(st.map((x) => x.heat)),
    gapMedian: { v: quantile(gaps, DIFFICULTY.HALF_Q), n: gaps.length },
    gapP90: { v: quantile(gaps, DIFFICULTY.HIGH_Q), n: gaps.length },
    gapMax: { v: gaps.at(-1) ?? null, n: gaps.length },
    perMin: { v: steps === 0 ? null : st.reduce((a, x) => a + x.arrivals, 0) / minutes(steps), n: runs.length },
    quietTail: { ...perRun(tails), max: sorted(tails.filter((v): v is number => v !== null)).at(-1) ?? null },
  };
  if (s === 0) {
    out.firstAnimal = perRun(runs.map((r) => r.firsts.animal));
    out.firstEmber = perRun(runs.map((r) => r.firsts.ember));
    out.firstRefuge = perRun(runs.map((r) => r.firsts.refuge));
    const three = runs.filter((r) => r.firsts.animal !== null && r.firsts.ember !== null && r.firsts.refuge !== null).length;
    out.allThree = { v: runs.length === 0 ? null : pct(three / runs.length), n: runs.length };
  }
  return out;
}

function policySummary(policy: string, runs: readonly RunRecord[]): PolicySummary {
  const all = runs.length;
  const aliveN = (b: number): number => runs.filter((r) => aliveAt(r.endSteps, r.cause, b)).length;
  const capS = DIFFICULTY.SURVIVAL_AT.at(-1) ?? 0;
  const curve: number[] = [];
  for (let t = 0; t <= capS; t += DIFFICULTY.CURVE_STEP_S) curve.push(aliveN(t));
  const stages = Array.from({ length: STAGE_COUNT }, (_, s): PolicyStage => {
    const inStage = runs.filter((r) => entered(r.endSteps, r.cause, s));
    const values = stageValues(inStage, s);
    const end = DIFFICULTY.SURVIVAL_AT[s] ?? capS;
    return {
      entrants: inStage.length,
      entry: spread3(inStage.map((r) => r.stages[s]?.entryX).filter((x): x is number => typeof x === 'number')),
      values: { ...values, alive: { v: all === 0 ? null : pct(aliveN(end) / all), n: all } },
    };
  });
  const causes = { heat: 0, cap: 0, other: 0 };
  for (const r of runs) causes[r.cause]++;
  const sequences = runs.map((r) => r.arrivals.filter((a) => a.t < DIFFICULTY.VARIETY_WINDOW_S).map((a) => a.token));
  return {
    policy,
    runs: all,
    alive: DIFFICULTY.SURVIVAL_AT.map(aliveN),
    curve,
    medianEnd: spread3(runs.map((r) => r.endS)).median,
    causes,
    stages,
    variety: variety(sequences),
    distance: spread3(runs.map((r) => r.distance)),
    saved: spread3(runs.map((r) => r.saved)),
    refugesProtected: spread3(runs.map((r) => r.refugesProtected)),
    endHeat: {
      stages: Array.from({ length: STAGE_COUNT }, (_, s) => endHeatOf(runs.filter((r) => endStageOf(r.endSteps, r.cause) === s))),
      all: endHeatOf(runs),
    },
  };
}

/** PM criterion 21: each seed's longest refuge list, pairs up to the furthest any policy reached, staged by the reference fox. */
function spacingSummary(runs: readonly RunRecord[], reference: string): Summary['spacing'] {
  const bySeed = new Map<number, RunRecord[]>();
  for (const r of runs) bySeed.set(r.seed, [...(bySeed.get(r.seed) ?? []), r]);
  const pairs: SpacingPair[] = [];
  const firsts: number[] = [];
  for (const rs of bySeed.values()) {
    const furthest = Math.max(...rs.map((r) => r.maxX));
    const spans: readonly RefugeSpan[] = rs.reduce<readonly RefugeSpan[]>((a, r) => (r.refuges.length > a.length ? r.refuges : a), []);
    const ref = rs.find((r) => r.policy === reference);
    pairs.push(...spacingPairs(spans, furthest, ref ? ref.stages.map((s) => s.reach) : []));
    const at = firstRefugeAt(spans);
    if (at !== null) firsts.push(at);
  }
  const bandIds = [...new Set(pairs.map((p) => p.band))].sort((a, b) => a - b);
  return {
    stages: Array.from({ length: STAGE_COUNT }, (_, s) => spread3(pairs.filter((p) => p.stage === s).map((p) => p.gap))),
    bands: bandIds.map((b) => ({ fromM: b * DIFFICULTY.BAND_M, ...spread3(pairs.filter((p) => p.band === b).map((p) => p.gap)) })),
    firstRefugeAt: spread3(firsts),
  };
}

/** A variety metric in its target's units (shares in %). */
export function varietyValue(x: Variety, k: ValueKey): number | null {
  if (k === 'modal') return x.modal === null ? null : pct(x.modal);
  if (k === 'distinct') return x.distinct === null ? null : pct(x.distinct);
  if (k === 'entropy') return x.entropy;
  if (k === 'edit') return x.edit;
  return null;
}

/** A value rounded to its unit's display precision, as the report prints it (decision 31). */
export const atDisplay = (v: number, unit: Unit): number => Number(v.toFixed(DIFFICULTY.DIGITS[unit]));

export function partVerdict(part: TargetPart, unit: Unit, stat: Stat | undefined, entrants: number, judgeAnyN: boolean): PartVerdict {
  const v = stat?.v ?? null;
  const n = stat?.n ?? 0;
  const base = { value: part.value, v, n };
  if (v === null) return { ...base, verdict: 'noData' };
  if (!judgeAnyN && (entrants < DIFFICULTY.MIN_ENTRANTS || n < DIFFICULTY.MIN_ENTRANTS)) return { ...base, verdict: 'tooFew' };
  const shown = atDisplay(v, unit);
  const verdict: Verdict = part.min !== undefined && shown < part.min ? 'below' : part.max !== undefined && shown > part.max ? 'above' : 'within';
  return { ...base, verdict };
}

function rowVerdict(t: Target, policy: string, lookup: (k: ValueKey) => Stat | undefined, entrants: number): RowVerdict {
  const parts = t.parts.map((p) => partVerdict(p, t.unit, lookup(p.value), entrants, p.value === 'alive'));
  const off = parts.find((p) => p.verdict !== 'within');
  return { id: t.id, policy, parts, verdict: off ? off.verdict : 'within' };
}

/** The player the targets judge unless a row names another (decision 22). */
export const REFERENCE = 'autopilot';

/** Summarises merged records (seed then policy order), judged on `REFERENCE`. */
export function summarize(records: readonly SweepRecord[]): Summary {
  const reference = REFERENCE;
  const errors = records.filter(isError).map((e: ErrorRecord) => ({ seed: e.seed, policy: e.policy, error: e.error }));
  const runs = records.filter((r): r is RunRecord => !isError(r));
  const policies = [...new Set(records.map((r) => r.policy))];
  const byPolicy = Object.fromEntries(policies.map((p) => [p, policySummary(p, runs.filter((r) => r.policy === p))]));
  const spacing = spacingSummary(runs, reference);
  const seeds = [...new Set(records.map((r) => r.seed))].sort((a, b) => a - b);
  const head = records[0];

  const stages = STAGE_TARGETS.map((targets, s) =>
    targets.map((t) => {
      const policy = t.policy ?? reference;
      const ps = byPolicy[policy]?.stages[s];
      const lookup = (k: ValueKey): Stat | undefined => {
        if (k === 'spacingMedian' || k === 'spacingP10' || k === 'spacingP90') {
          const sp = spacing.stages[s];
          const v = sp ? { spacingMedian: sp.median, spacingP10: sp.p10, spacingP90: sp.p90 }[k] : null;
          return { v, n: sp?.n ?? 0 };
        }
        if (k === 'firstRefugeAt') return { v: spacing.firstRefugeAt.median, n: spacing.firstRefugeAt.n };
        return ps?.values[k];
      };
      return rowVerdict(t, policy, lookup, ps?.entrants ?? 0);
    }),
  );
  const deaths = byPolicy[reference]?.endHeat.all;
  const endHeatVerdicts = END_HEAT_TARGETS.map((t) => rowVerdict(t, reference, (k) => deaths?.values[k], deaths?.deaths ?? 0));
  const ref = byPolicy[reference]?.variety;
  const varietyStat = (k: ValueKey): Stat | undefined => (ref ? { v: varietyValue(ref, k), n: ref.n } : undefined);
  const varietyVerdicts = VARIETY_TARGETS.map((t) => rowVerdict(t, reference, varietyStat, ref?.n ?? 0));

  return {
    recordVersion: head?.recordVersion ?? DIFFICULTY.RECORD_VERSION,
    build: head?.build ?? '',
    definitions: head?.definitions ?? '',
    seeds: { first: seeds[0] ?? 0, last: seeds.at(-1) ?? 0, count: seeds.length },
    capS: DIFFICULTY.CAP_STEPS * SIM.DT,
    policies,
    errors,
    byPolicy,
    spacing,
    verdicts: { stages, endHeat: endHeatVerdicts, variety: varietyVerdicts },
  };
}
