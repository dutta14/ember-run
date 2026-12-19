import { TERRAIN, WORLD } from '../config';
import { Terrain } from './terrain';

describe('Terrain', () => {
  it('generates identical terrain for the same seed', () => {
    const a = new Terrain(5);
    const b = new Terrain(5);
    a.ensure(900);
    b.ensure(900);
    expect(Array.from(a.height.slice(0, 900))).toEqual(Array.from(b.height.slice(0, 900)));
    expect(a.refuges).toEqual(b.refuges);
    expect(a.rabbitSpawns).toEqual(b.rabbitSpawns);
  });

  it('keeps the start flat so the opening is readable', () => {
    const t = new Terrain(3);
    for (let x = WORLD.MIN_X; x <= TERRAIN.FLAT_END; x++) expect(t.heightAt(x)).toBe(t.heightAt(WORLD.MIN_X));
  });

  it('places the first stream near x = 180 and later streams 220–380 m apart', () => {
    const t = new Terrain(11);
    t.ensure(2000);
    const first = t.refuges[0];
    expect(first).toBeDefined();
    expect(Math.abs((first?.x0 ?? 0) - TERRAIN.FIRST_STREAM_X)).toBeLessThanOrEqual(4);
    for (let i = 1; i < t.refuges.length; i++) {
      const gap = (t.refuges[i]?.x0 ?? 0) - (t.refuges[i - 1]?.x1 ?? 0);
      expect(gap).toBeGreaterThanOrEqual(TERRAIN.STREAM_GAP_MIN);
      expect(gap).toBeLessThanOrEqual(TERRAIN.STREAM_GAP_MAX);
    }
  });

  it('marks stream columns as water with no fuel and a water surface below the banks', () => {
    const t = new Terrain(2);
    const r = t.refuges[0];
    if (!r) throw new Error('missing refuge');
    for (let c = r.x0; c < r.x1; c++) {
      expect(t.isWater(c)).toBe(true);
      expect(t.refugeAtCol(c)).toBe(r);
      expect(t.groundFuel[t.idx(c)]).toBe(0);
      expect(t.canopyFuel[t.idx(c)]).toBe(0);
    }
    expect(r.waterY).toBeLessThan(t.heightAt(r.x0 - 1));
    expect(r.x1 - r.x0).toBeGreaterThanOrEqual(TERRAIN.STREAM_W_MIN);
    expect(r.x1 - r.x0).toBeLessThanOrEqual(TERRAIN.STREAM_W_MAX);
  });

  it('never places a tree in the water', () => {
    const t = new Terrain(8);
    t.ensure(1500);
    for (const tree of t.trees) expect(t.isWater(tree.col)).toBe(false);
  });

  it('spawns the first rabbit at 70 m and the rest 120–200 m apart', () => {
    const t = new Terrain(4);
    t.ensure(1500);
    expect(Math.floor(t.rabbitSpawns[0] ?? 0)).toBe(TERRAIN.FIRST_RABBIT_X);
    for (let i = 1; i < t.rabbitSpawns.length; i++) {
      const gap = (t.rabbitSpawns[i] ?? 0) - (t.rabbitSpawns[i - 1] ?? 0);
      expect(gap).toBeGreaterThanOrEqual(TERRAIN.RABBIT_GAP_MIN);
      expect(gap).toBeLessThanOrEqual(TERRAIN.RABBIT_GAP_MAX);
    }
  });
});
