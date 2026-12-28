import { PINE_FIRE } from '../biomes/pine/fire';
import { LAYER } from '../config/rules/engine';
import { FireGrid } from './fire';
import { createRng } from '../kernel/rng';
import { flatTerrain, setColumn } from './testHelpers';
import { trample } from './trample';

function strip(trampled: boolean): FireGrid {
  const t = flatTerrain(3, 400, 0.5, 0.1);
  for (let c = 40; c < 120; c++) setColumn(t, c, { shrub: 0.8 });
  const fire = new FireGrid(t, PINE_FIRE);
  fire.setWindow(-60, 380);
  if (trampled) for (let c = 60; c < 100; c++) trample(fire, c, 0.35);
  return fire;
}

/** Seconds until the fire, lit at 40, reaches column 100. */
function crossTime(fire: FireGrid): number {
  const rng = createRng(9);
  for (let l = 0; l < 2; l++) for (let c = 40; c < 43; c++) fire.ignite(c, l);
  let t = 0;
  while (t < 240 && fire.cellState(100, LAYER.GROUND) === 0) {
    fire.step(1 / 60, 2.5, 1, rng, 0);
    t += 1 / 60;
  }
  return t;
}

describe('trample', () => {
  it('scales unburnt shrub fuel by 0.35 once per column (idempotent)', () => {
    const fire = strip(false);
    expect(trample(fire, 70, 0.35)).toBe(true);
    expect(fire.cellFuel(70, LAYER.SHRUB)).toBeCloseTo(0.28);
    expect(trample(fire, 70, 0.35)).toBe(false);
    expect(fire.cellFuel(70, LAYER.SHRUB)).toBeCloseTo(0.28);
    expect(fire.isTrampled(70)).toBe(true);
  });

  it('skips burning and already-burnt columns', () => {
    const fire = strip(false);
    fire.ignite(70, LAYER.GROUND);
    expect(trample(fire, 70, 0.35)).toBe(false);
    expect(fire.cellFuel(70, LAYER.SHRUB)).toBeCloseTo(0.8);
    expect(fire.isTrampled(70)).toBe(false);
  });

  it('skips water', () => {
    const fire = strip(false);
    setColumn(fire.terrain, 75, { water: true });
    expect(trample(fire, 75, 0.35)).toBe(false);
  });

  it('makes the fire cross a trampled strip measurably slower (same seed and wind)', () => {
    const plain = crossTime(strip(false));
    const flat = crossTime(strip(true));
    expect(plain).toBeLessThan(240);
    expect(flat).toBeGreaterThan(plain * 1.1);
  });
});
