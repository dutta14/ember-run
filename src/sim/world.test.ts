import { FOLLOWER } from '../config/rules/animals';
import { SIM } from '../config/rules/engine';
import { WORLD } from '../config/rules/world';
import { RIGHT, press, runRefugeScenario } from './testHelpers';
import type { Rabbit } from './followers';
import type { RefugeDef } from './terrain';
import { KIND_BACKBURN, KIND_WILD } from './fire';
import { NO_INPUT, type GameEvent, type Input } from './types';
import { World } from './world';
import { pendingRepin } from './pendingRepin.fixture';

function scripted(i: number): Input {
  if (i % 240 === 30) return press({ right: true, jumpPressed: true, jumpHeld: true });
  if (i % 240 < 50) return press({ right: true, jumpHeld: true });
  if (i % 600 === 300) return press({ dashPressed: true });
  if (i % 400 === 100) return press({ emberPressed: true });
  return i % 3 === 0 ? RIGHT : NO_INPUT;
}

describe('World', () => {
  it('is deterministic: the same seed and inputs give identical state', () => {
    const a = new World({ seed: 1234 });
    const b = new World({ seed: 1234 });
    for (let i = 0; i < 3600; i++) {
      a.step(scripted(i));
      b.step(scripted(i));
    }
    expect(a.snapshot()).toEqual(b.snapshot());
    expect(a.fox).toEqual(b.fox);
    expect(Array.from(a.fire.state)).toEqual(Array.from(b.fire.state));
  }, 60_000);

  it('builds different worlds for different seeds', () => {
    expect(new World({ seed: 1 }).terrain.refuges[0]).not.toEqual(new World({ seed: 2 }).terrain.refuges[0]);
  });

  it('starts with the fox ahead of a burning start fire', () => {
    const w = new World({ seed: 1 });
    expect(w.fox.x).toBe(WORLD.FOX_START_X);
    expect(w.fire.isBurning(WORLD.START_FIRE_TO)).toBe(true);
  });

  it('drains events exactly once', () => {
    const w = new World({ seed: 1 });
    w.step(press({ emberPressed: true }));
    expect(w.drainEvents().length).toBeGreaterThan(0);
    expect(w.drainEvents()).toHaveLength(0);
  });

  it('ends the run on full heat and stops stepping', () => {
    const w = new World({ seed: 1 });
    w.fox.x = 0;
    w.fox.heat = 0.9;
    for (let i = 0; i < 600 && !w.over; i++) w.step(press({ left: true }));
    expect(w.over).not.toBeNull();
    expect(w.drainEvents()).toContainEqual({ type: 'runOver', reason: 'heat' });
    const t = w.time;
    w.step(NO_INPUT);
    expect(w.time).toBe(t);
  });

  it('catches a fox that stops running', () => {
    let caught = 0;
    for (let seed = 1; seed <= 5; seed++) {
      const w = new World({ seed });
      let stopAt = -1;
      while (!w.over && w.time < 60) {
        if (w.fox.x >= 100 && stopAt < 0) stopAt = w.time;
        w.step(stopAt >= 0 ? press({ left: w.fox.vx > 0 }) : NO_INPUT);
      }
      if (w.over && w.time - stopAt <= 10) caught++;
    }
    expect(caught).toBeGreaterThanOrEqual(4);
  });

  it('kills a fox that stops in the open and waits for the wildfire to pass, in at least 39 of 40 seeds', () => {
    const open = (w: World, x: number): boolean => {
      for (let c = Math.floor(x) - 2; c <= Math.floor(x) + 8; c++) if (w.terrain.refugeSurface(c) || w.terrain.isWater(c)) return false;
      return true;
    };
    let died = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const w = new World({ seed });
      let stopAt = -1;
      while (!w.over && (stopAt < 0 ? w.time < 60 : w.time - stopAt < 40)) {
        if (stopAt < 0 && w.fox.x >= 100 && open(w, w.fox.x)) stopAt = w.time;
        w.step(stopAt >= 0 ? press({ left: w.fox.vx > 0 }) : NO_INPUT);
      }
      if (w.over) died++;
    }
    expect(died).toBeGreaterThanOrEqual(39);
  }, 60_000);

  it('lets a hands-off fox reach the first stream, but heat ends the run before 1500 m', () => {
    let reached = 0;
    let ended = 0;
    const seeds = 10;
    for (let seed = 1; seed <= seeds; seed++) {
      const w = new World({ seed });
      const x1 = w.terrain.refuges[0]?.x1 ?? 0;
      let r = false;
      while (!w.over && w.score.distance < 1500) {
        w.step(NO_INPUT);
        if (w.fox.x > x1) r = true;
      }
      if (r) reached++;
      if (w.over) ended++;
    }
    expect(reached / seeds).toBeGreaterThanOrEqual(0.9);
    expect(ended / seeds).toBeGreaterThanOrEqual(0.8);
  }, 60_000);

  it('announces each objective once and never again in later runs', () => {
    const first = runRefugeScenario(1, 15);
    expect(first.events.filter((e) => e.type === 'objectiveComplete')).toEqual([{ type: 'objectiveComplete', id: 'backburnRefuge' }]);
    expect(first.world.snapshot().objectives.backburnRefuge).toBe(true);
    const again = new World({ seed: 1, completedObjectives: ['backburnRefuge'] });
    expect(again.snapshot().objectives.backburnRefuge).toBe(true);
  });

  it('reports the nearest refuge ahead and the gap to the fire in snapshots', () => {
    const w = new World({ seed: 1 });
    w.step(NO_INPUT);
    const s = w.snapshot();
    const x0 = w.terrain.refuges[0]?.x0 ?? 0;
    expect(s.nearestRefugeAhead).toEqual({ dist: Math.round(x0 - w.fox.x), kind: 'stream' });
    expect(s.fireGap).toBeGreaterThan(0);
    expect(s.carryingEmber).toBe(false);
  });

  it('counts a rock’s distance to its crack’s near edge, even once the fox is past the span’s start (M9.98)', () => {
    let rock: RefugeDef | undefined;
    let w = new World({ seed: 1 });
    for (let seed = 1; seed <= 60 && !rock; seed++) {
      w = new World({ seed });
      w.terrain.ensure(1200);
      rock = w.terrain.refuges.find((r) => r.kind === 'rock' && r.x0 < w.terrain.generatedTo);
    }
    if (rock?.kind !== 'rock') throw new Error('no rock in seeds 1–60');
    w.refuges.sync(w.terrain);
    w.fox.x = rock.x0 + 1;
    expect(rock.shelter.x0).toBeGreaterThan(w.fox.x);
    expect(w.snapshot().nearestRefugeAhead).toEqual({ dist: Math.round(rock.shelter.x0 - w.fox.x), kind: 'rock' });
  });
});

