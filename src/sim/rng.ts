import { createRng, type Rng } from '../kernel/rng';

/**
 * Independent per-system streams from one run seed. Each new system takes its own stream (a new row) so the draw
 * order of every existing stream, and therefore every existing seed, is unchanged. Never edit a salt value.
 */
export const RNG_STREAMS = {
  /** Terrain layout (trees, gaps, refuge spacing): the bare seed. */
  terrain: 0,
  /** Run-time sim randomness (fire, director, followers). */
  runtime: 0x9e3779b9,
  /** Rock-vs-stream refuge kind (M4 A5). */
  terrainRefuge: 0x2c1b3c6d,
  /** Deer spawns (M4). */
  deer: 0x2545f491,
  /** Owlet spawns (M4). */
  owlets: 0x51ed270b,
  /** Wind shifts (M4 A10). */
  weather: 0x5eeda10a,
} as const satisfies Record<string, number>;

export type RngStream = keyof typeof RNG_STREAMS;

/** The one way to make a seeded stream: `createRng(seed ^ salt)`, unsigned (the exact seeds of M1–M4). */
export function deriveRng(seed: number, stream: RngStream): Rng {
  return createRng((seed ^ RNG_STREAMS[stream]) >>> 0);
}
