import { describe, expect, it } from 'vitest';
import { BiomeSampler } from './sampler';
import { blendAt, pickSide, validateSchedule, type BiomeBlend, type BiomeSchedule } from './schedule';

const PQ: BiomeSchedule = { cycle: ['p', 'q'], lengthM: 1000, transitionM: 240 };
const fresh = (): BiomeBlend => ({ a: -1, b: -1, t: -1 });
const at = (s: BiomeSchedule, x: number): BiomeBlend => blendAt(s, x, fresh());
const smooth = (u: number): number => u * u * (3 - 2 * u);

/** A tiny registry: the sampler is generic, so plain `{ v }` rows exercise it without the gameplay mixer. */
interface Row {
  v: number;
  pair: readonly [number, number];
}
const ROWS: Record<string, Row> = { p: { v: 0, pair: [0, 0] }, q: { v: 10, pair: [10, 10] } };
const mixRow = (a: Row, b: Row, t: number, out: Row): void => {
  out.v = a.v * (1 - t) + b.v * t;
};

describe('blendAt', () => {
  it('is pure biome 0 behind the start and through the first biome', () => {
    for (const x of [-1e6, -60, 0, 500, 999.999]) expect(at(PQ, x)).toEqual({ a: 0, b: 0, t: 0 });
  });

  it('is the pure previous biome exactly on a boundary', () => {
    const b = at(PQ, 1000);
    expect(b.t).toBe(0);
    expect(new BiomeSampler(PQ, ROWS, mixRow).at(1000)).toBe(ROWS.p);
  });

  it('is exactly halfway at the middle of the transition zone', () => {
    expect(at(PQ, 1120)).toEqual({ a: 0, b: 1, t: 0.5 });
  });

  it('is the pure new biome from the end of the zone to the next boundary', () => {
    for (const x of [1240, 1500, 1999.999]) expect(at(PQ, x)).toEqual({ a: 1, b: 1, t: 0 });
  });

  it('wraps the cycle back to biome 0', () => {
    expect(at(PQ, 2120)).toEqual({ a: 1, b: 0, t: 0.5 });
  });

  it('follows smoothstep across the zone and never decreases', () => {
    let prev = -1;
    for (let x = 1000; x < 1240; x++) {
      const { t } = at(PQ, x);
      expect(t).toBeCloseTo(smooth((x - 1000) / 240), 12);
      expect(t).toBeGreaterThanOrEqual(prev);
      prev = t;
    }
  });

  it('never blends between two entries with the same id', () => {
    const pp: BiomeSchedule = { ...PQ, cycle: ['p', 'p'] };
    for (let x = 0; x < 4000; x += 37) expect(at(pp, x).t).toBe(0);
  });

  it('stays finite and in the cycle at very large x', () => {
    const b = at(PQ, 1e9);
    expect([b.a, b.b, b.t].every(Number.isFinite)).toBe(true);
    expect(b.a).toBeGreaterThanOrEqual(0);
    expect(b.b).toBeLessThan(PQ.cycle.length);
  });

  it('is exactly halfway in a zone a million metres out (no float drift in the cycle index)', () => {
    expect(at(PQ, 1e6 + 120)).toEqual({ a: 1, b: 0, t: 0.5 });
    expect(at(PQ, 1e6 + 240)).toEqual({ a: 0, b: 0, t: 0 });
  });

  it('stays the pure previous biome just below every boundary out to 2e8 m', () => {
    const odd: BiomeSchedule = { cycle: ['p', 'q'], lengthM: 333.3, transitionM: 240 };
    for (const s of [PQ, odd]) {
      for (let k = 1; k < 600_000; k += 997) {
        const edge = k * s.lengthM;
        for (const x of [edge - 1e-6 * Math.max(1, edge / 1e4), edge]) {
          const b = at(s, x);
          expect(b.t, `x ${x}`).toBeGreaterThanOrEqual(0);
          expect(b.t, `x ${x}`).toBeLessThan(1e-6);
        }
      }
    }
  });

  it('never blends on a one-biome schedule, boundaries included', () => {
    const one: BiomeSchedule = { ...PQ, cycle: ['q'] };
    for (const x of [-60, 0, 1000, 1120, 2000, 1e6 + 120]) expect(at(one, x)).toEqual({ a: 0, b: 0, t: 0 });
  });

  it('writes into the object it is given', () => {
    const out = fresh();
    expect(blendAt(PQ, 1100, out)).toBe(out);
  });
});

