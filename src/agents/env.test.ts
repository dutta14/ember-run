import { SIM } from '../config/engine';
import { FOX } from '../config/fox';
import { Autopilot } from '../games/forager/autopilot';
import { ForagerWorld, IDLE } from '../games/forager/world';
import type { BodyInput } from '../kernel/body';
import type { Input } from '../sim/types';
import { totalScore } from '../sim/scoring';
import { World } from '../sim/world';
import { EmberEnv, type EmberObs } from './ember/env';
import * as ember from './ember/policies';
import { ForagerEnv, type ForagerObs } from './forager/env';
import * as forager from './forager/policies';
import { OBS_WINDOW } from './observation';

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
    const w = new World({ seed: 2 });
    let score = 0;
    let heatMax = 0;
    let above = 0;
    const kinds = new Set<string>();
    const env = new EmberEnv(9000);
    play(env, ember.autopilot(), 2, (obs, act, reward) => {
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
    const env = new EmberEnv(6000);
    const fields = new Set<string>();
    const walk = (value: unknown, path: string): void => {
      if (Array.isArray(value)) value.forEach((v) => walk(v, `${path}[]`));
      else if (typeof value === 'object' && value !== null) for (const [k, v] of Object.entries(value)) walk(v, path ? `${path}.${k}` : k);
      else if (value !== null) fields.add(path);
    };
    play(env, ember.random(), 1, (obs) => {
      walk(obs, '');
      expect([1, 2, 3]).toContain(obs.wind.band);
    });
    expect([...fields].sort()).toEqual([
      'entities[].dx', 'entities[].dxEnd', 'entities[].dy', 'entities[].kind', 'entities[].landed', 'entities[].refuge',
      'entities[].species', 'entities[].state', 'front', 'ground.dx', 'ground.height[]', 'ground.water[]', 'self.dashing',
      'self.ember', 'self.grounded', 'self.heat', 'self.owlets', 'self.stamina', 'self.vx', 'self.vy', 'wind.band',
      'wind.trend.kind', 'wind.trend.phase',
    ]);
  });

  it('gives the fair autopilot embers it found itself, and saves and protected refuges from them', () => {
    const env = new EmberEnv();
    let carried = false;
    play(env, ember.autopilot(), 1, (obs) => void (carried ||= obs.self.ember));
    expect(carried).toBe(true);
    expect(env.stats().saved).toBeGreaterThan(0);
    expect(env.stats().refugesProtected).toBeGreaterThan(0);
  });
});
