import { PINE_FIRE } from '../biomes/pine/fire';
import { LAYER } from '../config/rules/engine';
import { CELL_BURNING, CELL_UNBURNED, FireGrid, KIND_BACKBURN, KIND_WILD } from './fire';
import { createRng } from '../kernel/rng';
import { flatTerrain, setColumn } from './testHelpers';
import { Terrain } from './terrain';

function run(fire: FireGrid, seconds: number, wind = 2.5, seed = 1, spotScale = 0): void {
  const rng = createRng(seed);
  for (let i = 0; i < seconds * 60; i++) fire.step(1 / 60, wind, 1, rng, spotScale);
}

function grid(t: Terrain): FireGrid {
  const f = new FireGrid(t, PINE_FIRE);
  f.setWindow(-60, 380);
  return f;
}

function touched(f: FireGrid, col: number): boolean {
  return f.cellState(col, LAYER.GROUND) !== CELL_UNBURNED;
}

describe('FireGrid', () => {
  it('spreads through continuous grass downwind', () => {
    const f = grid(flatTerrain());
    f.ignite(40, LAYER.GROUND);
    run(f, 10);
    expect(touched(f, 70)).toBe(true);
  });

  it('stops at a fuel gap three columns wide', () => {
    const t = flatTerrain();
    for (const c of [50, 51, 52]) setColumn(t, c, { ground: 0 });
    const f = grid(t);
    f.ignite(40, LAYER.GROUND);
    run(f, 20);
    expect(touched(f, 49)).toBe(true);
    expect(touched(f, 53)).toBe(false);
  });

  it('never crosses water', () => {
    const t = flatTerrain();
    for (let c = 60; c < 65; c++) setColumn(t, c, { ground: 0, water: true });
    const f = grid(t);
    f.ignite(40, LAYER.GROUND);
    run(f, 20);
    expect(touched(f, 59)).toBe(true);
    expect(touched(f, 65)).toBe(false);
  });

  it('runs further downwind than upwind', () => {
    const f = grid(flatTerrain());
    f.ignite(150, LAYER.GROUND);
    run(f, 4);
    let right = 0;
    let left = 0;
    while (touched(f, 151 + right)) right++;
    while (touched(f, 149 - left)) left++;
    expect(right).toBeGreaterThan(left * 2);
  });

  it('climbs uphill faster than it crosses flat ground', () => {
    const flat = flatTerrain();
    const hill = flatTerrain();
    for (let c = 101; c < 300; c++) setColumn(hill, c, { height: (c - 100) * 0.3 });
    const timeTo = (t: Terrain): number => {
      const f = grid(t);
      f.ignite(100, LAYER.GROUND);
      const rng = createRng(1);
      for (let i = 0; i < 60 * 60; i++) {
        f.step(1 / 60, 2.5, 1, rng, 0);
        if (touched(f, 140)) return i;
      }
      return Infinity;
    };
    expect(timeTo(hill)).toBeLessThan(timeTo(flat));
  });

  it('climbs from the ground layer into the canopy', () => {
    const t = flatTerrain();
    setColumn(t, 80, { shrub: 0.6, canopy: 0.9 });
    const f = grid(t);
    f.ignite(80, LAYER.GROUND);
    run(f, 3);
    expect(f.cellState(80, LAYER.CANOPY)).not.toBe(CELL_UNBURNED);
  });

  it.each([
    { shrub: 0, crowns: false },
    { shrub: 0.6, crowns: true },
  ])('torches an isolated tree over burning grass only with shrub ladder fuel (shrub $shrub)', ({ shrub, crowns }) => {
    const t = flatTerrain(1, 400, 0.55, 0.19);
    setColumn(t, 80, { shrub, canopy: 0.9 });
    const f = grid(t);
    f.ignite(70, LAYER.GROUND);
    run(f, 10);
    expect(touched(f, 80)).toBe(true);
    expect(f.cellState(80, LAYER.CANOPY) !== CELL_UNBURNED).toBe(crowns);
  });

  it('backs a fire upwind into the wind instead of stopping', () => {
    const f = grid(flatTerrain(1, 400, 0.55, 0.19));
    f.ignite(150, LAYER.GROUND);
    run(f, 10);
    expect(touched(f, 148)).toBe(true);
  });

  it('burns ember-lit fire at a much lower intensity than wildfire', () => {
    const f = grid(flatTerrain());
    f.ignite(40, LAYER.GROUND, KIND_WILD);
    f.ignite(80, LAYER.GROUND, KIND_BACKBURN);
    expect(f.cellKind(80, LAYER.GROUND)).toBe(KIND_BACKBURN);
    expect(f.layerIntensity(80, LAYER.GROUND)).toBeLessThan(f.layerIntensity(40, LAYER.GROUND) * 0.5);
  });

  it('reports more exposure close to flames than far from them', () => {
    const f = grid(flatTerrain());
    f.ignite(100, LAYER.GROUND);
    run(f, 0.1);
    expect(f.exposureAt(101, 10)).toBeGreaterThan(f.exposureAt(108, 10));
  });

  it('throws crown spot fires deterministically, downwind and never into water', () => {
    const make = (): FireGrid => {
      const t = flatTerrain(3, 500);
      for (let c = 0; c < 400; c++) setColumn(t, c, { canopy: 0.9, shrub: 0.5 });
      for (let c = 140; c < 148; c++) setColumn(t, c, { ground: 0, shrub: 0, canopy: 0, water: true });
      const f = new FireGrid(t, PINE_FIRE);
      f.setWindow(-60, 480);
      for (let c = 0; c < 10; c++) {
        f.ignite(c, LAYER.GROUND);
        f.ignite(c, LAYER.CANOPY);
      }
      return f;
    };
    const collect = (f: FireGrid): number[] => {
      const rng = createRng(77);
      const out: number[] = [];
      for (let i = 0; i < 60 * 25; i++) {
        f.step(1 / 60, 5, 1, rng, 4);
        for (const s of f.spots) {
          expect(s.toX).toBeGreaterThan(s.fromX);
          out.push(s.toX);
        }
      }
      return out;
    };
    const a = collect(make());
    const b = collect(make());
    expect(a.length).toBeGreaterThan(0);
    expect(a).toEqual(b);
    for (const x of a) expect(x < 140 || x >= 148).toBe(true);
  });

  it('never lands spot fires right of the spot ceiling', () => {
    const t = flatTerrain(3, 500);
    for (let c = 0; c < 400; c++) setColumn(t, c, { canopy: 0.9 });
    const f = new FireGrid(t, PINE_FIRE);
    f.setWindow(-60, 480);
    f.spotCeil = 60;
    for (let c = 0; c < 10; c++) f.ignite(c, LAYER.CANOPY);
    const rng = createRng(5);
    for (let i = 0; i < 60 * 15; i++) {
      f.step(1 / 60, 5, 1, rng, 4);
      for (const s of f.spots) expect(s.toX).toBeLessThanOrEqual(61);
    }
  });

  it('retires burning cells that fall behind the active window as burnt', () => {
    const f = grid(flatTerrain());
    f.ignite(10, LAYER.GROUND);
    expect(f.cellState(10, LAYER.GROUND)).toBe(CELL_BURNING);
    f.setWindow(50, 200);
    expect(f.cellState(10, LAYER.GROUND)).not.toBe(CELL_BURNING);
    expect(f.isBurning(10)).toBe(false);
  });

  it('finds the nearest unburned fuel to the left, skipping water', () => {
    const t = flatTerrain();
    setColumn(t, 30, { water: true, ground: 0 });
    const f = grid(t);
    expect(f.nearestFuelLeft(30, 5)).toBe(29);
  });
});