describe('validateSchedule and sampler construction', () => {
  it('rejects an empty cycle', () => {
    expect(() => validateSchedule({ ...PQ, cycle: [] })).toThrow(/cycle.*empty/);
  });

  it('rejects a transition of zero or less, naming both lengths', () => {
    expect(() => validateSchedule({ ...PQ, transitionM: 0 })).toThrow(/0.*1000/);
    expect(() => validateSchedule({ ...PQ, transitionM: -5 })).toThrow(/-5.*1000/);
  });

  it('rejects a biome no longer than its transition, naming both lengths', () => {
    expect(() => validateSchedule({ ...PQ, lengthM: 240 })).toThrow(/240.*240/);
  });

  it('rejects a biome shorter than its transition, naming both lengths', () => {
    expect(() => validateSchedule({ ...PQ, lengthM: 200 })).toThrow('lengthM must exceed transitionM (got lengthM 200, transitionM 240)');
  });

  it('accepts a one-biome cycle', () => {
    expect(() => validateSchedule({ ...PQ, cycle: ['p'] })).not.toThrow();
  });

  it('rejects a cycle id missing from the registry, naming the id', () => {
    expect(() => new BiomeSampler({ ...PQ, cycle: ['p', 'nope'] }, ROWS, mixRow)).toThrow('Unknown biome "nope" in schedule cycle');
  });

  it('validates the schedule when a sampler is built', () => {
    expect(() => new BiomeSampler({ ...PQ, cycle: [] }, ROWS, mixRow)).toThrow(/empty/);
  });
});

describe('BiomeSampler', () => {
  it('returns the registry object itself at a pure position', () => {
    const s = new BiomeSampler(PQ, ROWS, mixRow);
    expect(s.at(-60)).toBe(ROWS.p);
    expect(s.at(1500)).toBe(ROWS.q);
  });

  it('returns the registry objects at x = 0, at the second boundary and after the cycle wraps', () => {
    const s = new BiomeSampler(PQ, ROWS, mixRow);
    expect(s.at(0)).toBe(ROWS.p);
    expect(s.at(-0)).toBe(ROWS.p);
    expect(s.at(1240)).toBe(ROWS.q);
    expect(s.at(2000)).toBe(ROWS.q);
    expect(s.at(2240)).toBe(ROWS.p);
  });

  it('is continuous at both ends of a zone', () => {
    const s = new BiomeSampler(PQ, ROWS, mixRow);
    expect(s.at(1000 + 1e-6).v).toBeCloseTo(0, 9);
    expect(s.at(1240 - 1e-6).v).toBeCloseTo(10, 9);
    expect(s.at(2000 + 1e-6).v).toBeCloseTo(10, 9);
  });

  it('mixes into one reused scratch object inside a transition', () => {
    const s = new BiomeSampler(PQ, ROWS, mixRow);
    const first = s.at(1100);
    const second = s.at(1150);
    expect(second).toBe(first);
    expect(second).not.toBe(ROWS.p);
    expect(second).not.toBe(ROWS.q);
    expect(second.v).toBeCloseTo(10 * smooth(150 / 240), 12);
    expect(second.pair).toHaveLength(2);
  });
});

describe('pickSide', () => {
  it('returns a when t is 0', () => {
    expect(pickSide({ a: 3, b: 4, t: 0 }, 12345)).toBe(3);
  });

  it('gives the same side for the same key and t', () => {
    const blend = { a: 0, b: 1, t: 0.4 };
    for (let key = 0; key < 200; key++) expect(pickSide(blend, key)).toBe(pickSide(blend, key));
  });

  it('never flips back to a once a key picks b as t grows', () => {
    for (let key = 0; key < 500; key++) {
      let seenB = false;
      for (let t = 0.01; t < 1; t += 0.01) {
        const side = pickSide({ a: 0, b: 1, t }, key);
        if (seenB) expect(side).toBe(1);
        seenB ||= side === 1;
      }
    }
  });

  it.each([0.25, 0.5, 0.75])('picks b for a share of about %s of 10,000 consecutive keys', (t) => {
    let b = 0;
    for (let key = 0; key < 10_000; key++) b += pickSide({ a: 0, b: 1, t }, key);
    expect(Math.abs(b / 10_000 - t)).toBeLessThanOrEqual(0.02);
  });
});
