import { REFUGE_KINDS } from '../config/rules/animals';
import { SIM } from '../config/rules/engine';
import { FOX } from '../config/rules/fox';
import { Autopilot } from '../games/forager/autopilot';
import { FORAGER_BODY } from '../games/forager/tuning';
import { ForagerWorld, IDLE } from '../games/forager/world';
import type { BodyInput } from '../kernel/body';
import type { Input } from '../sim/types';
import { totalScore } from '../sim/scoring';
import { World } from '../sim/world';
import { EMBER_MAX_STEPS, EmberEnv, type EmberObs } from './ember/env';
import * as ember from './ember/policies';
import { ForagerEnv, type ForagerObs } from './forager/env';
import * as forager from './forager/policies';
import { OBS_WINDOW } from './observation';

/** Long enough on seeds 1 and 5 for an ember pickup, a protected refuge with saves, the front and a wind trend. */
const EMBER_STEPS = 3600;

/** Play one run and hand every observation (after its step) to `see`. */
function play<Obs, Act>(
  env: { reset(seed: number): Obs; step(a: Partial<Act>): { obs: Obs; reward: number; done: boolean } },
  policy: { reset(seed: number): void; act(obs: Obs): Partial<Act> },
  seed: number,
  see: (obs: Obs, act: Partial<Act>, reward: number) => void,
): void {
  policy.reset(seed);
  let obs = env.reset(seed);
  for (let done = false; !done; ) {
    const act = policy.act(obs);
    const r = env.step(act);
    ({ obs, done } = r);
    see(obs, act, r.reward);
  }
}

const edges = (e: { dx: number; dxEnd?: number }): number[] => [e.dx, e.dxEnd ?? e.dx];

function expectInWindow(obs: ForagerObs | EmberObs): void {
  const xs = [...obs.entities.flatMap(edges), ...(obs.front === null ? [] : [obs.front]), obs.ground.dx, obs.ground.dx + obs.ground.height.length - 1];
  expect(Math.min(...xs)).toBeGreaterThanOrEqual(-OBS_WINDOW.BEHIND);
  expect(Math.max(...xs)).toBeLessThanOrEqual(OBS_WINDOW.AHEAD);
}

describe('ForagerEnv', () => {
  it('observes the body, and only the bushes, camps, front and ground inside the window', () => {
    const w = new ForagerWorld(3);
    const seen = new Set<string>();
    play(new ForagerEnv(), forager.greedy(), 3, (obs, act) => {
      w.step({ ...IDLE, ...act }, SIM.DT);
      const x = w.body.x;
      expectInWindow(obs);
      expect(obs.self).toEqual({
        vx: w.body.vx, vy: w.body.vy, grounded: w.body.grounded, dashing: w.body.dashT > 0,
        stamina: w.body.stamina, chill: w.chill, basket: w.hand.carried ?? 0,
      });
      const bushes = w.bushes.filter((b) => b.x >= x - 18 && b.x <= x + 35);
      expect(obs.entities.filter((e) => e.kind === 'bush')).toEqual(bushes.map((b) => ({ kind: 'bush', dx: b.x - x, berries: b.berries })));
      expect(obs.entities.filter((e) => e.kind === 'camp')).toHaveLength(w.camps.filter((c) => c.x1 > x - 18 && c.x0 < x + 35).length);
      const front = w.night.front();
      expect(obs.front).toBe(front !== null && front >= x - 18 ? front - x : null);
      seen.add(obs.front === null ? 'dark hidden' : 'dark seen');
    });
    expect([...seen].sort()).toEqual(['dark hidden', 'dark seen']);
  });

  it('samples the ground once a metre, relative to the body, with water in step', () => {
    const { ground } = new ForagerEnv().reset(1);
    const w = new ForagerWorld(1);
    const first = Math.ceil(w.body.x - 18);
    expect(ground.height).toHaveLength(53);
    expect(ground.dx).toBe(first - w.body.x);
    ground.height.forEach((h, i) => {
      expect(h).toBe(w.ground.heightAt(first + i) - w.body.y);
      expect(ground.water[i]).toBe(w.ground.isWater(first + i));
    });
  });

  it('gives a delivery as the reward, and rewards that add up to the score', () => {
    const env = new ForagerEnv();
    const rewards: number[] = [];
    play(env, forager.greedy(), 1, (_obs, _act, reward) => void (reward !== 0 && rewards.push(reward)));
    const s = env.stats();
    expect(rewards).toHaveLength(s.deliveries);
    expect(rewards.reduce((a, b) => a + b, 0)).toBe(s.score);
    expect(s.cause).toBe('chill');
  });

  it('plays the M9.5 bot exactly as it plays the world itself', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const w = new ForagerWorld(seed);
      const bot = new Autopilot(seed);
      while (!w.over) w.step(bot.next(w), SIM.DT);
      const env = new ForagerEnv();
      play(env, forager.autopilot(), seed, () => {});
      expect(env.stats()).toMatchObject({ steps: w.steps, score: w.score, chillMax: w.chill });
    }
  });

  it('ends at maxSteps, and refuses to step before a reset or after the end', () => {
    const env = new ForagerEnv(3);
    expect(() => env.step({})).toThrow('reset');
    env.reset(1);
    expect([env.step({}).done, env.step({}).done, env.step({}).done]).toEqual([false, false, true]);
    expect(env.stats()).toMatchObject({ steps: 3, cause: 'maxSteps' });
    expect(() => env.step({})).toThrow('step after done');
  });

  it('reads missing keys as false and rejects unknown keys and non-booleans', () => {
    const env = new ForagerEnv();
    env.reset(1);
    const idle = env.step({}).obs;
    env.reset(1);
    expect(env.step(IDLE).obs).toEqual(idle);
    expect(() => env.step({ fly: true } as Partial<BodyInput>)).toThrow('unknown action key "fly"');
    expect(() => env.step({ right: 1 } as unknown as Partial<BodyInput>)).toThrow('"right" must be true or false');
  });
});

