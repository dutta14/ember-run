import type { World } from '../../../sim/world';
import { runBatch } from '../../runner';
import { EmberEnv } from '../env';
import * as policies from '../policies';
import { DIFFICULTY } from './definitions';
import { END_HEAT_STEPS } from './heat';
import { DifficultyRecorder } from './recorder';
import { measureRun, SWEEP_POLICIES } from './sweep';

const BUILD = { build: 'abc1234' };
const SEEDS = [1, 2];
/** Into the second stage: embers, banks and spot fires on these seeds. */
const STEPS = 4200;

/** Everything a run leaves in the world that the game or a row could read. */
const digest = (w: World): string =>
  JSON.stringify({ snapshot: w.snapshot(), rng: w.rng.state(), steps: w.steps, fox: w.fox, over: w.over, score: w.score, director: w.director });

/** The world as the recorder may see it: any write, anywhere below it, throws. */
function readOnly<T extends object>(target: T, path = 'world'): T {
  const wrap = (v: unknown, p: string): unknown => (typeof v === 'object' && v !== null ? readOnly(v, p) : v);
  const refuse = (what: string) => (): never => {
    throw new Error(`${what} ${path}`);
  };
  const collection = target instanceof Map || target instanceof Set;
  /** Built-ins whose methods need the real object as `this`; their results are still wrapped. */
  const native = collection || ArrayBuffer.isView(target);
  return new Proxy(target, {
    get(t, key) {
      const v: unknown = Reflect.get(t, key, t);
      if (typeof v !== 'function') return wrap(v, `${path}.${String(key)}`);
      if (collection && ['set', 'add', 'delete', 'clear'].includes(String(key))) return refuse(`${String(key)} on`);
      return function (this: unknown, ...args: unknown[]): unknown {
        const out: unknown = (v as (...a: unknown[]) => unknown).apply(native ? t : this, args);
        if (typeof out === 'object' && out !== null && Symbol.iterator in out && 'next' in out) {
          return (function* () {
            for (const x of out as Iterable<unknown>) yield wrap(x, `${path}[]`);
          })();
        }
        return wrap(out, `${path}.${String(key)}()`);
      };
    },
    set: refuse('write to'),
    defineProperty: refuse('define on'),
    deleteProperty: refuse('delete from'),
    setPrototypeOf: refuse('reprototype'),
  });
}

