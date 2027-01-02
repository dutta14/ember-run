import { PINE_FIRE } from '../biomes/pine/fire';
import { LAYER } from '../config/rules/engine';
import { DIRECTOR } from '../config/rules/fire';
import { capIgnitionX, createDirector, stepDirector, updatePressure } from './director';
import { createEmbers } from './embers';
import { FireGrid } from './fire';
import { createRng } from '../kernel/rng';
import { flatTerrain } from './testHelpers';
import { pendingRepin } from './pendingRepin.fixture';

const DT = 1 / 60;

function setup() {
  const terrain = flatTerrain(1, 500);
  const fire = new FireGrid(terrain, PINE_FIRE);
  fire.setWindow(-60, 480);
  const rng = createRng(3);
  const d = createDirector(0, rng);
  return { terrain, fire, rng, d, embers: createEmbers() };
}

describe('director', () => {
  it.skipIf(pendingRepin('director › spotScale at 1000 m'))('raises wind and spotting and dries fuel as distance grows, within caps', () => {
    const d = createDirector(0, createRng(1));
    updatePressure(d, 0, 1);
    expect(d.wind).toBe(DIRECTOR.WIND_START);
    expect(d.spotScale).toBe(0);
    updatePressure(d, 1000, 1);
    expect(d.wind).toBeGreaterThan(DIRECTOR.WIND_START);
    expect(d.spotScale).toBeGreaterThan(1);
    expect(d.dryness).toBeLessThan(1);
    updatePressure(d, 100_000, 1);
    expect(d.wind).toBe(DIRECTOR.WIND_MAX);
    expect(d.dryness).toBe(DIRECTOR.DRYNESS_MIN);
  });

  it('rubber-bands the fire to just behind a fox that has pulled far ahead', () => {
    const { terrain, fire, rng, d, embers } = setup();
    fire.ignite(0, LAYER.GROUND);
    fire.step(DT, 2.5, 1, rng, 0);
    stepDirector(d, { foxX: 200, fire, terrain, embers, rng, time: 0, dt: DT, leftmostShelterX0: null });
    expect(d.rubberBands).toBe(1);
    expect(fire.isBurning(200 - DIRECTOR.RUBBER_BAND_BEHIND)).toBe(true);
  });

  it('never rubber-bands past 40 m left of a sheltering refuge', () => {
    const { terrain, fire, rng, d, embers } = setup();
    fire.ignite(0, LAYER.GROUND);
    fire.step(DT, 2.5, 1, rng, 0);
    stepDirector(d, { foxX: 300, fire, terrain, embers, rng, time: 0, dt: DT, leftmostShelterX0: 200 });
    for (let c = 161; c < 300; c++) expect(fire.isBurning(c)).toBe(false);
    expect(fire.isBurning(160)).toBe(true);
    expect(capIgnitionX(250, 200)).toBe(160);
    expect(capIgnitionX(120, 200)).toBe(120);
    expect(capIgnitionX(250, null)).toBe(250);
  });

  it('never rubber-bands into the approach of a sheltering refuge, even when everything left of it has burnt', () => {
    const { terrain, fire, rng, d, embers } = setup();
    for (let c = -60; c <= 160; c++) fire.fuel[(c - fire.minCol) * 3] = 0;
    fire.step(DT, 2.5, 1, rng, 0);
    stepDirector(d, { foxX: 300, fire, terrain, embers, rng, time: 0, dt: DT, leftmostShelterX0: 200 });
    for (let c = 161; c < 300; c++) expect(fire.isBurning(c)).toBe(false);
  });

  it('re-ignites no closer than 40 m left of a sheltering refuge after the fire burns out', () => {
    const { terrain, fire, rng, embers } = setup();
    const d = createDirector(150, rng);
    for (let c = -60; c <= 160; c++) fire.fuel[(c - fire.minCol) * 3] = 0;
    fire.step(DT, 2.5, 1, rng, 0);
    for (let i = 0; i < (DIRECTOR.REIGNITE_AFTER + 0.5) * 60; i++) {
      stepDirector(d, { foxX: 210, fire, terrain, embers, rng, time: i * DT, dt: DT, leftmostShelterX0: 200 });
    }
    for (let c = 161; c < 300; c++) expect(fire.isBurning(c)).toBe(false);
  });

  it('waits for the cooldown before rubber-banding again', () => {
    const { terrain, fire, rng, d, embers } = setup();
    fire.ignite(0, LAYER.GROUND);
    fire.step(DT, 2.5, 1, rng, 0);
    const ctx = { foxX: 300, fire, terrain, embers, rng, time: 0, dt: DT, leftmostShelterX0: null };
    stepDirector(d, ctx);
    stepDirector(d, { ...ctx, foxX: 400 });
    expect(d.rubberBands).toBe(1);
  });

  it('spawns ember drifts ahead of the fox every few seconds', () => {
    const { terrain, fire, rng, d, embers } = setup();
    for (let i = 0; i < 12 * 60; i++) {
      stepDirector(d, { foxX: 50, fire, terrain, embers, rng, time: i * DT, dt: DT, leftmostShelterX0: null });
      d.rubberCooldown = 99;
    }
    expect(embers.drifts.length).toBeGreaterThan(0);
    for (const drift of embers.drifts) expect(drift.x).toBeGreaterThan(50);
  });
});