describe('EmberEnv', () => {
  it('observes only what is inside the window, and matches the world it plays', () => {
    const IDLE_FOX: Input = { right: false, left: false, jumpHeld: false, jumpPressed: false, dashPressed: false, emberPressed: false };
    const w = new World({ seed: 1 });
    let score = 0;
    let heatMax = 0;
    let above = 0;
    const kinds = new Set<string>();
    const env = new EmberEnv(EMBER_STEPS);
    play(env, ember.autopilot(), 1, (obs, act, reward) => {
      w.step({ ...IDLE_FOX, ...act });
      const x = w.fox.x;
      expectInWindow(obs);
      expect(obs.self).toMatchObject({ heat: w.fox.heat, ember: w.embers.carried !== null, owlets: w.followers.carried.length });
      for (const d of w.embers.drifts) {
        const near = d.x >= x - 18 && d.x <= x + 35;
        expect(obs.entities.some((e) => e.kind === 'ember' && e.dx === d.x - x)).toBe(near);
      }
      const front = w.fire.front();
      expect(obs.front).toBe(front !== null && front + 1 >= x - 18 && front + 1 <= x + 35 ? front + 1 - x : null);
      for (const e of obs.entities) kinds.add(e.kind);
      score += reward;
      heatMax = Math.max(heatMax, w.fox.heat);
      if (w.fox.heat >= FOX.HEAT_WARN) above++;
    });
    expect([...kinds].sort()).toEqual(['animal', 'ember', 'refuge']);
    expect(score).toBeCloseTo(totalScore(w.score), 6);
    const s = w.runStats();
    expect(env.stats()).toEqual({
      steps: w.steps, cause: w.over ? 'heat' : 'maxSteps', score: s.score, distance: s.distance, saved: s.saved,
      ranOff: s.ranOff, refugesProtected: s.refugesProtected, heatMax, heatAbove: above * SIM.DT,
    });
  });

  it('shows the fields of contract v1 and nothing else, so no seed, timer or raw wind leaks', () => {
    const env = new EmberEnv(EMBER_STEPS);
    const fields = new Set<string>();
    const walk = (value: unknown, path: string): void => {
      if (Array.isArray(value)) value.forEach((v) => walk(v, `${path}[]`));
      else if (typeof value === 'object' && value !== null) for (const [k, v] of Object.entries(value)) walk(v, path ? `${path}.${k}` : k);
      else if (value !== null) fields.add(path);
    };
    // M13.5 decision 42: seed 1 no longer sees the front within EMBER_STEPS; seed 6 sees every field, a rock's mouth included.
    play(env, ember.random(), 6, (obs) => {
      walk(obs, '');
      expect([1, 2, 3]).toContain(obs.wind.band);
    });
    expect([...fields].sort()).toEqual([
      'entities[].dx', 'entities[].dxEnd', 'entities[].dy', 'entities[].kind', 'entities[].landed', 'entities[].refuge',
      'entities[].shelterDx', 'entities[].shelterDxEnd', 'entities[].species', 'entities[].state', 'front', 'ground.dx', 'ground.height[]', 'ground.water[]', 'self.dashing',
      'self.ember', 'self.grounded', 'self.heat', 'self.owlets', 'self.stamina', 'self.vx', 'self.vy', 'wind.band',
      'wind.trend.kind', 'wind.trend.phase',
    ]);
  });

  it('gives the fair autopilot embers it found itself, and saves and protected refuges from them', () => {
    const env = new EmberEnv(EMBER_STEPS);
    let carried = false;
    play(env, ember.autopilot(), 1, (obs) => void (carried ||= obs.self.ember));
    expect(carried).toBe(true);
    expect(env.stats().saved).toBeGreaterThan(0);
    expect(env.stats().refugesProtected).toBeGreaterThan(0);
  });
});

