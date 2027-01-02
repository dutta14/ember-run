import { PINE_FIRE } from '../biomes/pine/fire';
import { LAYER } from '../config/rules/engine';
import { FOX } from '../config/rules/fox';
import { wildFrontX } from './burnKind';
import { FireGrid, KIND_BACKBURN } from './fire';
import { createFox, exposeFox, preHeat } from './fox';
import { createRng } from '../kernel/rng';
import { inShelter } from './refugeKinds';
import { World } from './world';
import { flatTerrain, pineTerrain } from './testHelpers';
import type { GameEvent } from './types';

const DT = 1 / 60;

describe('fox exposure', () => {
  it('heats up beside flames and cools down away from them', () => {
    const t = flatTerrain();
    const fire = new FireGrid(t, PINE_FIRE);
    fire.setWindow(-60, 300);
    for (let c = 18; c < 22; c++) fire.ignite(c, LAYER.GROUND);
    fire.step(DT, 2.5, 1, createRng(1), 0);
    const fox = createFox(t, 23);
    for (let i = 0; i < 60; i++) exposeFox(fox, t, fire, 2.5, DT, [], 0, wildFrontX(fire), false);
    const hot = fox.heat;
    expect(hot).toBeGreaterThan(0.05);
    const far = createFox(t, 200);
    far.heat = 0.5;
    for (let i = 0; i < 60; i++) exposeFox(far, t, fire, 2.5, DT, [], 0, wildFrontX(fire), false);
    expect(far.heat).toBeLessThan(0.5);
  });

  it('is soaked in stream water and takes no heat while soaked', () => {
    const t = pineTerrain(1);
    const r = t.refuges[0];
    if (!r) throw new Error('missing refuge');
    const fire = new FireGrid(t, PINE_FIRE);
    fire.setWindow(-60, r.x1 + 20);
    for (let c = r.x0 - 4; c < r.x0; c++) {
      fire.ignite(c, LAYER.GROUND);
      fire.ignite(c, LAYER.CANOPY);
    }
    fire.step(DT, 2.5, 1, createRng(1), 0);
    const fox = createFox(t, r.x0 + 1);
    fox.y = r.waterY;
    const events: GameEvent[] = [];
    exposeFox(fox, t, fire, 2.5, DT, events, 0, wildFrontX(fire), false);
    expect(events).toContainEqual({ type: 'soaked' });
    expect(fox.inWater).toBe(true);
    for (let i = 0; i < 60; i++) exposeFox(fox, t, fire, 2.5, DT, events, 0, wildFrontX(fire), false);
    expect(fox.heat).toBe(0);
    expect(fox.soakT).toBe(FOX.SOAK_TIME);
  });

  /** Heat gained in one tick (from 0.5) by a fox at x 50.5 over a burning ground cell (col 50), and the gain without the base. */
  function inFireGain(opts: { airborne: boolean; backburn?: boolean }): { gain: number; terms: number } {
    const t = flatTerrain();
    const fire = new FireGrid(t, PINE_FIRE);
    fire.setWindow(-60, 300);
    fire.ignite(50, LAYER.GROUND, opts.backburn ? KIND_BACKBURN : undefined);
    fire.step(DT, 0, 1, createRng(1), 0);
    const fox = createFox(t, 50.5);
    fox.heat = 0.5;
    if (opts.airborne) {
      // A tap jump: 0.3 m up, well inside the 1.2 m "near the ground" band where the intensity term still applies.
      fox.grounded = false;
      fox.y += 0.3;
    }
    exposeFox(fox, t, fire, 0, DT, [], 0, wildFrontX(fire), false);
    const exposure = fire.exposureAt(fox.x, FOX.HEAT_RADIUS, 0);
    const cool = exposure < FOX.COOL_EXPOSURE ? FOX.HEAT_COOL : 0;
    const pre = preHeat(fox.x - wildFrontX(fire));
    const terms = (exposure * FOX.HEAT_GAIN + fire.intensityAt(fox.x) * FOX.IN_FIRE_HEAT + pre - cool) * DT;
    return { gain: fox.heat - 0.5, terms };
  }

  it('adds the wildfire in-flames base heat to a grounded fox', () => {
    const { gain, terms } = inFireGain({ airborne: false });
    expect(gain).toBeCloseTo(terms + FOX.IN_FIRE_BASE.WILD * DT, 6);
  });

  it('takes no in-flames base heat during a tap jump over a burning cell', () => {
    const { gain, terms } = inFireGain({ airborne: true });
    expect(gain).toBeCloseTo(terms, 6);
  });

  it('takes no in-flames base heat standing in its own backburn', () => {
    const { gain, terms } = inFireGain({ airborne: false, backburn: true });
    expect(gain).toBeCloseTo(terms, 6);
    expect(gain / DT).toBeLessThan(0.1);
  });

  it('warns once when heat crosses the warning line', () => {
    const t = flatTerrain();
    const fire = new FireGrid(t, PINE_FIRE);
    fire.setWindow(-60, 300);
    for (let c = 18; c < 24; c++) fire.ignite(c, LAYER.GROUND);
    fire.step(DT, 2.5, 1, createRng(1), 0);
    const fox = createFox(t, 21);
    fox.heat = FOX.HEAT_WARN - 0.01;
    const events: GameEvent[] = [];
    for (let i = 0; i < 30; i++) exposeFox(fox, t, fire, 2.5, DT, events, 0, wildFrontX(fire), false);
    expect(events.filter((e) => e.type === 'heatWarning')).toHaveLength(1);
  });

  it('awards a close call after surviving very high heat', () => {
    const t = flatTerrain();
    const fire = new FireGrid(t, PINE_FIRE);
    fire.setWindow(-60, 300);
    const fox = createFox(t, 200);
    fox.heat = 0.9;
    const events: GameEvent[] = [];
    exposeFox(fox, t, fire, 2.5, DT, events, 0, wildFrontX(fire), false);
    fox.heat = 0.45;
    exposeFox(fox, t, fire, 2.5, DT, events, 0, wildFrontX(fire), false);
    expect(events.find((e) => e.type === 'closeCall')).toBeDefined();
  });
});

