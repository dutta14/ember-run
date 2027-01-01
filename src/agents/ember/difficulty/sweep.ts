import { EmberEnv } from '../env';
import * as policies from '../policies';
import { definitionsHash, DIFFICULTY } from './definitions';
import { DifficultyRecorder, type RunMeasure } from './recorder';

/** Every policy the sweep runs, in report order: the reference, the baseline, random, then R4's personas (PM criterion 30). */
export const SWEEP_POLICIES = ['autopilot', 'baseline', 'random', 'cautious', 'greedy', 'fast'] as const;
export type SweepPolicy = (typeof SWEEP_POLICIES)[number];

const isSweepPolicy = (name: string): name is SweepPolicy => (SWEEP_POLICIES as readonly string[]).includes(name);

/** What every record and shard names (PM criterion 33): the schema, the build and the definitions it was measured with. */
export interface RecordHead {
  readonly recordVersion: number;
  readonly seed: number;
  readonly policy: string;
  readonly build: string;
  readonly definitions: string;
}

/** One seed under one policy: the measure, plus the row's outcomes the personas table reads. */
export interface RunRecord extends RecordHead, RunMeasure {
  readonly distance: number;
  readonly saved: number;
  readonly refugesProtected: number;
}

/** A seed that threw: written to its shard so the summary can count it (PM criterion 35). */
export interface ErrorRecord extends RecordHead {
  readonly error: string;
}

export type SweepRecord = RunRecord | ErrorRecord;

export const isError = (r: SweepRecord): r is ErrorRecord => 'error' in r;

/** Runs one seed with one policy to its end (heat or `cap`), observing every step; never throws. */
export function measureRun(seed: number, policy: string, build: string, cap: number = DIFFICULTY.CAP_STEPS): SweepRecord {
  const head: RecordHead = { recordVersion: DIFFICULTY.RECORD_VERSION, seed, policy, build, definitions: definitionsHash() };
  try {
    if (!isSweepPolicy(policy)) throw new Error(`unknown policy "${policy}" (have: ${SWEEP_POLICIES.join(', ')})`);
    const recorder = new DifficultyRecorder();
    const env = new EmberEnv(cap, (w, events) => recorder.see(w, events));
    const p = policies[policy]();
    p.reset(seed);
    let obs = env.reset(seed);
    for (let done = false; !done; ) ({ obs, done } = env.step(p.act(obs)));
    const { distance, saved, refugesProtected } = env.stats();
    return { ...head, ...recorder.finish(cap), distance, saved, refugesProtected };
  } catch (e) {
    return { ...head, error: e instanceof Error ? e.message : String(e) };
  }
}
