import { PINE_FIRE } from '../biomes/pine/fire';
import { PINE_GAMEPLAY } from '../biomes/pine/gameplay';
import { LAYERS } from '../config/rules/engine';
import { DIRECTOR, FIRE } from '../config/rules/fire';
import { FOX, MOVE } from '../config/rules/fox';
import { CELL_UNBURNED, FireGrid, KIND_BACKBURN, KIND_WILD, type FireKind } from './fire';
import { backingRos, capArrival, moistureDamping, slopeFactor, spreadMult, windFactor } from './fireBehaviour';
import { createRng } from '../kernel/rng';
import { flatTerrain } from './testHelpers';

/**
 * Calibration probe (physics-audit §9): flat grass (fuel 0.55, moisture 0.19, dryness 1), a 5-m line lit at columns
 * 596–600 (a single cell can't bootstrap a near-threshold calm or downslope fire that an established front sustains), 60 Hz. Head and backing ROS = movement of the touched frontier between t = 10 s and t = 30 s, ÷ 20.
 * `slope` is a constant gradient rising to the right (the downwind side).
 */
interface Probe {
  wind: number;
  slope?: number;
  kind?: FireKind;
  /** Fuel overrides (defaults: the calibration grass 0.55, moisture 0.19, dryness 1, no shrub). */
  grass?: number;
  moisture?: number;
  dryness?: number;
  shrub?: number;
}

function measure({ wind, slope = 0, kind = KIND_WILD, grass = 0.55, moisture = 0.19, dryness = 1, shrub = 0 }: Probe): {
  head: number;
  back: number;
} {
  const t = flatTerrain(1, 1400, grass, moisture);
  if (shrub > 0) t.shrubFuel.fill(shrub);
  for (let i = 0; i < t.height.length; i++) t.height[i] = slope * (i + t.minCol - 600);
  const f = new FireGrid(t, PINE_FIRE);
  f.setWindow(t.minCol, 1399);
  for (let c = 596; c <= 600; c++) for (let l = 0; l < LAYERS; l++) f.ignite(c, l, kind);
  const rng = createRng(1);
  const edges = (): [number, number] => {
    let lo = Infinity;
    let hi = -Infinity;
    for (let c = t.minCol; c < 1399; c++) {
      if (f.cellState(c, 0) === CELL_UNBURNED) continue;
      lo = Math.min(lo, c);
      hi = Math.max(hi, c);
    }
    return [lo, hi];
  };
  let at10: [number, number] = [600, 600];
  for (let i = 1; i <= 30 * 60; i++) {
    f.step(1 / 60, wind, dryness, rng);
    if (i === 10 * 60) at10 = edges();
  }
  const at30 = edges();
  return { head: (at30[1] - at10[1]) / 20, back: (at10[0] - at30[0]) / 20 };
}

const GUST = 1.5;

