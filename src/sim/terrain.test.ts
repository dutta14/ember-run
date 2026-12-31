import { PINE_GAMEPLAY } from '../biomes/pine/gameplay';
import { REFUGE_KINDS } from '../config/rules/animals';
import { DEER, TERRAIN, WORLD } from '../config/rules/world';
import { MOVE_M2 } from '../config/rules/fox';
import { createFox, foxBody, moveFox } from './fox';
import { NO_INPUT, type GameEvent } from './types';
import { rockColumnHash } from './refugeTerrain';
import type { RefugeDefOf } from './terrain';
import { pineTerrain } from './testHelpers';

const DT = 1 / 60;

describe('Terrain', () => {
  it('generates identical terrain for the same seed', () => {
    const a = pineTerrain(5);
    const b = pineTerrain(5);
    a.ensure(900);
    b.ensure(900);
    expect(Array.from(a.height.slice(0, 900))).toEqual(Array.from(b.height.slice(0, 900)));
    expect(a.refuges).toEqual(b.refuges);
    expect(a.rabbitSpawns).toEqual(b.rabbitSpawns);
  });

  it('keeps the start flat so the opening is readable', () => {
    const t = pineTerrain(3);
    for (let x = WORLD.MIN_X; x <= TERRAIN.FLAT_END; x++) expect(t.heightAt(x)).toBe(t.heightAt(WORLD.MIN_X));
  });

  it('places the first stream near x = 180 and later streams 220–380 m apart', () => {
    const t = pineTerrain(11);
    t.ensure(2000);
    const first = t.refuges[0];
    expect(first).toBeDefined();
    expect(Math.abs((first?.x0 ?? 0) - TERRAIN.FIRST_STREAM_X)).toBeLessThanOrEqual(4);
    for (let i = 1; i < t.refuges.length; i++) {
      const gap = (t.refuges[i]?.x0 ?? 0) - (t.refuges[i - 1]?.x1 ?? 0);
      expect(gap).toBeGreaterThanOrEqual(PINE_GAMEPLAY.refuges.STREAM_GAP_MIN);
      expect(gap).toBeLessThanOrEqual(PINE_GAMEPLAY.refuges.STREAM_GAP_MAX);
    }
  });

  it('marks stream columns as water with no fuel and a water surface below the banks', () => {
    const t = pineTerrain(2);
    const r = t.refuges[0];
    if (!r) throw new Error('missing refuge');
    for (let c = r.x0; c < r.x1; c++) {
      expect(t.isWater(c)).toBe(true);
      expect(t.refugeSurface(c)).toBe('water');
      expect(t.groundFuel[t.idx(c)]).toBe(0);
      expect(t.canopyFuel[t.idx(c)]).toBe(0);
    }
    expect(r.waterY).toBeLessThan(t.heightAt(r.x0 - 1));
    expect(r.x1 - r.x0).toBeGreaterThanOrEqual(PINE_GAMEPLAY.refuges.STREAM_W_MIN);
    expect(r.x1 - r.x0).toBeLessThanOrEqual(PINE_GAMEPLAY.refuges.STREAM_W_MAX);
  });

  it('never places a tree in the water', () => {
    const t = pineTerrain(8);
    t.ensure(1500);
    for (const tree of t.trees) expect(t.isWater(tree.col)).toBe(false);
  });

  it('spawns the first rabbit at 70 m and the rest 120–200 m apart', () => {
    const t = pineTerrain(4);
    t.ensure(1500);
    expect(Math.floor(t.rabbitSpawns[0] ?? 0)).toBe(TERRAIN.FIRST_RABBIT_X);
    for (let i = 1; i < t.rabbitSpawns.length; i++) {
      const gap = (t.rabbitSpawns[i] ?? 0) - (t.rabbitSpawns[i - 1] ?? 0);
      expect(gap).toBeGreaterThanOrEqual(PINE_GAMEPLAY.wildlife.RABBIT_GAP_MIN);
      expect(gap).toBeLessThanOrEqual(PINE_GAMEPLAY.wildlife.RABBIT_GAP_MAX);
    }
  });

  it('places deer deterministically from their own stream, from 400 m past the start, 280–420 m apart', () => {
    const a = pineTerrain(11);
    const b = pineTerrain(11);
    a.ensure(3000);
    b.ensure(3000);
    expect(a.deerSpawns).toEqual(b.deerSpawns);
    expect(a.deerSpawns.length).toBeGreaterThanOrEqual(5);
    expect(a.deerSpawns[0] ?? 0).toBeGreaterThanOrEqual(DEER.FIRST_X);
    for (let i = 1; i < a.deerSpawns.length; i++) {
      expect((a.deerSpawns[i] ?? 0) - (a.deerSpawns[i - 1] ?? 0)).toBeGreaterThanOrEqual(DEER.GAP_MIN);
    }
    for (const x of a.deerSpawns) expect(a.isWater(Math.floor(x))).toBe(false);
  });

  describe('rock clearings (M4 A5)', () => {
    const R = REFUGE_KINDS.rock;
    const runs = Array.from({ length: 30 }, (_, i) => {
      const t = pineTerrain(i + 1);
      t.ensure(6000);
      return t;
    });

    it('replaces about one refuge in three with a rock from 600 m, never before and never twice in a row', () => {
      let late = 0;
      let rocks = 0;
      for (const t of runs) {
        t.refuges.forEach((r, i) => {
          if (r.x0 < R.FROM_X) expect(r.kind).toBe('stream');
          else late++;
          if (r.kind === 'rock') rocks++;
          if (r.kind === 'rock') expect(t.refuges[i - 1]?.kind).not.toBe('rock');
        });
      }
      expect(rocks / late).toBeGreaterThan(0.2);
      expect(rocks / late).toBeLessThan(0.4);
    });

    it('picks the same refuge kinds for the same seed', () => {
      const again = pineTerrain(7);
      again.ensure(6000);
      expect(again.refuges).toEqual(runs[6]?.refuges);
    });

    /** Every rock fully generated in the 30 runs, with its terrain. */
    const rocks = runs.flatMap((t) => t.refuges.filter((d): d is RefugeDefOf<'rock'> => d.kind === 'rock' && d.x1 + R.CLEAR_M <= t.generatedTo).map((r) => ({ t, r })));

    it('finds rocks to check', () => {
      expect(rocks.length).toBeGreaterThan(20);
    });

    it('draws a 20–30 m outcrop with a 4 m crack mouth at least 6 m in from either end and a 4–8 m by 6–12 m mass (M9.98)', () => {
      for (const { r } of rocks) {
        const span = r.x1 - r.x0;
        expect(Number.isInteger(span)).toBe(true);
        expect(span).toBeGreaterThanOrEqual(R.SPAN_MIN);
        expect(span).toBeLessThanOrEqual(R.SPAN_MAX);
        expect(r.shelter.x1 - r.shelter.x0).toBe(R.MOUTH_W);
        expect(r.shelter.x0 - r.x0).toBeGreaterThanOrEqual(R.MOUTH_INSET);
        expect(r.x1 - r.shelter.x1).toBeGreaterThanOrEqual(R.MOUTH_INSET);
        expect(r.mass.height).toBeGreaterThanOrEqual(R.MASS_HEIGHT_MIN);
        expect(r.mass.height).toBeLessThanOrEqual(R.MASS_HEIGHT_MAX);
        expect(r.mass.depth).toBeGreaterThanOrEqual(R.MASS_DEPTH_MIN);
        expect(r.mass.depth).toBeLessThanOrEqual(R.MASS_DEPTH_MAX);
      }
      const mouths = new Set(rocks.map(({ r }) => r.shelter.x0 - r.x0));
      expect(mouths.size).toBeGreaterThan(3);
    });

    it('keeps the trail at its base height across the outcrop and apron, so nothing is raised in the sim', () => {
      for (const { t, r } of rocks) {
        for (let c = r.x0 - R.APRON_M; c < r.x1 + R.APRON_M; c++) expect(t.height[t.idx(c)]).toBeCloseTo(t.baseHeight(c), 5);
        expect(r.waterY).toBeCloseTo(t.baseHeight((r.shelter.x0 + r.shelter.x1) / 2), 5);
        for (let c = r.x0; c < r.x1; c++) {
          expect(t.refugeSurface(c)).toBe('slab');
          expect(t.isWater(c)).toBe(false);
        }
      }
    });

    it('lays thin ground fuel on the span (0.22–0.34) and a thin apron either side (0.25–0.40), never zero, with no shrub or canopy', () => {
      for (const { t, r } of rocks) {
        for (let c = r.x0 - R.APRON_M; c < r.x1 + R.APRON_M; c++) {
          const h = rockColumnHash(r.id, c);
          const onSpan = c >= r.x0 && c < r.x1;
          const want = onSpan ? R.SPAN_GROUND_MIN + (R.SPAN_GROUND_MAX - R.SPAN_GROUND_MIN) * h : R.APRON_GROUND_MIN + (R.APRON_GROUND_MAX - R.APRON_GROUND_MIN) * h;
          const i = t.idx(c);
          expect(t.groundFuel[i]).toBeCloseTo(want, 5);
          expect(t.groundFuel[i]).toBeGreaterThan(0);
          expect(t.shrubFuel[i]).toBe(0);
          expect(t.canopyFuel[i]).toBe(0);
        }
      }
    });

    it('clears trees and canopy within 18 m of the outcrop but leaves the biome ground and shrub beyond the apron', () => {
      let shrubby = 0;
      for (const { t, r } of rocks) {
        for (const tree of t.trees) expect(tree.col < r.x0 - R.CLEAR_M || tree.col >= r.x1 + R.CLEAR_M).toBe(true);
        for (let c = r.x0 - R.CLEAR_M; c < r.x1 + R.CLEAR_M; c++) {
          const i = t.idx(c);
          expect(t.canopyFuel[i]).toBe(0);
          if ((c < r.x0 - R.APRON_M || c >= r.x1 + R.APRON_M) && (t.shrubFuel[i] ?? 0) > 0) shrubby++;
        }
      }
      expect(shrubby).toBeGreaterThan(0);
    });

    it('lets the fox run the whole outcrop and apron at ground level without leaving the ground', () => {
      for (const { t, r } of rocks.slice(0, 12)) {
        const fox = createFox(t, r.x0 - R.APRON_M - 4);
        const body = foxBody(MOVE_M2);
        const events: GameEvent[] = [];
        let lastGround = true;
        for (let i = 0; i < 600 && fox.x < r.x1 + R.APRON_M; i++) {
          moveFox(fox, { ...NO_INPUT, right: true }, t, DT, events, body);
          if (fox.x >= r.x0 - R.APRON_M) lastGround &&= fox.grounded;
        }
        expect(fox.x).toBeGreaterThanOrEqual(r.x1 + R.APRON_M);
        expect(lastGround).toBe(true);
      }
    });

    it('reads the rock mass nowhere in the sim except where the terrain creates it', () => {
      const files = import.meta.glob('./**/*.ts', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
      const readers = Object.entries(files)
        .filter(([f, src]) => !f.endsWith('.test.ts') && /\.mass\b/.test(src))
        .map(([f]) => f);
      expect(Object.keys(files).length).toBeGreaterThan(30);
      expect(readers).toEqual([]);
    });

    it('never puts an animal spawn on the slab', () => {
      for (const t of runs) {
        for (const r of t.refuges.filter((d) => d.kind === 'rock')) {
          for (const x of [...t.rabbitSpawns, ...t.deerSpawns]) expect(x >= r.x0 && x < r.x1).toBe(false);
        }
      }
    });
  });
});
