import { LAYER, REFUGE } from '../config';
import { FireGrid } from './fire';
import { approachBurnt, createRefuge, isProtectedBy, refugeDanger, stepRefuge } from './refuges';
import { Terrain } from './terrain';
import { runRefugeScenario } from './testHelpers';
import { createRng } from './rng';

const DT = 1 / 60;
const SEED = 1;

describe('refuge resolution with the default seed', () => {
  it('fails when the wildfire reaches a stream with no backburn', () => {
    const r = runRefugeScenario(SEED, null);
    expect(r.sheltered).toBeGreaterThan(0);
    expect(r.state).toBe('failed');
    expect(r.events.find((e) => e.type === 'refugeFailed')).toBeDefined();
  });

  it.each([8, 15, 25])('banks with the protected bonus when a backburn is lit %i m left of the stream', (offset) => {
    const r = runRefugeScenario(SEED, offset);
    expect(r.state).toBe('banked');
    expect(r.protected).toBe(true);
    const banked = r.events.find((e) => e.type === 'refugeBanked');
    expect(banked).toMatchObject({ type: 'refugeBanked', protected: true });
  });
});

describe('refuge resolution across seeds', () => {
  it('usually fails without a backburn and usually banks with one', () => {
    let failed = 0;
    let banked = 0;
    for (let seed = 1; seed <= 12; seed++) {
      if (runRefugeScenario(seed, null).state === 'failed') failed++;
      if (runRefugeScenario(seed, 15).state === 'banked') banked++;
    }
    expect(failed / 12).toBeGreaterThanOrEqual(0.7);
    expect(banked / 12).toBeGreaterThanOrEqual(0.8);
  }, 60_000);
});

describe('refuge rules', () => {
  function setup() {
    const t = new Terrain(1);
    const def = t.refuges[0];
    if (!def) throw new Error('missing refuge');
    const fire = new FireGrid(t);
    fire.setWindow(-60, def.x1 + 40);
    const r = createRefuge(def);
    r.state = 'sheltering';
    return { t, def, fire, r };
  }

  it('does not bank while unburned ground remains in the approach', () => {
    const { fire, r } = setup();
    for (let i = 0; i < 10 * 60; i++) stepRefuge(r, fire, [], 2.5, DT);
    expect(r.state).toBe('sheltering');
  });

  it('banks through the 90-second safety valve if it never got too hot', () => {
    const { fire, r } = setup();
    let outcome = null;
    for (let i = 0; i < (REFUGE.SAFETY_VALVE + 1) * 60 && !outcome; i++) outcome = stepRefuge(r, fire, [], 2.5, DT);
    expect(outcome).toBe('banked');
    expect(r.protected).toBe(false);
  });

  it('fails when wildfire burns hot beside it', () => {
    const { def, fire, r } = setup();
    for (let c = def.x0 - 6; c < def.x0; c++) {
      fire.ignite(c, LAYER.GROUND);
      fire.ignite(c, LAYER.SHRUB);
      fire.ignite(c, LAYER.CANOPY);
    }
    const rng = createRng(1);
    let outcome = null;
    for (let i = 0; i < 5 * 60 && !outcome; i++) {
      fire.step(DT, 2.5, 1, rng, 0);
      outcome = stepRefuge(r, fire, [], 2.5, DT);
    }
    expect(outcome).toBe('failed');
    expect(refugeDanger(r)).toBe(0);
  });

  it('reports rising danger while it is getting hot', () => {
    const { def, fire, r } = setup();
    for (let c = def.x0 - 3; c < def.x0; c++) fire.ignite(c, LAYER.CANOPY);
    fire.step(DT, 2.5, 1, createRng(1), 0);
    stepRefuge(r, fire, [], 2.5, DT);
    expect(refugeDanger(r)).toBeGreaterThan(0);
  });

  it('counts as protected only for a backburn within 30 m left of the stream', () => {
    const { def } = setup();
    expect(isProtectedBy(def, [{ x: def.x0 - 10, t: 0 }])).toBe(true);
    expect(isProtectedBy(def, [{ x: def.x0 - 31, t: 0 }])).toBe(false);
    expect(isProtectedBy(def, [{ x: def.x1 + 5, t: 0 }])).toBe(false);
  });

  it('sees the approach as burnt only when no ground fuel is left in it', () => {
    const { def, fire } = setup();
    expect(approachBurnt(def, fire)).toBe(false);
  });

  it('banks about a second after sheltering when the approach had already burnt out', () => {
    const t = new Terrain(1);
    const def = t.refuges[0];
    if (!def) throw new Error('missing refuge');
    for (let c = def.x0 - REFUGE.APPROACH; c < def.x0; c++) t.groundFuel[t.idx(c)] = 0;
    const fire = new FireGrid(t);
    fire.setWindow(-60, def.x1 + 40);
    const r = createRefuge(def);
    r.state = 'sheltering';
    let steps = 0;
    let outcome = null;
    while (!outcome && steps < 5 * 60) {
      outcome = stepRefuge(r, fire, [], 2.5, DT);
      steps++;
    }
    expect(outcome).toBe('banked');
    expect(steps * DT).toBeLessThanOrEqual(REFUGE.CLEAR_TIME + 0.1);
  });

  it('does not bank when only a spot fire right of the refuge has burnt', () => {
    const { def, fire, r } = setup();
    for (let c = def.x1 + 15; c < def.x1 + 20; c++) fire.ignite(c, LAYER.GROUND);
    const rng = createRng(1);
    for (let i = 0; i < 20 * 60; i++) {
      fire.step(DT, 2.5, 1, rng, 0);
      stepRefuge(r, fire, [], 2.5, DT);
    }
    expect(r.state).toBe('sheltering');
  });

  it('does not use the 90-second safety valve once the refuge has been too hot', () => {
    const { fire, r } = setup();
    r.peakExposure = REFUGE.FAIL_EXPOSURE + 0.1;
    for (let i = 0; i < (REFUGE.SAFETY_VALVE + 5) * 60; i++) stepRefuge(r, fire, [], 2.5, DT);
    expect(r.state).toBe('sheltering');
  });
});