// Each probe simulates tens of seconds of fire; give it headroom on a loaded machine.
describe('fire behaviour calibration (M4.9, flat grass probe)', { timeout: 20_000 }, () => {
  // Before M4.9 (locked first, same probe with one lit cell): head 3.35 / 5 / 7.5 / 12 / 20 at wind 0 / 1 / 2.5 / 6 /
  // 10.2, backing 3.35 / 1.55 / 0 / 0 / 0. Head targets track the owner's cruise speed-up to 8.5 m/s.
  it.each([
    { wind: 0, head: 1.05, back: 1.05 },
    { wind: 0.75, head: 2.5, back: 0.55 },
    { wind: 1, head: 3.35, back: 0.5 },
    { wind: 2.5, head: 8.55, back: 0.4 },
    { wind: 4, head: 10, back: 0.3 },
    { wind: DIRECTOR.WIND_MAX, head: 13.3, back: 0.15 },
    { wind: DIRECTOR.WIND_MAX * GUST, head: 13.85, back: 0.15 },
  ])('wind $wind: head $head m/s, backing $back m/s', ({ wind, head, back }) => {
    const r = measure({ wind });
    expect(r.head).toBeCloseTo(head, 1);
    expect(r.back).toBeCloseTo(back, 1);
  });

  // M13.5 decision 36 (b): probed at the calibration wind 2.5 as a literal, not DIRECTOR.WIND_START (1.75 since M13.5),
  // so this pins the ROS model's calibration to the fox's cruise, not the opening's pace.
  it('keeps calibration-wind head ROS at the fox cruise pace, 8.5 ± 0.5 m/s', () => {
    expect(Math.abs(measure({ wind: 2.5 }).head - 8.5)).toBeLessThanOrEqual(0.5);
  });

  it('caps the max-wind gust below ROS_CAP and MOVE.MAX_SPEED − 1.5', () => {
    const head = measure({ wind: DIRECTOR.WIND_MAX * GUST }).head;
    expect(head).toBeLessThan(FIRE.ROS_CAP);
    expect(head).toBeLessThan(MOVE.MAX_SPEED - 1.5);
  });

  // Off-calibration fuel: emission scales with fuel load and the threshold with moisture × dryness, so only the hard
  // ROS ceiling (`capArrival`) holds these. Before it: 17.15 (grass 0.6 / moisture 0.1), 20 (grass max / moisture min),
  // 24 m/s (grass 0.8 at dryness min) at wind 9. The 0.05 allows for the probe's whole-cell grain.
  const CORNERS: { name: string; fuel: Omit<Probe, 'wind'> }[] = [
    { name: 'flatTerrain default', fuel: { grass: 0.6, moisture: 0.1 } },
    { name: 'GRASS_MAX, MOISTURE_MIN', fuel: { grass: PINE_GAMEPLAY.fuel.GRASS_MAX, moisture: PINE_GAMEPLAY.moisture.MOISTURE_MIN } },
    { name: 'GRASS_MAX, MOISTURE_MIN, DRYNESS_MIN', fuel: { grass: PINE_GAMEPLAY.fuel.GRASS_MAX, moisture: PINE_GAMEPLAY.moisture.MOISTURE_MIN, dryness: DIRECTOR.DRYNESS_MIN } },
    { name: 'calibration grass at DRYNESS_MIN', fuel: { dryness: DIRECTOR.DRYNESS_MIN } },
    { name: 'SHRUB_MAX under dry grass', fuel: { grass: PINE_GAMEPLAY.fuel.GRASS_MAX, moisture: PINE_GAMEPLAY.moisture.MOISTURE_MIN, dryness: DIRECTOR.DRYNESS_MIN, shrub: PINE_GAMEPLAY.fuel.SHRUB_MAX } },
  ];
  it.each(CORNERS.flatMap(({ name, fuel }) => [DIRECTOR.WIND_START, DIRECTOR.WIND_MAX, DIRECTOR.WIND_MAX * GUST].map((wind) => ({ name, fuel, wind }))))(
    'holds head ROS ≤ ROS_CAP and < MAX_SPEED − 1.5 on $name fuel at wind $wind',
    ({ fuel, wind }) => {
      const head = measure({ wind, ...fuel }).head;
      expect(head).toBeLessThanOrEqual(FIRE.ROS_CAP + 0.05);
      expect(head).toBeLessThan(MOVE.MAX_SPEED - 1.5);
    },
  );

  it('keeps late-run (DRYNESS_MIN) base-wind head ROS on average fuel below the held-push pace', () => {
    // 8.55 at dryness 1 → 10.0 at DRYNESS_MIN: faster than cruise (late-run escalation), still under the 10.5 push.
    expect(measure({ wind: DIRECTOR.WIND_START, dryness: DIRECTOR.DRYNESS_MIN }).head).toBeLessThanOrEqual(FOX.RUN_SPEED + FOX.PUSH);
  });

  it.each([0.75, 2.5, 6, 9])('backs into wind %s at 0.15–0.6 m/s', (wind) => {
    const back = measure({ wind }).back;
    expect(back).toBeGreaterThanOrEqual(0.15);
    expect(back).toBeLessThanOrEqual(0.6);
  });

  it('runs about twice as fast up a 10° slope (s 0.176) as on the flat, at wind 1', () => {
    const ratio = measure({ wind: 1, slope: 0.176 }).head / measure({ wind: 1 }).head;
    expect(ratio).toBeGreaterThanOrEqual(1.8);
    expect(ratio).toBeLessThanOrEqual(2.3);
  });

  it.each([1, 2.5])('runs at most 0.6 × flat down a 10° slope at wind %s, without stalling', (wind) => {
    const down = measure({ wind, slope: -0.176 }).head;
    expect(down).toBeGreaterThan(0);
    expect(down / measure({ wind }).head).toBeLessThanOrEqual(0.6);
  });

  it('runs a backburn downwind at about half the wildfire ROS at base wind', () => {
    const ratio = measure({ wind: 2.5, kind: KIND_BACKBURN }).head / measure({ wind: 2.5 }).head;
    expect(ratio).toBeCloseTo(PINE_FIRE.BACKBURN.ROS_RATIO, 1);
  });

  it('widens a backburn upwind towards the wildfire', () => {
    expect(measure({ wind: 2.5, kind: KIND_BACKBURN }).back).toBeCloseTo(0.4, 1);
  });
});

describe('fireBehaviour rules', () => {
  it('spaces capped arrivals by 1 / ROS_CAP per column, either way', () => {
    expect(capArrival(2, 1)).toBeCloseTo(2 + 1 / FIRE.ROS_CAP, 9);
    expect(capArrival(2, -3)).toBeCloseTo(2 + 3 / FIRE.ROS_CAP, 9);
  });

  it('is monotonic in wind and flat at the cap', () => {
    for (let w = 0; w < 12; w += 0.25) expect(windFactor(PINE_FIRE, w + 0.25)).toBeGreaterThanOrEqual(windFactor(PINE_FIRE, w));
    expect(windFactor(PINE_FIRE, 20)).toBe(windFactor(PINE_FIRE, 9));
    expect(windFactor(PINE_FIRE, -3)).toBe(windFactor(PINE_FIRE, 3));
  });

  it('clamps slope and caps wind × slope', () => {
    expect(slopeFactor(PINE_FIRE, 1)).toBe(PINE_FIRE.SLOPE.MAX);
    expect(slopeFactor(PINE_FIRE, -1)).toBe(PINE_FIRE.SLOPE.MIN);
    expect(spreadMult(PINE_FIRE, windFactor(PINE_FIRE, 9), 0.4)).toBe(PINE_FIRE.SPREAD_CAP);
  });

  it('stops backing at the extinction moisture (riparian banks) and speeds it in dry fuel', () => {
    expect(backingRos(PINE_FIRE, 2.5, PINE_FIRE.BACKING.MOISTURE_EXT, 1)).toBe(0);
    expect(moistureDamping(PINE_FIRE, 0.19, 1)).toBeCloseTo(1, 5);
    expect(backingRos(PINE_FIRE, 2.5, 0.08, 1)).toBeGreaterThan(backingRos(PINE_FIRE, 2.5, 0.19, 1));
  });
});
