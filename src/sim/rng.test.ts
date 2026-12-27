import { createRng } from '../kernel/rng';
import { deriveRng, type RngStream } from './rng';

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