/** Put a rabbit straight into the given state (following joins the line). */
function addRabbit(w: World, x: number, state: Rabbit['state'] = 'following', refugeId = -1): Rabbit {
  const id = w.followers.rabbits.length + 1000;
  const y = w.terrain.heightAt(x);
  const r: Rabbit = { id, kind: 'rabbit', x, y, prevX: x, prevY: y, vx: 0, state, delaySteps: 0, refugeId, scareT: 0, lineFullNotified: false, stateT: 0 };
  w.followers.rabbits.push(r);
  if (state === 'following') w.followers.line.push(id);
  return r;
}

function standInRefuge(w: World, id = 0): RefugeDef {
  const def = w.terrain.refuges[id];
  if (!def) throw new Error('missing refuge');
  w.fox.x = (def.x0 + def.x1) / 2;
  w.fox.y = w.terrain.heightAt(w.fox.x);
  w.fox.vx = 0;
  w.fox.grounded = true;
  return def;
}

function drain(w: World, n: number, input: Input = NO_INPUT): GameEvent[] {
  const out: GameEvent[] = [];
  for (let i = 0; i < n && !w.over; i++) {
    w.step(input);
    out.push(...w.drainEvents());
  }
  return out;
}

describe('World refuge flow', () => {
  it('commits the line when the fox stands in the stream', () => {
    const w = new World({ seed: 1 });
    const def = standInRefuge(w);
    addRabbit(w, def.x0 - 2);
    w.step(press({ left: true }));
    expect(w.followers.line).toHaveLength(0);
    expect(w.followers.rabbits[0]?.state).not.toBe('following');
  });

  it('does not commit the line when the fox leaps over the stream', () => {
    const w = new World({ seed: 1 });
    const def = standInRefuge(w);
    w.fox.y = def.waterY + 3;
    w.fox.grounded = false;
    w.fox.vy = 5;
    addRabbit(w, def.x0 - 2);
    w.step(NO_INPUT);
    expect(w.followers.line).toHaveLength(1);
    expect(w.refuges.get(0)?.state).toBe('idle');
  });

  it.each(['banked', 'failed'] as const)('keeps the line when the fox reaches a %s refuge', (state) => {
    const w = new World({ seed: 1 });
    w.step(NO_INPUT);
    const def = standInRefuge(w);
    const refuge = w.refuges.get(def.id);
    if (!refuge) throw new Error('missing refuge');
    refuge.state = state;
    addRabbit(w, def.x0 - 2);
    w.step(NO_INPUT);
    expect(w.followers.line).toHaveLength(1);
    expect(refuge.state).toBe(state);
  });

  it('adds rabbits to a refuge that is already sheltering', () => {
    const w = new World({ seed: 1 });
    w.step(NO_INPUT);
    const def = standInRefuge(w);
    const refuge = w.refuges.get(def.id);
    if (!refuge) throw new Error('missing refuge');
    refuge.state = 'sheltering';
    refuge.count = 2;
    addRabbit(w, def.x0 + 1);
    const events = drain(w, 5);
    expect(refuge.count).toBe(3);
    expect(events).toContainEqual({ type: 'sheltered', kind: 'stream', refugeId: def.id, n: 3 });
  });

  it('resolves several sheltering refuges independently, in ascending x order', () => {
    const w = new World({ seed: 1 });
    w.terrain.ensure(1200);
    w.step(NO_INPUT);
    const [a, b] = w.refuges;
    if (!a || !b) throw new Error('need two refuges');
    for (const r of [b, a]) {
      r.state = 'sheltering';
      r.count = 1;
      r.shelterT = 200;
      addRabbit(w, r.def.x0 + 1, 'sheltered', r.def.id);
    }
    const banked = drain(w, 1).filter((e) => e.type === 'refugeBanked');
    expect(banked.map((e) => e.type === 'refugeBanked' && e.refugeId)).toEqual([a.def.id, b.def.id]);
    expect(w.score.saved).toBe(2);
  });

  it('does not bank or score rabbits still sheltering when the run ends', () => {
    const w = new World({ seed: 1 });
    w.step(NO_INPUT);
    const refuge = w.refuges.get(0);
    if (!refuge) throw new Error('missing refuge');
    refuge.state = 'sheltering';
    refuge.count = 3;
    for (let i = 0; i < 3; i++) addRabbit(w, refuge.def.x0 + 1, 'sheltered', refuge.def.id);
    w.fox.x = 0;
    w.fox.heat = 0.9;
    const events = drain(w, 600, press({ left: true }));
    expect(w.over).toMatchObject({ saved: 0, stillSheltering: 3 });
    expect(events.some((e) => e.type === 'objectiveComplete' && e.id === 'save3InRun')).toBe(false);
  });

  it('banks a committed rabbit that reaches the stream after its refuge already banked', () => {
    const w = new World({ seed: 1 });
    w.step(NO_INPUT);
    const def = standInRefuge(w);
    const refuge = w.refuges.get(def.id);
    if (!refuge) throw new Error('missing refuge');
    refuge.state = 'banked';
    const late = addRabbit(w, def.x0 - 1, 'committed', def.id);
    const events = drain(w, 20);
    expect(late.state).toBe('banked');
    expect(w.score.saved).toBe(1);
    expect(events.some((e) => e.type === 'refugeBanked')).toBe(true);
  });

  it('keeps simulating the fire around a sheltering refuge after the fox runs far ahead', () => {
    const w = new World({ seed: 1 });
    w.step(NO_INPUT);
    const refuge = w.refuges.get(0);
    if (!refuge) throw new Error('missing refuge');
    refuge.state = 'sheltering';
    w.fox.x = refuge.def.x1 + 400;
    w.fox.maxX = w.fox.x;
    w.step(NO_INPUT);
    expect(w.fire.activeMin).toBeLessThanOrEqual(refuge.def.x0 - 40);
  });
});

