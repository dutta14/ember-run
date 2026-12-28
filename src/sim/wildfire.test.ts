import { PINE_FIRE } from '../biomes/pine/fire';
import { REFUGE } from '../config/rules/animals';
import { SIM } from '../config/rules/engine';
import { DIRECTOR } from '../config/rules/fire';
import { Autopilot, type AutopilotPlan } from '../game/autopilot';
import { createDirector, stepDirector } from './director';
import { createEmbers } from './embers';
import { CELL_BURNT, FireGrid } from './fire';
import { createRefuge, fireHeld, stepRefuge } from './refuges';
import { createRng } from '../kernel/rng';
import type { RefugeDef } from './terrain';
import { flatTerrain, setColumn } from './testHelpers';
import { World } from './world';

const DT = SIM.DT;

/** D7: the wildfire never stops. Max seconds it may be out before the director relights it. */
const MAX_EXTINCT_S = DIRECTOR.REIGNITE_AFTER + DIRECTOR.RUBBER_BAND_COOLDOWN + REFUGE.CLEAR_TIME;
/** With no rabbits sheltering, the front may trail the fox past the rubber band only briefly. */
const TRAIL_LIMIT_M = DIRECTOR.RUBBER_BAND_GAP + 10;
const MAX_TRAIL_S = DIRECTOR.RUBBER_BAND_COOLDOWN + 1;

interface RunTrace {
  maxExtinct: number;
  maxTrail: number;
  resolved: string;
  nonFiniteGap: boolean;
  /** The run ended (fox caught) before `seconds`; a refuge can't resolve after the run is over. */
  endedEarly: boolean;
}

function play(seed: number, plan: AutopilotPlan, seconds: number): RunTrace {
  const w = new World({ seed });
  const pilot = new Autopilot(plan);
  let extinct = 0;
  let maxExtinct = 0;
  let trail = 0;
  let maxTrail = 0;
  let nonFiniteGap = false;
  while (w.time < seconds && !w.over) {
    w.step(pilot.next(w));
    w.drainEvents();
    extinct = w.fire.burningCount === 0 ? extinct + DT : 0;
    maxExtinct = Math.max(maxExtinct, extinct);
    const sheltering = w.leftmostShelterX0() !== null;
    const gap = w.snapshot().fireGap;
    if (!Number.isFinite(gap)) nonFiniteGap = true;
    trail = !sheltering && gap > TRAIL_LIMIT_M ? trail + DT : 0;
    maxTrail = Math.max(maxTrail, trail);
  }
  return { maxExtinct, maxTrail, resolved: w.refuges.get(plan.refuge)?.state ?? 'none', nonFiniteGap, endedEarly: w.over !== null && w.time < seconds };
}

describe('the wildfire never stops (D7)', () => {
  it('relights within seconds when a backburn gap starves it while rabbits shelter (owner repro: seed 22)', () => {
    // Seed 22, backburn 3 m before stream 1, then run on: the wildfire died at the gap with the
    // approach still unburned and nothing left to burn left of x0 − 40. It used to stay out for
    // ~47 s (until the 90-s valve); after a close call the valve never fired and it never came back.
    const w = new World({ seed: 22 });
    const pilot = new Autopilot({ refuge: 0, backburnOffset: 3, mode: 'runOn', holdS: 1 });
    let extinct = 0;
    let maxExtinct = 0;
    while (w.time < 60 && !w.over) {
      w.step(pilot.next(w));
      w.drainEvents();
      extinct = w.fire.burningCount === 0 ? extinct + DT : 0;
      maxExtinct = Math.max(maxExtinct, extinct);
    }
    expect(maxExtinct).toBeLessThanOrEqual(MAX_EXTINCT_S);
    expect(w.refuges.get(0)?.state).toBe('banked');
    expect(w.refuges.get(0)?.protected).toBe(true);
    expect(w.fox.x - w.fire.frontX).toBeLessThan(TRAIL_LIMIT_M);
  });

  it('holds across 40 seeds × 3 minutes of scripted play, with and without backburns right before streams', () => {
    const offsets: (number | null)[] = [null, 3, 8, 15, 25];
    const failures: string[] = [];
    for (let seed = 1; seed <= 40; seed++) {
      const plan: AutopilotPlan = {
        refuge: seed % 2,
        // Rotation puts seed 22 on the owner-bug plan (3 m backburn, refuge 0, run on).
        backburnOffset: offsets[(seed + 4) % offsets.length] ?? null,
        mode: seed % 3 === 0 ? 'stay' : 'runOn',
        holdS: 1,
      };
      const r = play(seed, plan, 180);
      if (r.maxExtinct > MAX_EXTINCT_S) failures.push(`seed ${seed}: out for ${r.maxExtinct.toFixed(1)} s`);
      if (r.maxTrail > MAX_TRAIL_S) failures.push(`seed ${seed}: trailed > ${TRAIL_LIMIT_M} m for ${r.maxTrail.toFixed(1)} s`);
      if (r.resolved === 'sheltering' && !r.endedEarly) failures.push(`seed ${seed}: refuge never resolved`);
      if (r.nonFiniteGap) failures.push(`seed ${seed}: fireGap not finite`);
    }
    expect(failures).toEqual([]);
  }, 240_000);
});

