import { createRng, deriveRng, hash01, type RngStream } from './rng';

describe('createRng', () => {
  it('produces the same sequence for the same seed', () => {
    const a = createRng(42);
    const b = createRng(42);
    const xs = Array.from({ length: 20 }, () => a.next());
    const ys = Array.from({ length: 20 }, () => b.next());
    expect(xs).toEqual(ys);
  });

  it('produces different sequences for different seeds', () => {
    expect(createRng(1).next()).not.toBe(createRng(2).next());
  });

  it('keeps next() within [0, 1) and range() within its bounds', () => {
    const r = createRng(7);
    for (let i = 0; i < 2000; i++) {
      const v = r.next();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
      const x = r.range(3, 5);
      expect(x).toBeGreaterThanOrEqual(3);
      expect(x).toBeLessThan(5);
    }
  });

  it('returns inclusive integers from int()', () => {
    const r = createRng(9);
    const seen = new Set<number>();
    for (let i = 0; i < 500; i++) seen.add(r.int(1, 3));
    expect([...seen].sort()).toEqual([1, 2, 3]);
  });
});

describe('hash01', () => {
  it('is a stable value in [0, 1) for the same inputs', () => {
    expect(hash01(3, 4)).toBe(hash01(3, 4));
    expect(hash01(3, 4)).toBeGreaterThanOrEqual(0);
    expect(hash01(3, 4)).toBeLessThan(1);
  });
});

describe('deriveRng', () => {
  it('keeps the exact streams of M1–M4 (salts must never change)', () => {
    const legacy = { terrain: 0, runtime: 0x9e3779b9, terrainRefuge: 0x2c1b3c6d, deer: 0x2545f491, owlets: 0x51ed270b, weather: 0x5eeda10a } as const;
    for (const seed of [0, 1, 7, 42, 0xffffffff]) {
      for (const [stream, salt] of Object.entries(legacy) as [RngStream, number][]) {
        const a = deriveRng(seed, stream);
        const b = createRng(seed ^ salt);
        for (let i = 0; i < 5; i++) expect(a.next()).toBe(b.next());
      }
    }
  });
});