describe('World distance and determinism', () => {
  it('never lowers the distance when the fox walks back', () => {
    const w = new World({ seed: 1 });
    drain(w, 120);
    drain(w, 60, press({ left: true }));
    const best = w.snapshot().distance;
    drain(w, 120, press({ left: true }));
    expect(w.snapshot().distance).toBe(best);
  });

  it('measures the fire gap to the trailing edge of the front column', () => {
    const w = new World({ seed: 1 });
    drain(w, 30);
    expect(w.snapshot().fireGap).toBeCloseTo(w.fox.x - (w.fire.frontX + 1), 6);
  });
});

describe('World late arrivals', () => {
  it('lets a fox dashing flat out through a stream stand in its water for at least one frame (M3 retune vs refuges)', () => {
    for (const feel of [true, false]) {
      for (let seed = 1; seed <= 8; seed++) {
        const w = new World({ seed, feel });
        const def = w.terrain.refuges[0];
        if (!def) throw new Error('missing refuge');
        let wet = 0;
        for (let i = 0; i < 60 * 60 && w.fox.x < def.x1 + 2 && !w.over; i++) {
          w.step(i % 45 === 0 ? press({ right: true, dashPressed: true }) : RIGHT);
          if (w.fox.grounded && w.fox.inWater) wet++;
          w.drainEvents();
        }
        expect(w.fox.x, `seed ${seed} feel ${feel}`).toBeGreaterThan(def.x1);
        expect(wet, `seed ${seed} feel ${feel}`).toBeGreaterThan(0);
      }
    }
  });

  it('counts a committed rabbit that reaches a refuge after it failed as ran off', () => {
    const w = new World({ seed: 1 });
    w.step(NO_INPUT);
    const def = standInRefuge(w);
    const refuge = w.refuges.get(def.id);
    if (!refuge) throw new Error('missing refuge');
    refuge.state = 'failed';
    const late = addRabbit(w, def.x0 - 1, 'committed', def.id);
    drain(w, 20);
    expect(late.state).toBe('scattered');
    expect(w.score.ranOff).toBe(1);
  });

  describe('escape downstream (D6)', () => {
    function bankedWorld(): { w: World; def: RefugeDef; rabbits: Rabbit[] } {
      const w = new World({ seed: 1 });
      w.step(NO_INPUT);
      const def = standInRefuge(w);
      const refuge = w.refuges.get(def.id);
      if (!refuge) throw new Error('missing refuge');
      refuge.state = 'banked';
      const rabbits = [addRabbit(w, def.x0 - 1, 'committed', def.id), addRabbit(w, def.x0 - 1, 'committed', def.id)];
      return { w, def, rabbits };
    }
    const steps = (s: number): number => Math.ceil(s / SIM.DT);

    it('keeps banked rabbits huddled in the stream until the escape delay has passed', () => {
      const { w, rabbits } = bankedWorld();
      drain(w, steps(FOLLOWER.ESCAPE_DELAY) - 2);
      expect(rabbits.map((r) => r.state)).toEqual(['banked', 'banked']);
    });

    it('starts the escape for every rabbit of the refuge at once with one rabbitsEscaping event', () => {
      const { w, def, rabbits } = bankedWorld();
      const events = drain(w, steps(FOLLOWER.ESCAPE_DELAY + 0.4));
      expect(rabbits.map((r) => r.state)).toEqual(['escaping', 'escaping']);
      expect(events.filter((e) => e.type === 'rabbitsEscaping')).toEqual([{ type: 'rabbitsEscaping', refugeId: def.id, kind: 'stream', n: 2, protected: false }]);
    });

    it('removes escaped rabbits after the escape time without changing the score', () => {
      const { w, rabbits } = bankedWorld();
      drain(w, 5);
      const saved = w.score.saved;
      const score = w.snapshot().score;
      drain(w, steps(FOLLOWER.ESCAPE_DELAY + FOLLOWER.ESCAPE_S) + 5);
      for (const r of rabbits) expect(w.followers.rabbits).not.toContain(r);
      expect(w.score.saved).toBe(saved);
      expect(w.snapshot().score).toBeGreaterThanOrEqual(score);
    });

    it('scores a straggler that reaches a refuge whose rabbits are already escaping exactly once, without recounting them', () => {
      const { w, def, rabbits } = bankedWorld();
      drain(w, steps(FOLLOWER.ESCAPE_DELAY + 0.4));
      expect(rabbits.map((r) => r.state)).toEqual(['escaping', 'escaping']);
      const saved = w.score.saved;
      const straggler = addRabbit(w, def.x0 - 1, 'committed', def.id);
      const events = drain(w, steps(FOLLOWER.ESCAPE_DELAY + 0.6));
      expect(w.score.saved).toBe(saved + 1);
      expect(events.filter((e) => e.type === 'refugeBanked')).toEqual([expect.objectContaining({ refugeId: def.id, n: 1 })]);
      expect(events.filter((e) => e.type === 'rabbitsEscaping')).toEqual([expect.objectContaining({ refugeId: def.id, n: 1 })]);
      expect(straggler.state).toBe('escaping');
      drain(w, steps(FOLLOWER.ESCAPE_S + 1));
      expect(w.score.saved).toBe(saved + 1);
    });

    it('keeps the escape deterministic for the same seed and inputs', () => {
      const a = bankedWorld();
      const b = bankedWorld();
      const ea = drain(a.w, steps(2));
      const eb = drain(b.w, steps(2));
      expect(ea).toEqual(eb);
      expect(a.w.followers.rabbits).toEqual(b.w.followers.rabbits);
    });
  });
});

