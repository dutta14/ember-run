/**
 * M7 gameplay blend with a test-only biome (architecture §7, PM criterion 36). The biome is added the way a real one
 * will be: a registry row injected here. No sim file knows it exists.
 */
import { describe, expect, it, vi } from 'vitest';
import { BIOME_GAMEPLAY, mixGameplay } from '../biomes/gameplay';
import { PINE_GAMEPLAY } from '../biomes/pine/gameplay';
import { BiomeSampler } from '../biomes/sampler';
import { PINE_ONLY, type BiomeSchedule } from '../biomes/schedule';
import { TEST_GAMEPLAY, TEST_SCHEDULE } from '../biomes/testBiome.fixture';
import { TERRAIN } from '../config/rules/world';
import { createDirector, updatePressure } from './director';
import { createRng } from '../kernel/rng';
import { Terrain } from './terrain';
import { press, RIGHT } from './testHelpers';
import { World } from './world';

vi.mock('../biomes/gameplay', async (orig) => {
  const m = await orig<typeof import('../biomes/gameplay')>();
  const { TEST_GAMEPLAY } = await import('../biomes/testBiome.fixture');
  return { ...m, BIOME_GAMEPLAY: { ...m.BIOME_GAMEPLAY, test: TEST_GAMEPLAY } };
});

const SEEDS = [1, 7, 42];
const TEST_ONLY: BiomeSchedule = { cycle: ['test'], lengthM: 800, transitionM: 240 };
const END = 2200;

function terrain(seed: number, s: BiomeSchedule): Terrain {
  const t = new Terrain(seed, new BiomeSampler(s, BIOME_GAMEPLAY, mixGameplay));
  t.ensure(END);
  return t;
}

/** Ground columns outside any refuge and beyond `RIPARIAN_ZONE` of water: their moisture is the biome's dry range. */
function dryColumn(t: Terrain, c: number): boolean {
  if (t.refugeKindAt[t.idx(c)] !== 0) return false;
  for (let d = -TERRAIN.RIPARIAN_ZONE; d <= TERRAIN.RIPARIAN_ZONE; d++) if (t.isWater(c + d)) return false;
  return true;
}

const moisture = (t: Terrain, c: number): number => t.moisture[t.idx(c)] ?? NaN;
const lerp = (a: number, b: number, k: number): number => a * (1 - k) + b * k;
const EPS = 1e-6;

function maxStep(t: Terrain, x0: number, x1: number): number {
  let m = 0;
  for (let c = x0; c < x1; c++) m = Math.max(m, Math.abs((t.height[t.idx(c + 1)] ?? 0) - (t.height[t.idx(c)] ?? 0)));
  return m;
}

/** Mean dry moisture of the `n` equal bins of [x0, x1). */
function binMeans(t: Terrain, x0: number, x1: number, n: number): number[] {
  const w = (x1 - x0) / n;
  return Array.from({ length: n }, (_, k) => {
    let sum = 0;
    let cnt = 0;
    for (let c = x0 + k * w; c < x0 + (k + 1) * w; c++) {
      if (!dryColumn(t, c)) continue;
      sum += moisture(t, c);
      cnt++;
    }
    return sum / cnt;
  });
}