describe('the difficulty recorder is read-only (M13 decisions 3–4; criteria group B)', () => {
  it('leaves every run row byte-identical with or without the observer', () => {
    for (const name of ['autopilot', 'baseline'] as const) {
      const plain = runBatch(new EmberEnv(STEPS), policies[name](), SEEDS, BUILD);
      const recorder = new DifficultyRecorder();
      const watched = runBatch(new EmberEnv(STEPS, (w, e) => recorder.see(w, e)), policies[name](), SEEDS, BUILD);
      expect(JSON.stringify(watched)).toBe(JSON.stringify(plain));
    }
  }, 60_000);

  /** Criterion 6 asks for whole runs; 20 s each keeps the unit suite quick (seeds 1–2 run 70 s above). */
  it('leaves run rows byte-identical with the observer across seeds 1–20 (criterion 6)', () => {
    const seeds = Array.from({ length: 20 }, (_, i) => i + 1);
    for (const name of ['autopilot', 'baseline'] as const) {
      const plain = runBatch(new EmberEnv(1200), policies[name](), seeds, BUILD);
      const recorder = new DifficultyRecorder();
      const watched = runBatch(new EmberEnv(1200, (w, e) => recorder.see(w, e)), policies[name](), seeds, BUILD);
      expect(JSON.stringify(watched)).toBe(JSON.stringify(plain));
    }
  }, 60_000);

  it('leaves the world digest the same as a run with an observer that reads nothing', () => {
    for (const seed of SEEDS) {
      const end = (observe: (w: World) => void): string => {
        let last: World | null = null;
        const env = new EmberEnv(STEPS, (w, events) => {
          last = w;
          observe(w);
          expect(events).toBeInstanceOf(Array);
        });
        const p = policies.autopilot();
        p.reset(seed);
        let obs = env.reset(seed);
        for (let done = false; !done; ) ({ obs, done } = env.step(p.act(obs)));
        return last === null ? '' : digest(last);
      };
      const recorder = new DifficultyRecorder();
      expect(end((w) => recorder.see(w, []))).toBe(end(() => undefined));
    }
  }, 60_000);

  it('never writes to the world it reads, checked by a proxy that throws on any write', () => {
    const recorder = new DifficultyRecorder();
    let steps = 0;
    const env = new EmberEnv(STEPS, (w, events) => {
      recorder.see(readOnly(w), readOnly(events));
      steps++;
    });
    const p = policies.autopilot();
    p.reset(1);
    let obs = env.reset(1);
    for (let done = false; !done; ) ({ obs, done } = env.step(p.act(obs)));
    expect(steps).toBeGreaterThan(0);
    expect(recorder.finish(STEPS).stages[1]?.steps).toBeGreaterThan(0);
  }, 60_000);

  it('has a proxy that does catch a field write, an array push and a map change', () => {
    const env = new EmberEnv(STEPS, (w) => {
      const r = readOnly(w);
      expect(() => {
        r.fox.heat = 0;
      }).toThrow(/write to world.fox/);
      expect(() => (r.followers.rabbits as unknown[]).push(null)).toThrow(/write to world.followers.rabbits/);
      expect(() => readOnly(new Map([[1, 2]])).set(3, 4)).toThrow(/set on/);
    });
    env.reset(1);
    env.step({});
  });

  it('refuses to finish before it has seen a step', () => {
    expect(() => new DifficultyRecorder().finish(STEPS)).toThrow(/before any step/);
  });
});

describe('measureRun (PM criteria 30, 33)', () => {
  it('records the schema head, the end and its cause, and every stage, with no clock, host or worker', () => {
    const r = measureRun(1, 'autopilot', 'abc1234', 600);
    expect(r).toMatchObject({ recordVersion: DIFFICULTY.RECORD_VERSION, seed: 1, policy: 'autopilot', build: 'abc1234', endSteps: 600, cause: 'cap', endHeat: null });
    expect(Object.keys(r)).not.toEqual(expect.arrayContaining(['time', 'date', 'host', 'worker', 'duration']));
    expect('stages' in r && r.stages).toHaveLength(4);
  });

  it('ends a hands-off run in heat, the same way every time', () => {
    const a = measureRun(2, 'baseline', 'abc1234');
    expect(a).toMatchObject({ cause: 'heat' });
    if (!('endHeat' in a) || !a.endHeat) throw new Error('no end heat');
    expect(a.endHeat.steps).toBe(END_HEAT_STEPS);
    expect(a.endHeat.warnS).toBeGreaterThan(0);
    expect(JSON.stringify(measureRun(2, 'baseline', 'abc1234'))).toBe(JSON.stringify(a));
  }, 60_000);

  it('sees the same terrain refuges on seed 1 under every policy, up to the shorter reach (criterion 21)', () => {
    const spans = (p: string) => {
      const r = measureRun(1, p, BUILD.build);
      if (!('refuges' in r)) throw new Error(r.error);
      return r.refuges;
    };
    const reference = spans('autopilot');
    for (const [p, least] of [['baseline', 2], ['random', 8]] as const) {
      const other = spans(p);
      const shorter = Math.min(reference.length, other.length);
      expect(shorter).toBeGreaterThanOrEqual(least);
      expect(other.slice(0, shorter)).toEqual(reference.slice(0, shorter));
    }
  }, 60_000);

  it('writes an error record instead of throwing for a policy it doesn’t know', () => {
    expect(measureRun(5, 'nope', 'abc1234', 60)).toMatchObject({ seed: 5, policy: 'nope', error: expect.stringMatching(/unknown policy/) });
  });

  it('runs every sweep policy, each one a policy scripts/agents/run.mjs can also run', () => {
    expect(SWEEP_POLICIES.filter((p) => !(p in policies))).toEqual([]);
  });
});