describe('M4 weather and smoke in the world', () => {
  // Re-pinned on M4.9 (physics pass: faster fox 8.5 m/s, wind curve, backing fire, slope, crown ladder, in-fire heat).
  // Fewer steps to 340 m because the fox is faster. Weather still draws only from its own RNG stream.
  const GOLDEN = [
    { seed: 1, steps: 2013, rng: 3580176378, front: 346 },
    { seed: 7, steps: 1999, rng: 1426488495, front: 288 },
    { seed: 42, steps: 1988, rng: 3953831132, front: 299 },
  ];

  it.for(GOLDEN)('keeps seed $seed identical before 350 m', ({ seed, steps, rng, front }, { skip }) => {
    skip(pendingRepin(`world › GOLDEN seed ${seed}`), 'M13.5 pending re-pin');
    const w = new World({ seed });
    while (w.score.distance < 340 && !w.over && w.time < 400) w.step(RIGHT);
    expect(w.steps).toBe(steps);
    expect(w.rng.state()).toBe(rng);
    expect(w.fire.frontX).toBe(front);
    expect(w.snapshot().windTrend).toBeNull();
  });

  it('feeds the effective wind to the snapshot and announces the shift ahead', () => {
    const w = new World({ seed: 7 });
    const seen: string[] = [];
    while (w.time < 260 && !w.over && !seen.includes('windShift')) {
      w.fox.heat = 0;
      w.step(RIGHT);
      const s = w.snapshot();
      expect(s.wind).toBe(w.wind);
      for (const e of w.drainEvents()) if (e.type === 'windWarning' || e.type === 'windShift') seen.push(e.type);
      if (seen.length === 1) expect(s.windTrend?.phase).toBe('warning');
    }
    expect(seen).toEqual(['windWarning', 'windShift']);
  });

  it('exposes smoke in 0..1 and derives smoky from it', () => {
    const w = new World({ seed: 1 });
    for (let i = 0; i < 600; i++) {
      w.step(NO_INPUT);
      const s = w.snapshot();
      expect(s.smoke).toBeGreaterThanOrEqual(0);
      expect(s.smoke).toBeLessThanOrEqual(1);
      expect(s.smoky).toBe(s.smoke > 0.35);
    }
  });
});

