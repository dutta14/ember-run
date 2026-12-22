import { FOLLOWER, SIM, WORLD } from '../config';
import { RIGHT, press, runRefugeScenario } from './testHelpers';
import type { Rabbit } from './followers';
import type { RefugeDef } from './terrain';
import { NO_INPUT, type GameEvent, type Input } from './types';
import { World } from './world';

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

  it.each(GOLDEN)('keeps seed $seed identical before 350 m', ({ seed, steps, rng, front }) => {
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
