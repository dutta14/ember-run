import type { AgentEnv, Policy } from './contract';
import { EmberEnv } from './ember/env';
import * as ember from './ember/policies';
import { ForagerEnv } from './forager/env';
import * as forager from './forager/policies';
import { decodeAct, decodeReady, decodeRunner } from './protocol';
import { parseSeeds, runBatch } from './runner';
import { runExternalBatch, serveAgent, type Link } from './session';

const BUILD = { build: 'abc1234' };
const SEEDS = [1, 2, 3];
/** Long enough for the autopilot to pick up an ember and save animals on seed 1. */
const EMBER_STEPS = 1800;
const jsonl = (rows: readonly unknown[]): string => rows.map((r) => JSON.stringify(r)).join('\n');

/** Two connected ends. `log` keeps every line, in order. */
function pipe(): { runner: Link; agent: Link; log: string[] } {
  const log: string[] = [];
  const end = (): { push(line: string): void; receive(): Promise<string> } => {
    const lines: string[] = [];
    let wake: ((line: string) => void) | null = null;
    return {
      push: (line) => {
        if (wake === null) return void lines.push(line);
        const deliver = wake;
        wake = null;
        deliver(line);
      },
      receive: () =>
        new Promise((resolve) => {
          const line = lines.shift();
          if (line === undefined) wake = resolve;
          else resolve(line);
        }),
    };
  };
  const [a, b] = [end(), end()];
  const link = (own: ReturnType<typeof end>, other: ReturnType<typeof end>): Link => ({
    send: (line) => {
      log.push(line);
      other.push(line);
    },
    receive: own.receive,
  });
  return { runner: link(a, b), agent: link(b, a), log };
}

/** An agent that answers with these lines, then is gone. */
function scripted(...lines: string[]): Link {
  return {
    send: () => {},
    receive: () => {
      const line = lines.shift();
      return line === undefined ? Promise.reject(new Error('the agent exited early (code 1)')) : Promise.resolve(line);
    },
  };
}

describe('batch runner', () => {
  it('writes the row keys in the documented order, for each game', () => {
    const [f] = runBatch(new ForagerEnv(5), forager.greedy(), [7], BUILD);
    const [e] = runBatch(new EmberEnv(5), ember.random(), [7], BUILD);
    const common = ['contract', 'game', 'policy', 'seed', 'build', 'maxSteps', 'steps', 'cause', 'score', 'distance'];
    expect(Object.keys(f ?? {})).toEqual([...common, 'deliveries', 'chillMax']);
    expect(Object.keys(e ?? {})).toEqual([...common, 'saved', 'ranOff', 'refugesProtected', 'heatMax', 'heatAbove']);
    expect(f).toMatchObject({ contract: 1, game: 'forager', policy: 'greedy', seed: 7, build: 'abc1234', maxSteps: 5, steps: 5 });
  });

  it.each([
    ['forager autopilot', () => jsonl(runBatch(new ForagerEnv(), forager.autopilot(), SEEDS, BUILD))],
    ['forager random', () => jsonl(runBatch(new ForagerEnv(), forager.random(), SEEDS, BUILD))],
    ['forager greedy', () => jsonl(runBatch(new ForagerEnv(), forager.greedy(), SEEDS, BUILD))],
    ['ember random', () => jsonl(runBatch(new EmberEnv(EMBER_STEPS), ember.random(), SEEDS, BUILD))],
    ['ember autopilot', () => jsonl(runBatch(new EmberEnv(EMBER_STEPS), ember.autopilot(), SEEDS, BUILD))],
  ])('gives the same bytes twice: %s', (_name, batch) => {
    expect(batch()).toBe(batch());
  });

  it.each([
    ['forager autopilot', () => runBatch(new ForagerEnv(), forager.autopilot(), SEEDS, BUILD), () => runBatch(new ForagerEnv(), forager.autopilot(), [3], BUILD)],
    ['ember autopilot', () => runBatch(new EmberEnv(EMBER_STEPS), ember.autopilot(), SEEDS, BUILD), () => runBatch(new EmberEnv(EMBER_STEPS), ember.autopilot(), [3], BUILD)],
  ])('plays a seed the same whatever ran before it: %s', (_name, batch, alone) => {
    expect(batch().at(-1)).toEqual(alone()[0]);
  });

  it('reads seed lists and ranges in the order given, and rejects the rest', () => {
    expect(parseSeeds('5,1-3, 10')).toEqual([5, 1, 2, 3, 10]);
    for (const bad of ['', '3-1', 'a', '1-', '-4', '1.5', '4294967296']) expect(() => parseSeeds(bad)).toThrow('bad seeds');
  });

  it('refuses more than a million seeds in total, before listing them', () => {
    expect(parseSeeds('1-1000000')).toHaveLength(1_000_000);
    for (const many of ['1-4294967295', '1-1000001', '1-600000,1-600000']) expect(() => parseSeeds(many)).toThrow(`too many seeds "${many}"`);
  });
});

