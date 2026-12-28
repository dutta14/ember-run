import { PINE_GAMEPLAY } from '../biomes/pine/gameplay';
import { REFUGE_KINDS } from '../config/rules/animals';
import { DEER, TERRAIN, WORLD } from '../config/rules/world';
import type { RefugeDefOf } from './terrain';
import { pineTerrain } from './testHelpers';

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

    it('raises a dry, fuel-free granite outcrop above the ground with no tree within 6 m', () => {
      const t = runs.find((x) => x.refuges.some((r) => r.kind === 'rock'));
      const rock = t?.refuges.find((r) => r.kind === 'rock');
      if (!t || !rock) throw new Error('no rock in 30 seeds');
      for (let c = rock.x0; c < rock.x1; c++) {
        expect(t.refugeSurface(c)).toBe('slab');
        expect(t.isWater(c)).toBe(false);
        expect(t.groundFuel[t.idx(c)]).toBe(0);
        expect(t.shrubFuel[t.idx(c)]).toBe(0);
        expect(t.canopyFuel[t.idx(c)]).toBe(0);
      }
      for (const x of runs) {
        for (const r of x.refuges.filter((d): d is RefugeDefOf<'rock'> => d.kind === 'rock' && d.x1 <= x.generatedTo)) {
          // 2–3 boulders tile the span; every column stands at its boulder's top, which the
          // renderers draw (one surface for sim and visuals).
          expect(r.boulders.length).toBe(r.x1 - r.x0 >= R.THREE_FROM_W ? 3 : 2);
          expect(r.boulders[0]?.x0).toBe(r.x0);
          expect(r.boulders.at(-1)?.x1).toBe(r.x1);
          for (const [i, b] of r.boulders.entries()) {
            expect(b.x1 - b.x0).toBeGreaterThanOrEqual(2);
            if (i > 0) expect(b.x0).toBe(r.boulders[i - 1]?.x1);
            for (let c = b.x0; c < b.x1; c++) {
              expect(x.height[x.idx(c)]).toBeCloseTo(b.top, 5);
              expect(b.top - x.baseHeight(c)).toBeGreaterThanOrEqual(R.RAISE_MIN * 0.75 - 1e-6);
              expect(b.top - b.foot).toBeLessThanOrEqual(3);
            }
            const prev = r.boulders[i - 1];
            if (prev) expect(Math.abs(b.top - prev.top)).toBeLessThanOrEqual(0.6);
          }
          expect(r.waterY).toBe(Math.max(...r.boulders.map((b) => b.top)));
        }
      }
      for (const x of runs) {
        for (const r of x.refuges.filter((d) => d.kind === 'rock')) {
          for (const tree of x.trees) expect(tree.col < r.x0 - R.CLEAR_M || tree.col >= r.x1 + R.CLEAR_M).toBe(true);
        }
      }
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