describe('a sheltering refuge always resolves', () => {
  it('banks within SAFETY_VALVE when the fire is held off after a close call, and the fire then catches up with the fox', () => {
    const w = new World({ seed: 3 });
    const pilot = new Autopilot({ refuge: 0, backburnOffset: null, mode: 'runOn', holdS: 1 });
    const r = w.refuges.get(0);
    if (!r) throw new Error('missing refuge');
    let cut = false;
    while (w.time < 200 && !w.over && r.state !== 'banked' && r.state !== 'failed') {
      w.step(pilot.next(w));
      w.drainEvents();
      if (!cut && r.state === 'sheltering') {
        // A fuel-free cut left of the approach keeps the wildfire off, and the refuge had a brief
        // close call earlier (the owner's run): the old valve then never fired.
        cut = true;
        r.peakExposure = REFUGE.FAIL_EXPOSURE + 0.1;
        for (let c = r.def.x0 - REFUGE.APPROACH - 6; c <= r.def.x0 - REFUGE.APPROACH; c++) for (let l = 0; l < 3; l++) w.fire.fuel[(c - w.fire.minCol) * 3 + l] = 0;
      }
    }
    expect(cut).toBe(true);
    expect(r.state).toBe('banked');
    expect(r.shelterT).toBeLessThanOrEqual(REFUGE.SAFETY_VALVE + 0.1);
    expect(w.fox.x).toBeGreaterThan(r.def.x1);
    // Run on far ahead: the wildfire is back on the fox's heels.
    while (w.fox.x < r.def.x1 + 300 && !w.over) {
      w.step(pilot.next(w));
      w.drainEvents();
    }
    expect(w.fire.burningCount).toBeGreaterThan(0);
    expect(w.fox.x - w.fire.frontX).toBeLessThan(TRAIL_LIMIT_M);
  });
});

describe('director and refuge with a burnt band left of a sheltering refuge', () => {
  /** Flat strip, refuge water at [200, 206), everything in [−60, 160] burnt. */
  function setup() {
    const terrain = flatTerrain(1, 500);
    for (let c = 200; c < 206; c++) setColumn(terrain, c, { water: true, ground: 0 });
    const def: RefugeDef = { id: 0, kind: 'stream', x0: 200, x1: 206, bedY: -1.2, waterY: -0.65 };
    terrain.refuges.push(def);
    const fire = new FireGrid(terrain, PINE_FIRE);
    fire.setWindow(-60, 480);
    for (let c = -60; c <= 160; c++) for (let l = 0; l < 3; l++) fire.state[(c - fire.minCol) * 3 + l] = CELL_BURNT;
    const rng = createRng(3);
    const d = createDirector(150, rng);
    const r = createRefuge(def);
    r.state = 'sheltering';
    return { terrain, fire, rng, d, def, r, embers: createEmbers() };
  }

  it('the old 30-m fuel search found nothing; the director never relights inside the approach', () => {
    const { terrain, fire, rng, d, embers } = setup();
    fire.step(DT, 2.5, 1, rng, 0);
    for (let i = 0; i < 10 * 60; i++) {
      stepDirector(d, { foxX: 400, fire, terrain, embers, rng, time: i * DT, dt: DT, leftmostShelterX0: 200 });
      fire.step(DT, 2.5, 1, rng, 0);
    }
    for (let c = 161; c < 206; c++) expect(fire.isBurning(c)).toBe(false);
  });

  it('banks the refuge once the fire can no longer reach its approach', () => {
    const { fire, rng, def, r } = setup();
    fire.step(DT, 2.5, 1, rng, 0);
    expect(fireHeld(def, fire)).toBe(true);
    let outcome = null;
    for (let i = 0; i < 2 * 60 && !outcome; i++) outcome = stepRefuge(r, fire, [], 2.5, DT);
    expect(outcome).toBe('banked');
  });

  it('does not bank while unburned ground left of the approach can still carry the fire in', () => {
    const { fire, rng, def, r } = setup();
    fire.state[(120 - fire.minCol) * 3] = 0;
    fire.step(DT, 2.5, 1, rng, 0);
    expect(fireHeld(def, fire)).toBe(false);
    for (let i = 0; i < 5 * 60; i++) stepRefuge(r, fire, [], 2.5, DT);
    expect(r.state).toBe('sheltering');
  });

  it('relights fuel anywhere in the simulated window left of the cap, not just within 30 m', () => {
    const { terrain, fire, rng, d, embers } = setup();
    fire.state[(100 - fire.minCol) * 3] = 0;
    fire.step(DT, 2.5, 1, rng, 0);
    stepDirector(d, { foxX: 400, fire, terrain, embers, rng, time: 0, dt: DT, leftmostShelterX0: 200 });
    expect(fire.isBurning(100)).toBe(true);
  });

  it('never relights left of the simulated window, where the fire would never be stepped', () => {
    const { terrain, fire, rng, d, embers } = setup();
    fire.state[(100 - fire.minCol) * 3] = 0;
    fire.setWindow(140, 480);
    fire.step(DT, 2.5, 1, rng, 0);
    stepDirector(d, { foxX: 400, fire, terrain, embers, rng, time: 0, dt: DT, leftmostShelterX0: 200 });
    expect(fire.isBurning(100)).toBe(false);
  });
});
