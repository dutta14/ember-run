import { PINE_FIRE } from '../biomes/pine/fire';
import { SIM } from '../config/rules/engine';
import { SMOKE } from '../config/rules/fire';
import { FireGrid } from './fire';
import { createSmoke, sampleSmoke, stepSmoke } from './smoke';
import { flatTerrain } from './testHelpers';
import { NEUTRAL_EFFECT } from './weather';

const DT = SIM.DT;

/** A flat strip with `cols` burning columns (all layers) between a and b. */
function burning(a: number, b: number): FireGrid {
  const t = flatTerrain(3, 300);
  const fire = new FireGrid(t, PINE_FIRE);
  for (let c = a; c <= b; c++) {
    fire.ignite(c, 0);
    fire.ignite(c, 1);
  }
  fire.setWindow(t.minCol, 200);
  return fire;
}

describe('sampleSmoke', () => {
  it('is 0 with nothing burning', () => {
    expect(sampleSmoke(new FireGrid(flatTerrain(3, 300), PINE_FIRE), 50, 3)).toBe(0);
  });

  it('stays within 0..1 even inside a huge fire', () => {
    const fire = burning(0, 150);
    fire.colIntensity.fill(50);
    const s = sampleSmoke(fire, 75, 6);
    expect(s).toBeGreaterThan(0.99);
    expect(s).toBeLessThanOrEqual(1);
  });

  it('counts upwind fire far more than downwind fire', () => {
    const fire = burning(0, 0);
    fire.colIntensity.fill(0);
    fire.colIntensity[40 - fire.minCol] = 2;
    const fromUpwind = sampleSmoke(fire, 50, 3); // fire at x 40, wind blowing +x toward the fox
    const fromDownwind = sampleSmoke(fire, 30, 3); // fox at 30, the same fire 10 m downwind
    expect(fromUpwind).toBeGreaterThan(fromDownwind * 3);
  });

  it('ignores fire beyond the 40 m radius', () => {
    const fire = burning(0, 0);
    fire.colIntensity.fill(0);
    fire.colIntensity[10 - fire.minCol] = 5;
    expect(sampleSmoke(fire, 10 + SMOKE.RADIUS + 2, 3)).toBe(0);
  });

  it('is thinner in a lull than in a gust (smoke rises instead of blowing over)', () => {
    const fire = burning(0, 0);
    fire.colIntensity.fill(0);
    for (let c = 30; c < 45; c++) fire.colIntensity[c - fire.minCol] = 1.5;
    expect(sampleSmoke(fire, 50, 0.9)).toBeLessThan(sampleSmoke(fire, 50, 5));
  });
});

describe('stepSmoke', () => {
  function steadyFire(): FireGrid {
    const fire = burning(0, 0);
    fire.colIntensity.fill(0);
    for (let c = 30; c < 48; c++) fire.colIntensity[c - fire.minCol] = 3;
    return fire;
  }

  it('eases toward the sample with τ 1.5 s', () => {
    const fire = steadyFire();
    const target = sampleSmoke(fire, 50, 3);
    const s = createSmoke();
    for (let i = 0; i < Math.round(SMOKE.TAU_S / DT); i++) stepSmoke(s, fire, 50, 3, NEUTRAL_EFFECT, DT);
    expect(s.value).toBeCloseTo(target * (1 - Math.exp(-1)), 2);
    for (let i = 0; i < Math.round((6 * SMOKE.TAU_S) / DT); i++) stepSmoke(s, fire, 50, 3, NEUTRAL_EFFECT, DT);
    expect(s.value).toBeCloseTo(target, 2);
  });

  it('never jumps more than dt/τ of the gap in one step', () => {
    const fire = steadyFire();
    const s = createSmoke();
    const v = stepSmoke(s, fire, 50, 3, NEUTRAL_EFFECT, DT);
    expect(v).toBeLessThanOrEqual(sampleSmoke(fire, 50, 3) * (DT / SMOKE.TAU_S) + 1e-9);
  });
});

describe('weather visibility', () => {
  it('floors the veil with a weather haze without making the fox smoky', () => {
    const s = createSmoke();
    stepSmoke(s, new FireGrid(flatTerrain(1, 200), PINE_FIRE), 50, 3, { wind: 1, visibility: 0.6 }, DT);
    expect(s.veil).toBe(0.6);
    expect(s.value).toBe(0);
  });
});
