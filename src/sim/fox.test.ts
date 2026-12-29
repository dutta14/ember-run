import { PINE_FIRE } from '../biomes/pine/fire';
import { LAYER } from '../config/rules/engine';
import { FOX } from '../config/rules/fox';
import { FireGrid, KIND_BACKBURN } from './fire';
import { createFox, exposeFox } from './fox';
import { createRng } from '../kernel/rng';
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
    for (let i = 0; i < 60; i++) exposeFox(fox, t, fire, 2.5, DT, [], 0);
    const hot = fox.heat;
    expect(hot).toBeGreaterThan(0.05);
    const far = createFox(t, 200);
    far.heat = 0.5;
    for (let i = 0; i < 60; i++) exposeFox(far, t, fire, 2.5, DT, [], 0);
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
    exposeFox(fox, t, fire, 2.5, DT, events, 0);
    expect(events).toContainEqual({ type: 'soaked' });
    expect(fox.inWater).toBe(true);
    for (let i = 0; i < 60; i++) exposeFox(fox, t, fire, 2.5, DT, events, 0);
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
    exposeFox(fox, t, fire, 0, DT, [], 0);
    const exposure = fire.exposureAt(fox.x, FOX.HEAT_RADIUS, 0);
    const cool = exposure < FOX.COOL_EXPOSURE ? FOX.HEAT_COOL : 0;
    const terms = (exposure * FOX.HEAT_GAIN + fire.intensityAt(fox.x) * FOX.IN_FIRE_HEAT - cool) * DT;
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
    for (let i = 0; i < 30; i++) exposeFox(fox, t, fire, 2.5, DT, events, 0);
    expect(events.filter((e) => e.type === 'heatWarning')).toHaveLength(1);
  });

  it('awards a close call after surviving very high heat', () => {
    const t = flatTerrain();
    const fire = new FireGrid(t, PINE_FIRE);
    fire.setWindow(-60, 300);
    const fox = createFox(t, 200);
    fox.heat = 0.9;
    const events: GameEvent[] = [];
    exposeFox(fox, t, fire, 2.5, DT, events, 0);
    fox.heat = 0.45;
    exposeFox(fox, t, fire, 2.5, DT, events, 0);
    expect(events.find((e) => e.type === 'closeCall')).toBeDefined();
  });
});
