/** Seeded PRNG (mulberry32). The only source of randomness allowed in `sim/`. */
export interface Rng {
  /** Uniform in [0, 1). */
  next(): number;
  /** Uniform in [a, b). */
  range(a: number, b: number): number;
  /** Integer in [a, b] inclusive. */
  int(a: number, b: number): number;
  chance(p: number): boolean;
  pick<T>(items: readonly T[]): T;
  /** Current internal state, for snapshots and determinism checks. */
  state(): number;
}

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

export function createRng(seed: number): Rng {
  let s = seed >>> 0;
  const next = (): number => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    range: (a, b) => a + (b - a) * next(),
    int: (a, b) => a + Math.floor(next() * (b - a + 1)),
    chance: (p) => next() < p,
    pick: <T>(items: readonly T[]): T => {
      if (items.length === 0) throw new Error('pick from empty list');
      return items[Math.floor(next() * items.length)] as T;
    },
    state: () => s,
  };
}

/** Stateless integer hash → [0, 1). Used for deterministic, order-independent detail. */
export function hash01(a: number, b = 0): number {
  let h = (Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