describe('EmberEnv at a rock (M9.98 decision 12)', () => {
  const OBS: EmberObs = {
    self: { vx: 6, vy: 0, grounded: true, dashing: false, stamina: 1, heat: 0, ember: false, owlets: 0 },
    ground: { dx: -18, height: [], water: [] },
    front: null,
    wind: { band: 1, trend: null },
    entities: [],
  };
  const at = (shelterDx: number): EmberObs => ({
    ...OBS,
    entities: [
      { kind: 'animal', species: 'rabbit', dx: -2, state: 'following' },
      { kind: 'refuge', refuge: 'rock', dx: -10, dxEnd: 14, state: 'idle', shelterDx, shelterDxEnd: shelterDx + 4 },
    ],
  });

  it('carries a rock’s crack mouth relative to the fox, inside its span, and nothing new for other refuges', () => {
    const env = new EmberEnv(20000);
    let seen = 0;
    play(env, ember.autopilot(), 1, (obs) => {
      for (const e of obs.entities) {
        if (e.kind !== 'refuge') continue;
        if (e.refuge !== 'rock') expect(e.shelterDx).toBeUndefined();
        else if (e.shelterDx !== undefined && e.shelterDxEnd !== undefined) {
          seen++;
          expect(e.shelterDxEnd - e.shelterDx).toBeGreaterThan(0);
          expect(e.shelterDxEnd - e.shelterDx).toBeLessThanOrEqual(4 + 1e-9); // clipped at the window's edges
          expect(e.shelterDx).toBeGreaterThanOrEqual(e.dx);
          expect(e.shelterDxEnd).toBeLessThanOrEqual(e.dxEnd);
        }
      }
    });
    expect(seen).toBeGreaterThan(0);
  });

  it('stops the line in the mouth, not anywhere on the rock', () => {
    const p = ember.autopilot();
    p.reset(1);
    expect(p.act(at(4)).left).toBeFalsy();
    p.reset(1);
    expect(p.act(at(-1)).left).toBe(true);
  });

  it('never burns canopy within CLEAR_M of a rock and keeps the apron and span fire low, across seeds (criteria 14–15)', () => {
    const R = REFUGE_KINDS.rock;
    let checked = 0;
    let apronPeak = 0;
    let bedPeak = 0;
    for (let seed = 1; seed <= 8; seed++) {
      const env = new EmberEnv();
      play(env, ember.autopilot(), seed, () => {
        const w = env['world'];
        if (!w) throw new Error('no world');
        for (const r of w.terrain.refuges) {
          if (r.kind !== 'rock') continue;
          for (let c = r.x0 - R.APRON_M; c < r.x1 + R.APRON_M; c++) apronPeak = Math.max(apronPeak, w.fire.intensityAt(c + 0.5));
        }
        if (w.steps % 30 === 0) for (let c = w.fire.minCol; c <= w.fire.maxCol; c++) bedPeak = Math.max(bedPeak, w.fire.intensityAt(c + 0.5));
      });
      const canopy = env.rockClearCanopy();
      expect(canopy.burnt, `seed ${seed}`).toBe(0);
      checked += canopy.checked;
    }
    expect(checked).toBeGreaterThan(500);
    expect(apronPeak).toBeGreaterThan(0);
    expect(apronPeak).toBeLessThan(0.3);
    expect(bedPeak).toBeGreaterThan(1);
  }, 60_000);

  it('loses a line that crawls in with the fire alongside the mouth and banks one that got in ahead of it (seed 7, criterion 28)', () => {
    // M13.5 decision 42: seed 1 now banks every rock (5 of 5); seed 7 banks 2 and loses 1 in the crawl.
    const env = new EmberEnv();
    play(env, ember.autopilot(), 7, () => undefined);
    const rock = env.refugeOutcomes(REFUGE_KINDS.rock.CRAWL_S).rock;
    expect(rock.banked).toBeGreaterThanOrEqual(1);
    expect(rock.failed).toBeGreaterThanOrEqual(1);
    expect(rock.failedInCrawl).toBe(rock.failed);
  }, 30_000);

  it('plays the stretch before the first rock exactly as before M9.98, so its stream actions are unchanged', () => {
    // Action hashes recorded on main c320d8f, up to the first step a rock enters the window. Re-pinned in M13.5
    // (decision 42: the tuning moves the stretch itself; was 1 acb7ccd3, 2 ff31dfe1, 42 b7b30ad5).
    const PINNED: Record<number, string> = { 1: '479b1368', 2: '9d4f4338', 42: '8fcfc26f' };
    for (const [seed, pin] of Object.entries(PINNED)) {
      const env = new EmberEnv(20000);
      const p = ember.autopilot();
      p.reset(+seed);
      let obs = env.reset(+seed);
      let h = 0x811c9dc5;
      for (let done = false; !done && !obs.entities.some((e) => e.kind === 'refuge' && e.refuge === 'rock'); ) {
        const act = p.act(obs);
        const s = JSON.stringify(act);
        for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
        ({ obs, done } = env.step(act));
      }
      expect(h.toString(16)).toBe(pin);
    }
  });
});