describe('test biome: gameplay blend (PM 36)', () => {
  it('leaves every column, refuge and spawn before the first transition identical to a pine-only world (a)', () => {
    for (const seed of SEEDS) {
      const a = terrain(seed, TEST_SCHEDULE);
      const b = terrain(seed, PINE_ONLY);
      const n = a.idx(800);
      for (const k of ['height', 'water', 'refugeKindAt', 'groundFuel', 'shrubFuel', 'canopyFuel', 'moisture', 'treeAt'] as const) {
        expect(Array.from(a[k].subarray(0, n)), `${k} seed ${seed}`).toEqual(Array.from(b[k].subarray(0, n)));
      }
      expect(a.refuges.filter((r) => r.x1 <= 800)).toEqual(b.refuges.filter((r) => r.x1 <= 800));
      expect(a.trees.filter((r) => r.x < 800)).toEqual(b.trees.filter((r) => r.x < 800));
      expect(a.rabbitSpawns.filter((x) => x < 800)).toEqual(b.rabbitSpawns.filter((x) => x < 800));
      expect(a.deerSpawns.filter((x) => x < 800)).toEqual(b.deerSpawns.filter((x) => x < 800));
    }
  });

  it('gives the pure test stretch test moisture, no hills and rock refuges (b)', () => {
    let rocks = 0;
    for (const seed of SEEDS) {
      const t = terrain(seed, TEST_SCHEDULE);
      let lo = Infinity;
      let hi = -Infinity;
      for (let c = 1040; c < 1600; c++) {
        if (dryColumn(t, c)) {
          expect(moisture(t, c)).toBeGreaterThanOrEqual(0.6 - EPS);
          expect(moisture(t, c)).toBeLessThanOrEqual(0.8 + EPS);
        }
        const h = t.baseHeight(c);
        lo = Math.min(lo, h);
        hi = Math.max(hi, h);
      }
      expect(hi - lo).toBeLessThanOrEqual(2 * TEST_GAMEPLAY.shape.BUMP_AMP + 0.01);
      t.refuges.forEach((r, i) => {
        if (r.x0 < 1040 || r.x0 >= 1600) return;
        // Two rocks never come in a row: a slot after a rock is forced to a stream.
        if (r.kind !== 'rock') expect(t.refuges[i - 1]?.kind, `seed ${seed} refuge ${i}`).toBe('rock');
        else rocks++;
      });
    }
    expect(rocks).toBeGreaterThanOrEqual(1);
  });

  it('blends moisture across both transitions, bounded by the lerped ranges and monotonic by bin (c)', () => {
    const s = new BiomeSampler(TEST_SCHEDULE, BIOME_GAMEPLAY, mixGameplay);
    for (const seed of SEEDS) {
      const t = terrain(seed, TEST_SCHEDULE);
      for (let c = 800; c < 1040; c++) {
        if (!dryColumn(t, c)) continue;
        const k = s.blendAt(c).t;
        expect(moisture(t, c)).toBeGreaterThanOrEqual(lerp(0.08, 0.6, k) - EPS);
        expect(moisture(t, c)).toBeLessThanOrEqual(lerp(0.3, 0.8, k) + EPS);
      }
      const up = binMeans(t, 800, 1040, 4);
      const down = binMeans(t, 1600, 1840, 4);
      for (let k = 1; k < 4; k++) {
        expect(up[k], `seed ${seed} up bin ${k}`).toBeGreaterThan(up[k - 1] ?? Infinity);
        expect(down[k], `seed ${seed} down bin ${k}`).toBeLessThan(down[k - 1] ?? -Infinity);
      }
    }
  });

  it('leaves no seam in the ground at either transition (d)', () => {
    for (const seed of SEEDS) {
      const t = terrain(seed, TEST_SCHEDULE);
      const ref = Math.max(maxStep(terrain(seed, PINE_ONLY), 0, END - 1), maxStep(terrain(seed, TEST_ONLY), 0, END - 1));
      expect(maxStep(t, 780, 1060)).toBeLessThanOrEqual(ref + 0.1);
      expect(maxStep(t, 1580, 1860)).toBeLessThanOrEqual(ref + 0.1);
    }
  });

  it('scales the director wind by the biome at the fox: 1× in pine, 0.75× mid-transition, 0.5× in test (e)', () => {
    const w = new World({ seed: 1, biomes: TEST_SCHEDULE });
    const p = new World({ seed: 1 });
    const windAt = (world: World, x: number): number => {
      const d = createDirector(0, createRng(3));
      updatePressure(d, 900, world.terrain.biome.at(x).wind.MULT);
      return d.wind;
    };
    expect(windAt(w, 1300)).toBe(windAt(p, 1300) * 0.5);
    expect(windAt(w, 500)).toBe(windAt(p, 500));
    expect(windAt(w, 920)).toBe(windAt(p, 920) * 0.75);
  });

  it('returns to pine after the test stretch: same base height, the pine row itself, pine moisture (f)', () => {
    for (const seed of SEEDS) {
      const t = terrain(seed, TEST_SCHEDULE);
      const p = terrain(seed, PINE_ONLY);
      for (let x = 1840; x < END; x += 7) expect(t.baseHeight(x)).toBe(p.baseHeight(x));
      expect(t.biome.at(1840)).toBe(PINE_GAMEPLAY);
      expect(t.biome.at(2100)).toBe(PINE_GAMEPLAY);
      for (let c = 1840; c < END - 10; c++) {
        if (!dryColumn(t, c)) continue;
        expect(moisture(t, c)).toBeGreaterThanOrEqual(0.08 - EPS);
        expect(moisture(t, c)).toBeLessThanOrEqual(0.3 + EPS);
      }
    }
  });

  it('runs a world on the test schedule deterministically', () => {
    const run = (): string => {
      const w = new World({ seed: 7, biomes: TEST_SCHEDULE });
      for (let i = 0; i < 1800 && !w.over; i++) w.step(RIGHT);
      return JSON.stringify(w.snapshot());
    };
    expect(run()).toBe(run());
  });

  it('defaults a world to the PINE_ONLY schedule object and keeps the schedule it is given', () => {
    expect(new World({ seed: 7 }).biomes).toBe(PINE_ONLY);
    const s = { ...TEST_SCHEDULE };
    expect(new World({ seed: 7, biomes: s }).biomes).toBe(s);
  });

  it.each(SEEDS)('ends two runs of seed %s on the test schedule, past x = 1300, with equal snapshots and rng state (criterion 33)', (seed) => {
    const hop = press({ right: true, jumpHeld: true, jumpPressed: true });
    const run = (): { x: number; snap: string; rng: number } => {
      const w = new World({ seed, biomes: TEST_SCHEDULE });
      for (let i = 0; w.fox.x <= 1300 && !w.over && i < 20_000; i++) w.step(i % 30 === 0 ? hop : RIGHT);
      return { x: w.fox.x, snap: JSON.stringify(w.snapshot()), rng: w.rng.state() };
    };
    const a = run();
    expect(a.x).toBeGreaterThan(1300);
    expect(run()).toEqual(a);
  }, 60_000);
});
