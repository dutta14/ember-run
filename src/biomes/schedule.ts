/** A registry key. Kept as string so a biome added only in tests needs no type edit; the registries are checked against each other (P5). */
export type BiomeId = string;

/** Biome k (k ≥ 0) covers world x in [k·lengthM, (k+1)·lengthM), biome 0 from −∞; its id is cycle[k % cycle.length]. */
export interface BiomeSchedule {
  readonly cycle: readonly BiomeId[];
  readonly lengthM: number;
  /** Blend zone at the start of every biome after the first: [k·lengthM, k·lengthM + transitionM). */
  readonly transitionM: number;
}

/** a, b: indices into `cycle`; t ∈ [0, 1). t === 0 means "pure a" (b === a, or the first metre of a zone). Reused, never allocated per call. */
export interface BiomeBlend {
  a: number;
  b: number;
  t: number;
}

/** The production schedule in M7: pine everywhere. M17 changes this line (architecture §4.4). */
export const PINE_ONLY: BiomeSchedule = { cycle: ['pine'], lengthM: 1500, transitionM: 240 };

/** Local so `biomes/` stays a leaf (no import from render). C¹ at both ends: blended terrain has no slope kink. */
function smoothstep(u: number): number {
  return u * u * (3 - 2 * u);
}

/** Where x sits in the schedule, written into `out`. O(1), no allocation, no random draws. */
export function blendAt(s: BiomeSchedule, x: number, out: BiomeBlend): BiomeBlend {
  const n = s.cycle.length;
  const k = Math.max(0, Math.floor(x / s.lengthM));
  const into = x - k * s.lengthM;
  const cur = k % n;
  if (k > 0 && into < s.transitionM) {
    const prev = (k - 1) % n;
    if (s.cycle[prev] !== s.cycle[cur]) {
      out.a = prev;
      out.b = cur;
      out.t = smoothstep(into / s.transitionM);
      return out;
    }
  }
  out.a = cur;
  out.b = cur;
  out.t = 0;
  return out;
}

/** Stable a-or-b choice for a placed item: b with probability t, from an integer hash of `key` (no random draws). */
export function pickSide(blend: BiomeBlend, key: number): number {
  if (blend.t === 0) return blend.a;
  let h = Math.imul(key | 0, 0x9e3779b1);
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296 < blend.t ? blend.b : blend.a;
}

/** Throws on an empty cycle, transitionM ≤ 0, or lengthM ≤ transitionM. */
export function validateSchedule(s: BiomeSchedule): void {
  if (s.cycle.length === 0) throw new Error('Biome schedule cycle is empty');
  if (!(s.transitionM > 0)) throw new Error(`Biome schedule transitionM must be > 0 (got ${s.transitionM}, lengthM ${s.lengthM})`);
  if (!(s.lengthM > s.transitionM)) throw new Error(`Biome schedule lengthM must exceed transitionM (got lengthM ${s.lengthM}, transitionM ${s.transitionM})`);
}