describe('observation (QA)', () => {
  /** Every leaf path in `value`, with array indices folded to `[]`. */
  function fieldsOf(value: unknown, path = '', out = new Set<string>()): Set<string> {
    if (Array.isArray(value)) value.forEach((v) => fieldsOf(v, `${path}[]`, out));
    else if (typeof value === 'object' && value !== null) for (const [k, v] of Object.entries(value)) fieldsOf(v, path ? `${path}.${k}` : k, out);
    else if (value !== null) out.add(path);
    return out;
  }

  it('shows the forager only the fields of contract v1, so no seed, RNG state, timer or night speed leaks', () => {
    const fields = new Set<string>();
    play(new ForagerEnv(), forager.random(), 4, (obs) => void fieldsOf(obs, '', fields));
    expect([...fields].sort()).toEqual([
      'entities[].berries', 'entities[].dx', 'entities[].dxEnd', 'entities[].kind', 'entities[].state', 'front', 'ground.dx',
      'ground.height[]', 'ground.water[]', 'self.basket', 'self.chill', 'self.dashing', 'self.grounded', 'self.stamina',
      'self.vx', 'self.vy',
    ]);
  });

  it('shows Ember Run animals only inside the window, and every visible one that is', () => {
    const IDLE_FOX: Input = { right: false, left: false, jumpHeld: false, jumpPressed: false, dashPressed: false, emberPressed: false };
    const w = new World({ seed: 5 });
    const VISIBLE = ['idle', 'following', 'committed', 'sheltered', 'banked'];
    let seenOutside = 0;
    play(new EmberEnv(EMBER_STEPS), ember.autopilot(), 5, (obs, act) => {
      w.step({ ...IDLE_FOX, ...act });
      const x = w.fox.x;
      const inside = w.followers.rabbits.filter((a) => VISIBLE.includes(a.state) && a.x >= x - OBS_WINDOW.BEHIND && a.x <= x + OBS_WINDOW.AHEAD);
      seenOutside += w.followers.rabbits.filter((a) => VISIBLE.includes(a.state)).length - inside.length;
      const animals = obs.entities.filter((e) => e.kind === 'animal');
      expect(animals.map((a) => a.dx).sort((p, q) => p - q)).toEqual(inside.map((a) => a.x - x).sort((p, q) => p - q));
    });
    expect(seenOutside).toBeGreaterThan(0);
  });

  it('keeps every ground sample, entity and front of a whole forager run between 18 m behind and 35 m ahead', () => {
    play(new ForagerEnv(), forager.autopilot(), 11, (obs) => {
      expect(obs.ground.height).toHaveLength(OBS_WINDOW.BEHIND + OBS_WINDOW.AHEAD);
      expect(obs.ground.water).toHaveLength(OBS_WINDOW.BEHIND + OBS_WINDOW.AHEAD);
      expectInWindow(obs);
    });
  });
});

const FORAGER_DASH_COST = FORAGER_BODY.DASH_COST;