describe('external protocol', () => {
  async function overProtocol<Obs, Act extends Record<keyof Act, boolean>>(
    env: AgentEnv<Obs, Act>,
    policy: Policy<Obs, Act>,
    seeds: readonly number[],
  ): Promise<{ rows: readonly unknown[]; log: string[] }> {
    const { runner, agent, log } = pipe();
    const [rows] = await Promise.all([runExternalBatch(env, runner, seeds, BUILD), serveAgent(policy, env.game, agent)]);
    return { rows, log };
  }

  it('gives the rows of an in-process batch', async () => {
    const f = await overProtocol(new ForagerEnv(), forager.random(), SEEDS);
    expect(jsonl(f.rows)).toBe(jsonl(runBatch(new ForagerEnv(), forager.random(), SEEDS, BUILD)));
    const e = await overProtocol(new EmberEnv(EMBER_STEPS), ember.autopilot(), SEEDS);
    expect(jsonl(e.rows)).toBe(jsonl(runBatch(new EmberEnv(EMBER_STEPS), ember.autopilot(), SEEDS, BUILD)));
  });

  it('sends the documented messages, in order', async () => {
    const { log } = await overProtocol(new ForagerEnv(2), forager.greedy(), [1, 2]);
    const run = ['reset', 'act', 'step', 'act', 'step', 'end'];
    const messages = log.map((l) => JSON.parse(l) as Record<string, unknown>);
    expect(messages.map((m) => m['type'])).toEqual(['hello', 'ready', ...run, ...run, 'bye']);
    expect(messages[0]).toEqual({
      type: 'hello', protocol: 1, contract: 1, game: 'forager', actions: ['right', 'left', 'jumpHeld', 'jumpPressed', 'dashPressed'],
    });
    expect(Object.keys(messages[2] ?? {})).toEqual(['type', 'seed', 'obs']);
    expect(Object.keys(messages[4] ?? {})).toEqual(['type', 'obs', 'reward', 'done']);
  });

  const READY = '{"type":"ready","name":"x"}';
  const ACT = '{"type":"act","act":{"right":true}}';
  it.each([
    ['a malformed line', [READY, ACT, '{oops'], 'seed 7, step 2: not JSON: {oops'],
    ['a line that is not an object', [READY, '[1]'], 'seed 7, step 1: not a message object'],
    ['the wrong message', [READY, READY], 'seed 7, step 1: expected "act", got "ready"'],
    ['an act without an action', [READY, '{"type":"act"}'], 'seed 7, step 1: an action must be an object'],
    ['an unknown action key', [READY, ACT, ACT, '{"type":"act","act":{"fly":true}}'], 'seed 7, step 3: unknown action key "fly"'],
    ['a non-boolean action', [READY, '{"type":"act","act":{"right":1}}'], 'seed 7, step 1: action key "right" must be true or false'],
    ['an agent that exits mid-run', [READY, ACT], 'seed 7, step 2: the agent exited early (code 1)'],
    ['an agent that exits at once', [], 'before the first run: the agent exited early (code 1)'],
    ['a missing policy name', ['{"type":"ready"}'], 'before the first run: "ready" needs a policy name'],
  ])('stops the batch on %s, saying where', async (_name, lines, message) => {
    await expect(runExternalBatch(new ForagerEnv(), scripted(...lines), [7], BUILD)).rejects.toThrow(message);
  });

  it('rejects an agent of another protocol or contract version, or another game', async () => {
    const hello = { type: 'hello', protocol: 1, contract: 1, game: 'ember', actions: [] };
    expect(() => decodeRunner(JSON.stringify({ ...hello, protocol: 2 }))).toThrow('version mismatch');
    expect(() => decodeRunner(JSON.stringify({ ...hello, contract: 2 }))).toThrow('version mismatch');
    await expect(serveAgent(forager.greedy(), 'forager', scripted(JSON.stringify(hello)))).rejects.toThrow('this agent plays forager, not ember');
    expect(() => decodeRunner('{"type":"what"}')).toThrow('unknown message type "what"');
  });

  it('fills an action in from the keys it was given', () => {
    expect(decodeAct<{ a: boolean; b: boolean }>('{"type":"act","act":{"b":true}}', ['a', 'b'])).toEqual({ a: false, b: true });
    expect(decodeReady('{"type":"ready","name":"mine"}')).toBe('mine');
  });
});