describe('FireGrid as a Hazard', () => {
  /** One grass column at 50 on bare ground, so a fire there burns alone and burns out. */
  function lone(): FireGrid {
    const t = flatTerrain(1, 400, 0);
    setColumn(t, 50, { ground: 0.6 });
    return grid(t);
  }

  it('has no front on a fresh grid', () => {
    expect(lone().front()).toBeNull();
  });

  it('reports the cached front after ignition and a step', () => {
    const f = lone();
    f.ignite(50, LAYER.GROUND);
    run(f, 1 / 60);
    expect(f.burningCount).toBeGreaterThan(0);
    expect(f.front()).toBe(f.frontX);
  });

  it('has no front again once the fire burns out', () => {
    const f = lone();
    f.ignite(50, LAYER.GROUND);
    for (let i = 0; i < 120 && f.burningCount > 0; i++) run(f, 1);
    expect(f.burningCount).toBe(0);
    expect(f.front()).toBeNull();
  });

  it('floors point queries to the column', () => {
    const f = grid(flatTerrain());
    f.ignite(50, LAYER.GROUND);
    run(f, 1 / 60);
    for (const x of [50, 50.999]) {
      expect(f.activeAt(x)).toBe(f.isBurning(50));
      expect(f.activeAt(x)).toBe(true);
      expect(f.intensityAt(x)).toBe(f.colIntensity[50 - f.minCol]);
    }
    expect(f.exposureAt(52.3, 6, 2.5)).toBeGreaterThan(0);
  });

  it('reads nothing one column outside either edge of the grid', () => {
    const f = grid(flatTerrain());
    for (const col of [f.minCol - 1, f.maxCol + 1]) {
      expect(f.activeAt(col)).toBe(false);
      expect(f.intensityAt(col)).toBe(0);
    }
  });

  it('includes both ends of an active range', () => {
    const f = lone();
    f.ignite(50, LAYER.GROUND);
    expect(f.activeInRange(50, 55.5)).toBe(true);
    expect(f.activeInRange(45.2, 50.9)).toBe(true);
    expect(f.activeInRange(50.5, 50.5)).toBe(true);
  });

  it('is false just outside either end of a range, and for a reversed range', () => {
    const f = lone();
    f.ignite(50, LAYER.GROUND);
    expect(f.activeInRange(51, 55)).toBe(false);
    expect(f.activeInRange(45, 49.999)).toBe(false);
    expect(f.activeInRange(55, 45)).toBe(false);
  });

  it('answers every point and range query exactly as the pre-refactor calls did while a fire spreads', () => {
    const f = grid(flatTerrain());
    f.ignite(50, LAYER.GROUND);
    const rng = createRng(95);
    for (let step = 0; step < 600; step++) {
      run(f, 1 / 60);
      if (step % 20 !== 0) continue;
      for (let i = 0; i < 60; i++) {
        const a = rng.range(f.minCol - 2, f.maxCol + 2);
        const b = a + rng.range(-7.5, 22.5);
        expect(f.activeAt(a)).toBe(f.isBurning(Math.floor(a)));
        expect(f.activeInRange(a, b)).toBe(f.burningInRange(a, b));
        expect(f.front()).toBe(f.burningCount > 0 ? f.frontX : null);
      }
    }
    expect(f.burningCount).toBeGreaterThan(0);
    expect(f.activeAt(-0.5)).toBe(f.isBurning(-1));
  });
});
