import { describe, expect, it } from 'vitest';
import { ART } from '../../config';
import { PROP_BOULDER, PROP_LOG, chunkProps, inRunBand, propAllowed, type PropSpec, type PropTerrain } from './props';
import { meander } from './terrain';

const P = ART.PROPS;

function terrain(water: number[] = [], refuges: { x0: number; x1: number }[] = []): PropTerrain {
  return { inRange: (c) => c >= 0 && c < 2000, isWater: (c) => water.includes(c), refuges };
}

describe('props placement', () => {
  it('produces the same props for the same chunk and seed, and different props for another seed', () => {
    const a = chunkProps(3, 42);
    expect(chunkProps(3, 42)).toEqual(a);
    expect(a.length).toBeGreaterThan(0);
    expect(chunkProps(3, 43)).not.toEqual(a);
  });

  it('never places a prop (or a log end) inside the fox run band', () => {
    for (let seed = 1; seed < 6; seed++) {
      for (let c = 0; c < 40; c++) {
        for (const p of chunkProps(c, seed)) {
          expect(inRunBand(p.z)).toBe(false);
          const reach = p.kind === PROP_LOG ? Math.abs(Math.sin(p.yaw)) * p.size * 0.5 + p.r : p.kind === PROP_BOULDER ? p.size * 0.5 : p.r;
          expect(p.z + reach < P.runBand[0] || p.z - reach > P.runBand[1]).toBe(true);
          expect(p.z).toBeGreaterThanOrEqual(P.floorZFar - 2);
        }
      }
    }
  });

  it('keeps fallen logs within ±25° of the run direction and props inside their chunk', () => {
    for (let c = 0; c < 40; c++) {
      for (const p of chunkProps(c, 7)) {
        // Logs may point either way along x: fold the yaw into [-π/2, π/2].
        const yaw = Math.atan(Math.tan(p.yaw));
        if (p.kind === PROP_LOG) expect(Math.abs(yaw)).toBeLessThanOrEqual(P.log.yawMax + 1e-9);
        expect(p.x).toBeGreaterThanOrEqual(c * P.chunkM - 3);
        expect(p.x).toBeLessThan((c + 1) * P.chunkM + 3);
      }
    }
  });

  it('rejects props in water, near refuges and outside the generated world, and logs near water', () => {
    const at = (kind: PropSpec['kind'], x: number, z: number): PropSpec => ({ kind, x, z, size: 1, r: 0.2, yaw: 0, h: 0.5 });
    const col = (x: number, z: number): number => Math.floor(x - meander(z));
    const rock = at(PROP_BOULDER, 100.5, -8);
    expect(propAllowed(rock, terrain())).toBe(true);
    expect(propAllowed(rock, terrain([col(100.5, -8)]))).toBe(false);
    expect(propAllowed(rock, terrain([], [{ x0: 104, x1: 110 }]))).toBe(false);
    expect(propAllowed(at(PROP_BOULDER, 0.2, -8), terrain())).toBe(false);
    const log = at(PROP_LOG, 100.5, -8);
    expect(propAllowed(log, terrain([col(100.5, -8) + 8]))).toBe(false);
    expect(propAllowed(rock, terrain([col(100.5, -8) + 8]))).toBe(true);
  });
});