/**
 * Seed-1 journeys moved from the M4.9 E2E specs (m49-physics, m49-embers): the same seed, the same inputs on the
 * same steps (a key the E2E dispatched from its per-step tap reaches the next step's input) and the same thresholds.
 */
describe('M4.9 seed-1 journeys (moved from E2E)', () => {
  const median = (xs: number[]): number => {
    const s = [...xs].sort((a, b) => a - b);
    return s[s.length >> 1] ?? NaN;
  };
  const seed1 = (): World => new World({ seed: 1, completedObjectives: [], feel: true });

  it('a hands-off fox cruises at about 8.5 m/s on flat ground', () => {
    const w = seed1();
    const flat: number[] = [];
    let pv = NaN;
    let pt = NaN;
    while (w.time < 15 && !w.over) {
      w.step(NO_INPUT);
      w.drainEvents();
      const f = w.fox;
      if (Number.isNaN(pt)) {
        pv = f.vx;
        pt = w.time;
        continue;
      }
      const a = (f.vx - pv) / (w.time - pt);
      if (w.time > 2 && f.grounded && !f.inWater && f.dashT === 0 && Math.abs(w.terrain.slopeAt(f.x)) < 0.03 && Math.abs(a) < 1) flat.push(f.vx);
      pv = f.vx;
      pt = w.time;
    }
    expect(w.over).toBeNull();
    expect(flat.length, 'steady flat-ground samples').toBeGreaterThanOrEqual(8);
    const v = median(flat);
    expect(v, 'median cruise speed (m/s), was 7.5 before M4.9').toBeGreaterThan(8.2);
    expect(v).toBeLessThan(8.8);
  });

  it('the fox wades through a stream at under half its running speed, then runs on', () => {
    const w = seed1();
    const land: number[] = [];
    const water: number[] = [];
    let enteredT = -1;
    let x1 = Infinity;
    for (;;) {
      w.step(NO_INPUT);
      w.drainEvents();
      const f = w.fox;
      expect(w.over || w.time > 45, `no stream crossing (x=${f.x.toFixed(1)})`).toBe(false);
      if (f.inWater) {
        if (enteredT < 0) {
          enteredT = w.time;
          let c = Math.floor(f.x);
          while (w.terrain.isWater(c)) c++;
          x1 = c;
        }
        // Skip the entry splash, where the fox is still braking down from its land speed.
        if (w.time - enteredT > 0.25) water.push(f.vx);
      } else if (enteredT < 0 && w.time > 2 && f.grounded) {
        land.push(f.vx);
      }
      if (enteredT >= 0 && f.x > x1 + 3) break;
    }
    expect(water.length, 'samples while wading').toBeGreaterThan(3);
    const vLand = median(land);
    const vWater = median(water);
    expect(vLand, 'median running speed before the stream (m/s)').toBeGreaterThan(7.5);
    expect(vWater, 'median wading speed (m/s), about 0.45 × cruise').toBeLessThan(4.6);
    expect(vWater / vLand).toBeLessThan(0.6);
    // Out of the water it speeds back up.
    const tOut = w.time;
    while (w.fox.vx <= 7 && w.time - tOut < 10 && !w.over) w.step(NO_INPUT);
    expect(w.fox.vx, 'the fox runs on after the stream').toBeGreaterThan(7);
  });

  it('a fox standing in its own backburn takes only light heat and survives it', () => {
    // Hands-off to x 50, then stand still (brake while moving forward, let go once walking back faster than
    // 0.5 m/s). Once still on a column with unburned fuel that isn't burning, grant an ember and press E; if that
    // column turns out unusable, walk on 0.3 s and try again (max 8 tries). From the drop, add up the time spent
    // grounded in backburn flames with no wildfire there and the highest heat meanwhile; stop 1 s after leaving
    // the flames, or 8 s after the drop. Seed 1: the drop lands at x 52.9 and the fox stands 1.95 s in it.
    const w = seed1();
    const usable = (col: number): boolean => {
      if (w.fire.isBurning(col) || w.terrain.isWater(col)) return false;
      for (let l = 0; l < 3; l++) if (w.fire.cellState(col, l) === 0 && w.fire.cellFuel(col, l) > 0) return true;
      return false;
    };
    let held = false;
    let pressE = false;
    let phase: 'run' | 'stand' | 'pressed' | 'walk' | 'burn' = 'run';
    let phaseT = 0;
    let tries = 0;
    let pt = w.time;
    let dropT = -1;
    let dropX = NaN;
    let inBurn = 0;
    let maxHeat = 0;
    let outSince = -1;
    for (;;) {
      w.step(press({ left: held, emberPressed: pressE }));
      w.drainEvents();
      pressE = false;
      const f = w.fox;
      const dt = w.time - pt;
      pt = w.time;
      expect(w.over && phase !== 'burn', `run ended before the backburn (phase ${phase})`).toBeFalsy();
      expect(w.time, `timed out in phase ${phase}`).toBeLessThanOrEqual(40);
      if (phase === 'run') {
        if (f.x >= 50) phase = 'stand';
      } else if (phase === 'walk') {
        held = false;
        if (w.time - phaseT > 0.3) phase = 'stand';
      } else {
        held = f.vx > 0 || (held && f.vx > -0.5);
      }
      if (phase === 'stand' && Math.abs(f.vx) <= 0.5 && f.grounded && usable(Math.floor(f.x))) {
        expect(++tries, 'a usable column to drop on').toBeLessThanOrEqual(8);
        if (!w.embers.carried) w.grantEmber();
        pressE = true;
        phase = 'pressed';
        phaseT = w.time;
      } else if (phase === 'pressed') {
        const bb = w.embers.backburns[0];
        if (bb) {
          phase = 'burn';
          dropT = bb.t;
          dropX = bb.x;
        } else if (w.time - phaseT > 0.2) {
          phase = 'walk';
          phaseT = w.time;
        }
      } else if (phase === 'burn') {
        if (f.grounded && w.fire.burningKindAt(f.x, KIND_BACKBURN) && !w.fire.burningKindAt(f.x, KIND_WILD)) {
          inBurn += dt;
          maxHeat = Math.max(maxHeat, f.heat);
          outSince = -1;
        } else if (outSince < 0) {
          outSince = w.time;
        }
        if (w.over || (inBurn > 0 && outSince >= 0 && w.time - outSince > 1) || w.time - dropT > 8) break;
      }
    }
    expect(Math.abs(w.fox.x - dropX), 'the fox stayed on its backburn (m)').toBeLessThan(2);
    expect(inBurn, 'sim seconds standing in its own backburn flames').toBeGreaterThan(1.5);
    expect(w.over, 'the backburn did not kill it').toBeNull();
    // Wildfire flames alone add 0.4/s on top of the intensity terms; its own backburn adds none.
    expect(maxHeat / inBurn, `heat ${maxHeat.toFixed(3)} over ${inBurn.toFixed(2)} s`).toBeLessThan(0.2);
  });

  it('jumping over a landed drift takes it from the air, beyond the old ±1.2 m reach', () => {
    // From the first cruising step, hold jump; at the top of the leap, lay a drift on the ground 1–2 m ahead whose
    // ground is about 2.2 m under the fox's mouth (inside the 3 m pickup column, outside the old 1.2 m reach).
    // `dy` is drift height minus mouth height (mouth = fox.y + 0.45), read on the pickup step itself.
    const MOUTH = 0.45;
    const w = seed1();
    while (!(w.time > 1 && w.fox.grounded && w.fox.vx > 6)) {
      w.step(NO_INPUT);
      w.drainEvents();
    }
    const t0 = w.time;
    const j0 = w.fox.jumps;
    let pressJump = true;
    let pressedAt = w.time;
    let drift: { x: number; groundY: number } | null = null;
    let dyPlaced = NaN;
    let r: { dyAtPickup: number; grounded: boolean } | null = null;
    while (!r) {
      w.step(press({ jumpHeld: true, jumpPressed: pressJump }));
      w.drainEvents();
      pressJump = false;
      const f = w.fox;
      // If the press landed while the fox was briefly off the ground (crest), press again.
      if (f.jumps === j0 && f.grounded && w.time - pressedAt > 0.3) {
        pressJump = true;
        pressedAt = w.time;
      }
      if (w.embers.carried) {
        expect(drift, 'nothing picked up before the drift was placed').not.toBeNull();
        r = { dyAtPickup: drift!.groundY - (f.y + MOUTH), grounded: f.grounded };
        break;
      }
      if (!drift && f.jumps > j0 && !f.grounded && f.vy <= 0) {
        let best: { x: number; g: number; dy: number } | null = null;
        for (const c of [Math.floor(f.x + 1), Math.floor(f.x + 2)]) {
          if (w.terrain.isWater(c)) continue;
          const x = c + 0.5;
          const g = w.terrain.heightAt(x);
          const dy = g - (f.y + MOUTH);
          if (dy >= -2.9 && dy < -1.5 && (!best || Math.abs(dy + 2.2) < Math.abs(best.dy + 2.2))) best = { x, g, dy };
        }
        expect(best, 'ground 1.5–2.9 m under the mouth at the apex').not.toBeNull();
        const d = { id: w.embers.nextDriftId++, x: best!.x, y: best!.g, groundY: best!.g, landed: true, smolderT: 0, bornT: w.time };
        w.embers.drifts.push(d);
        drift = d;
        dyPlaced = best!.dy;
      }
      expect(w.over === null && w.time - t0 <= 3, `a pickup within 3 s of sim time (placed=${!!drift})`).toBe(true);
    }
    expect(dyPlaced, 'drift placed under the old reach').toBeLessThan(-1.2);
    expect(r.grounded, 'picked up mid-air').toBe(false);
    expect(r.dyAtPickup, 'drift was more than 1.2 m below the mouth at pickup').toBeLessThan(-1.2);
  });
});
