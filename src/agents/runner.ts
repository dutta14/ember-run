import { CONTRACT_VERSION, type AgentEnv, type Policy, type RunRow } from './contract';

export interface BatchOptions {
  /** Commit the batch ran on, copied into every row. */
  readonly build: string;
}

const MAX_SEED = 0xffffffff;
/** Rows are held in memory until the batch ends, so a failed batch can write none (decision 21). */
const MAX_BATCH = 1_000_000;

/** Seeds from a list of numbers and inclusive ranges, in the order given: `1-3,10` is 1, 2, 3, 10. */
export function parseSeeds(text: string): number[] {
  let count = 0;
  return text.split(',').flatMap((part) => {
    const m = /^(\d+)(?:-(\d+))?$/.exec(part.trim());
    const from = Number(m?.[1]);
    const to = Number(m?.[2] ?? m?.[1]);
    if (!m || from > to || to > MAX_SEED) throw new Error(`bad seeds "${part}": use numbers and ranges such as 1-1000,2000`);
    count += to - from + 1;
    if (count > MAX_BATCH) throw new Error(`too many seeds "${text}": a batch plays at most ${MAX_BATCH}`);
    return Array.from({ length: to - from + 1 }, (_, i) => from + i);
  });
}

/** The row for the run `env` just finished. */
export function runRow<Obs, Act>(env: AgentEnv<Obs, Act>, policy: string, seed: number, opts: BatchOptions): RunRow {
  return { contract: CONTRACT_VERSION, game: env.game, policy, seed, build: opts.build, maxSteps: env.maxSteps, ...env.stats() };
}

/** Play every seed in turn under one policy, in-process. */
export function runBatch<Obs, Act>(env: AgentEnv<Obs, Act>, policy: Policy<Obs, Act>, seeds: readonly number[], opts: BatchOptions): RunRow[] {
  return seeds.map((seed) => {
    policy.reset(seed);
    let obs = env.reset(seed);
    for (let done = false; !done; ) ({ obs, done } = env.step(policy.act(obs)));
    return runRow(env, policy.name, seed, opts);
  });
}
