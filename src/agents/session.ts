import { CONTRACT_VERSION, type AgentEnv, type Policy, type RunRow } from './contract';
import { decodeAct, decodeReady, decodeRunner, encode, PROTOCOL_VERSION } from './protocol';
import { runRow, type BatchOptions } from './runner';

/** One end of a line-based connection. The caller owns processes, clocks and streams; `receive` rejects when they fail. */
export interface Link {
  send(line: string): void;
  receive(): Promise<string>;
}

async function at<T>(where: string, work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (e) {
    throw new Error(`${where}: ${e instanceof Error ? e.message : String(e)}`);
  }
}

/** The runner's side: play every seed in turn with the agent at the other end choosing the actions. */
export async function runExternalBatch<Obs, Act extends Record<keyof Act, boolean>>(
  env: AgentEnv<Obs, Act>,
  link: Link,
  seeds: readonly number[],
  opts: BatchOptions,
): Promise<RunRow[]> {
  link.send(encode({ type: 'hello', protocol: PROTOCOL_VERSION, contract: CONTRACT_VERSION, game: env.game, actions: env.actionKeys }));
  const name = await at('before the first run', async () => decodeReady(await link.receive()));
  const rows: RunRow[] = [];
  for (const seed of seeds) {
    link.send(encode({ type: 'reset', seed, obs: env.reset(seed) }));
    for (let done = false, step = 1; !done; step++) {
      const act = await at(`seed ${seed}, step ${step}`, async () => decodeAct<Act>(await link.receive(), env.actionKeys));
      const result = env.step(act);
      done = result.done;
      link.send(encode({ type: 'step', obs: result.obs, reward: result.reward, done }));
    }
    const row = runRow(env, name, seed, opts);
    link.send(encode({ type: 'end', row }));
    rows.push(row);
  }
  link.send(encode({ type: 'bye' }));
  return rows;
}

/** The agent's side: answer a runner with `policy` until it says bye. */
export async function serveAgent<Obs, Act>(policy: Policy<Obs, Act>, game: AgentEnv<Obs, Act>['game'], link: Link): Promise<void> {
  for (;;) {
    const message = decodeRunner<Obs>(await link.receive());
    if (message.type === 'bye') return;
    if (message.type === 'hello') {
      if (message.game !== game) throw new Error(`this agent plays ${game}, not ${message.game}`);
      link.send(encode({ type: 'ready', name: policy.name }));
    } else if (message.type === 'reset') {
      policy.reset(message.seed);
      link.send(encode({ type: 'act', act: policy.act(message.obs) }));
    } else if (message.type === 'step' && !message.done) {
      link.send(encode({ type: 'act', act: policy.act(message.obs) }));
    }
  }
}