describe('batch runner and protocol (QA)', () => {
  it('writes rows that do not depend on the clock: no wall-clock value, the same bytes at another time', () => {
    vi.useFakeTimers({ now: new Date('2001-02-03T04:05:06Z') });
    try {
      const early = jsonl(runBatch(new EmberEnv(600), ember.autopilot(), [4], BUILD));
      vi.setSystemTime(new Date('2099-12-31T23:59:59Z'));
      vi.advanceTimersByTime(123_456);
      expect(jsonl(runBatch(new EmberEnv(600), ember.autopilot(), [4], BUILD))).toBe(early);
      const now = Date.now();
      for (const value of Object.values(JSON.parse(early) as Record<string, unknown>)) {
        if (typeof value === 'number') expect(Math.abs(value - now)).toBeGreaterThan(1e9);
      }
    } finally {
      vi.useRealTimers();
    }
  });

  it('writes only finite numbers, strings and the cause in a row, so every row is valid JSON with all its keys', () => {
    for (const row of [...runBatch(new ForagerEnv(), forager.random(), [1, 2], BUILD), ...runBatch(new EmberEnv(1200), ember.random(), [1, 2], BUILD)]) {
      expect(JSON.parse(JSON.stringify(row))).toEqual(row);
      for (const value of Object.values(row)) expect(typeof value === 'string' || Number.isFinite(value)).toBe(true);
      expect(['chill', 'heat', 'maxSteps']).toContain(row.cause);
    }
  });

  it('gives different rows for different seeds, and the same rows for the same seeds in a new batch', () => {
    const a = runBatch(new ForagerEnv(), forager.greedy(), [1, 2, 1], BUILD);
    expect(a[0]).toEqual(a[2]);
    expect(a[0]).not.toEqual({ ...a[1], seed: 1 });
    expect(jsonl(runBatch(new ForagerEnv(), forager.greedy(), [1, 2, 1], BUILD))).toBe(jsonl(a));
  });

  const READY = '{"type":"ready","name":"x"}';
  const ACT = '{"type":"act","act":{}}';
  it('names the second seed and restarts the step count when a run after the first goes wrong', async () => {
    await expect(runExternalBatch(new ForagerEnv(2), scripted(READY, ACT, ACT, 'garbage'), [7, 8], BUILD)).rejects.toThrow(
      'seed 8, step 1: not JSON: garbage',
    );
  });

  it('names the seed and step when the agent times out', async () => {
    const lines = [READY, ACT, ACT, ACT];
    const hung: Link = {
      send: () => {},
      receive: () => {
        const line = lines.shift();
        return line === undefined ? Promise.reject(new Error('no message from the agent in 10 s')) : Promise.resolve(line);
      },
    };
    await expect(runExternalBatch(new ForagerEnv(), hung, [9], BUILD)).rejects.toThrow('seed 9, step 4: no message from the agent in 10 s');
  });

  it('stops before the first run when the agent acts before saying ready', async () => {
    await expect(runExternalBatch(new ForagerEnv(), scripted(ACT), [1], BUILD)).rejects.toThrow('before the first run: expected "ready", got "act"');
  });

  it('stops on an empty line, null, or a message with no type', async () => {
    for (const bad of ['', 'null', '{}']) {
      await expect(runExternalBatch(new ForagerEnv(), scripted(READY, bad), [3], BUILD)).rejects.toThrow('seed 3, step 1:');
    }
  });

  it('rejects an Ember Run action key on the forager, since each game announces its own keys', async () => {
    await expect(runExternalBatch(new ForagerEnv(), scripted(READY, '{"type":"act","act":{"emberPressed":true}}'), [5], BUILD)).rejects.toThrow(
      'seed 5, step 1: unknown action key "emberPressed"',
    );
  });

  it('makes the agent side refuse a runner of another protocol or contract version before it plays', async () => {
    const sent: string[] = [];
    const hello = { type: 'hello', protocol: 2, contract: 1, game: 'forager', actions: [] };
    const link: Link = { send: (l) => void sent.push(l), receive: () => Promise.resolve(JSON.stringify(hello)) };
    await expect(serveAgent(forager.greedy(), 'forager', link)).rejects.toThrow('version mismatch');
    expect(sent).toEqual([]);
  });
});