describe('radiant pre-heat (M13.5 decision 36)', () => {
  /** A wildfire head at col 50 (`wildFrontX` 50) on flat ground, and a fox `gap` m ahead of it. */
  function nearHead(gap: number) {
    const t = flatTerrain();
    const fire = new FireGrid(t, PINE_FIRE);
    fire.setWindow(-60, 300);
    fire.ignite(50, LAYER.GROUND);
    fire.step(DT, 0, 1, createRng(1), 0);
    const fox = createFox(t, 50 + gap);
    return { t, fire, fox };
  }

  it('adds nothing at or beyond the range, or with the head level with or past the fox', () => {
    expect(preHeat(FOX.PRE_HEAT_RANGE)).toBe(0);
    expect(preHeat(FOX.PRE_HEAT_RANGE + 10)).toBe(0);
    expect(preHeat(-0.5)).toBe(0);
    expect(preHeat(-Infinity)).toBe(0);
    expect(preHeat(Infinity)).toBe(0);
    const { t, fire, fox } = nearHead(FOX.PRE_HEAT_RANGE + 1);
    expect(fire.exposureAt(fox.x, FOX.HEAT_RADIUS, 0)).toBeLessThan(FOX.COOL_EXPOSURE);
    for (let i = 0; i < 60; i++) exposeFox(fox, t, fire, 0, DT, [], 0, wildFrontX(fire), false);
    expect(fox.heat).toBe(0);
  });

  it('rises steadily as the head closes in, to the full gain at contact', () => {
    let prev = 0;
    for (let gap = FOX.PRE_HEAT_RANGE - 0.5; gap >= 0; gap -= 0.5) {
      const r = preHeat(gap);
      expect(r).toBeGreaterThan(prev);
      prev = r;
    }
    expect(preHeat(0)).toBe(FOX.PRE_HEAT_GAIN);
  });

  it('warms a fox standing inside the range but never lifts it past the ceiling on its own', () => {
    const { t, fire, fox } = nearHead(FOX.HEAT_RADIUS + 2);
    expect(fire.exposureAt(fox.x, FOX.HEAT_RADIUS, 0)).toBeLessThan(FOX.COOL_EXPOSURE);
    const events: GameEvent[] = [];
    for (let i = 0; i < 60 * 30; i++) exposeFox(fox, t, fire, 0, DT, events, 0, 50, false);
    // Held at the ceiling, less one tick of the normal cooling (the exposure there is below COOL_EXPOSURE).
    expect(fox.heat).toBeCloseTo(FOX.PRE_HEAT_CEIL - FOX.HEAT_COOL * DT, 9);
    expect(fox.heat).toBeGreaterThanOrEqual(FOX.HEAT_WARN);
    expect(events.filter((e) => e.type === 'heatWarning')).toHaveLength(1);
  });

  it('cools a fox that pulls away out of range', () => {
    const { t, fire, fox } = nearHead(FOX.HEAT_RADIUS + 2);
    for (let i = 0; i < 60 * 5; i++) exposeFox(fox, t, fire, 0, DT, [], 0, 50, false);
    const hot = fox.heat;
    expect(hot).toBeGreaterThanOrEqual(FOX.HEAT_WARN);
    fox.x = 50 + FOX.PRE_HEAT_RANGE + 5;
    for (let i = 0; i < 60; i++) exposeFox(fox, t, fire, 0, DT, [], 0, 50, false);
    expect(fox.heat).toBeCloseTo(hot - FOX.HEAT_COOL, 6);
  });

  it('takes no pre-heat while soaked', () => {
    const { t, fire, fox } = nearHead(FOX.HEAT_RADIUS + 2);
    fox.soakT = FOX.SOAK_TIME;
    exposeFox(fox, t, fire, 0, DT, [], 0, 50, false);
    expect(fox.heat).toBe(0);
  });

  it('takes no pre-heat while sheltered in a refuge, and the same fox in the open does (decision 41)', () => {
    const gap = FOX.PRE_HEAT_RANGE / 2;
    const covered = nearHead(gap);
    const open = nearHead(gap);
    for (let i = 0; i < 30; i++) {
      exposeFox(covered.fox, covered.t, covered.fire, 0, DT, [], 0, 50, true);
      exposeFox(open.fox, open.t, open.fire, 0, DT, [], 0, 50, false);
    }
    expect(covered.fox.heat).toBe(0);
    expect(open.fox.heat).toBeGreaterThan(0.3);
  });

  it('counts a fox in a rock’s crack mouth as sheltered, and not one at the outcrop’s near end or once the rock fails', () => {
    const w = new World({ seed: 6 });
    w.terrain.ensure(1200);
    w.refuges.sync(w.terrain);
    const rock = w.refuges.all().find((r) => r.def.kind === 'rock');
    if (rock?.def.kind !== 'rock') throw new Error('no rock on seed 6');
    const mouth = (rock.def.shelter.x0 + rock.def.shelter.x1) / 2;
    expect(inShelter(w.refuges, mouth)).toBe(true);
    expect(inShelter(w.refuges, rock.def.x0)).toBe(false);
    rock.state = 'failed';
    expect(inShelter(w.refuges, mouth)).toBe(false);
  });

  it('is deterministic: the same gaps give the same heat, tick for tick', () => {
    const trace = () => {
      const { t, fire, fox } = nearHead(FOX.PRE_HEAT_RANGE);
      const out: number[] = [];
      for (let i = 0; i < 240; i++) {
        fox.x = 50 + FOX.PRE_HEAT_RANGE * (1 - i / 240);
        exposeFox(fox, t, fire, 0, DT, [], 0, 50, false);
        out.push(fox.heat);
      }
      return out;
    };
    expect(trace()).toEqual(trace());
  });
});