describe('edge-triggered keys (QA)', () => {
  /** Takeoffs and stamina over `steps` steps, pressing `press` on the steps `when` picks, and running on otherwise. */
  function drive(env: ForagerEnv | EmberEnv, press: 'jumpPressed' | 'dashPressed', when: (i: number) => boolean, steps: number) {
    let obs = env.reset(1);
    for (let i = 0; i < 30; i++) obs = env.step({}).obs;
    const stamina0 = obs.self.stamina;
    let takeoffs = 0;
    let minStamina = stamina0;
    for (let i = 0; i < steps; i++) {
      const before = obs.self.grounded;
      obs = env.step(when(i) ? { [press]: true } : {}).obs;
      if (before && !obs.self.grounded && obs.self.vy > 0) takeoffs++;
      minStamina = Math.min(minStamina, obs.self.stamina);
    }
    return { takeoffs, spent: stamina0 - minStamina };
  }

  it.each([
    ['forager', () => new ForagerEnv()],
    ['Ember Run', () => new EmberEnv()],
  ])('jumps once for a single jumpPressed step in %s, and again on each step it is true', (_game, make) => {
    expect(drive(make(), 'jumpPressed', (i) => i === 0, 120).takeoffs).toBe(1);
    expect(drive(make(), 'jumpPressed', () => true, 120).takeoffs).toBeGreaterThan(1);
  });

  it.each([
    ['forager', () => new ForagerEnv(), FORAGER_DASH_COST],
    ['Ember Run', () => new EmberEnv(), FOX.DASH_COST],
  ])('spends one dash for a single dashPressed step in %s, and one per step it is true', (_game, make, cost) => {
    const once = drive(make(), 'dashPressed', (i) => i === 0, 60).spent;
    expect(once).toBeGreaterThan(cost * 0.9);
    expect(once).toBeLessThan(cost * 1.1);
    expect(drive(make(), 'dashPressed', (i) => i < 2, 60).spent).toBeGreaterThan(cost * 1.9);
  });
});

describe('cause of end and fair play (QA)', () => {
  it('ends an Ember Run that stands still with cause "heat" before the step limit, with heat at its maximum', () => {
    const env = new EmberEnv();
    env.reset(1);
    let steps = 0;
    while (!env.step({}).done) steps++;
    const s = env.stats();
    expect(s).toMatchObject({ cause: 'heat', heatMax: 1, steps: steps + 1 });
    expect(s.steps).toBeLessThan(EMBER_MAX_STEPS);
    expect(s.heatAbove).toBeGreaterThan(0);
  });

  it('ends an Ember Run at maxSteps with cause "maxSteps", and refuses another step', () => {
    const env = new EmberEnv(4);
    env.reset(1);
    expect([1, 2, 3, 4].map(() => env.step({ right: true }).done)).toEqual([false, false, false, true]);
    expect(env.stats()).toMatchObject({ steps: 4, cause: 'maxSteps', heatMax: 0, heatAbove: 0 });
    expect(() => env.step({})).toThrow('step after done');
  });

  it('rejects an unknown or non-boolean Ember Run action key', () => {
    const env = new EmberEnv();
    env.reset(1);
    expect(() => env.step({ fly: true } as Partial<Input>)).toThrow('unknown action key "fly"');
    expect(() => env.step({ emberPressed: 'yes' } as unknown as Partial<Input>)).toThrow('"emberPressed" must be true or false');
  });

  it('drives the fair autopilot through the world\'s play methods only, never a debug hook, yet still carries embers', () => {
    const proto = World.prototype as unknown as Record<string, unknown>;
    const names = Object.entries(Object.getOwnPropertyDescriptors(proto))
      .filter(([k, d]) => k !== 'constructor' && typeof d.value === 'function')
      .map(([k]) => k);
    const spies = names.map((k) => vi.spyOn(proto as Record<string, () => unknown>, k));
    try {
      let carried = false;
      play(new EmberEnv(EMBER_STEPS), ember.autopilot(), 1, (obs) => void (carried ||= obs.self.ember));
      expect(carried).toBe(true);
      const called = names.filter((_k, i) => (spies[i]?.mock.calls.length ?? 0) > 0);
      // The env's three calls, plus one the sim's own systems make each step.
      expect(called.filter((k) => !['step', 'drainEvents', 'runStats', 'leftmostShelterX0'].includes(k))).toEqual([]);
      expect(names.length).toBeGreaterThan(called.length);
    } finally {
      for (const s of spies) s.mockRestore();
    }
  });
});
