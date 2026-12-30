import type { BiomeGameplay } from '../biomes/gameplay';
import { REFUGE_KINDS } from '../config/rules/animals';
import { TERRAIN } from '../config/rules/world';
import { hash01, type Rng } from '../kernel/rng';
import type { RefugeDefOf, TerrainRefugeKind } from './terrain';

/** A terrain refuge as the generator plans it (meadows are made at runtime, never here). */
export type TerrainRefugeDef = { [K in TerrainRefugeKind]: RefugeDefOf<K> }[TerrainRefugeKind];

/** What a span's columns are made of; renderers pick ground by this, never by kind. */
export type RefugeSurface = 'water' | 'slab';

interface RefugePlanCtx {
  readonly id: number;
  readonly x0: number;
  /** The main-stream width draw (always made, so the main RNG sequence doesn't depend on kind). */
  readonly streamW: number;
  /** The refuge-kind RNG stream: kind-specific draws come from here only. */
  readonly kindRng: Rng;
  baseHeight(x: number): number;
}

/**
 * Per-kind terrain generation (A5). The only place the generator differs by kind: an M5 pond is
 * one more row. `placement` null marks the default kind (the stream).
 */
interface RefugeTerrainRow<K extends TerrainRefugeKind = TerrainRefugeKind> {
  /** `chanceOf`: this kind's share of eligible slots, read from the biome at the slot. */
  readonly placement: { readonly fromX: number; chanceOf(refuges: BiomeGameplay['refuges']): number } | null;
  plan(ctx: RefugePlanCtx): RefugeDefOf<K>;
  /** Column height inside the span; `base` is column `col`'s base height. */
  height(def: RefugeDefOf<K>, base: number, col: number): number;
  readonly surface: RefugeSurface;
  /** No trees within this many metres of the span. */
  readonly treeClearM: number;
  /** Ground fuel of span column `col` (shrub and canopy are always 0 in a span). */
  spanGround(def: RefugeDefOf<K>, col: number): number;
  /**
   * Thin fuel either side of the span: `m` metres wide, ground from `ground`, shrub and canopy 0. Written after the
   * column's main draws, so the main RNG sequence doesn't depend on it. Null: the biome's fuel runs up to the span.
   */
  readonly apron: { readonly m: number; ground(def: RefugeDefOf<K>, col: number): number } | null;
}

const R = REFUGE_KINDS.rock;

export const REFUGE_TERRAIN: { readonly [K in TerrainRefugeKind]: RefugeTerrainRow<K> } = {
  stream: {
    placement: null,
    plan: ({ id, x0, streamW, baseHeight }) => {
      const x1 = x0 + streamW;
      const bedY = Math.min(baseHeight(x0 - 1), baseHeight(x1)) - TERRAIN.STREAM_DIP;
      return { kind: 'stream', id, x0, x1, bedY, waterY: bedY + TERRAIN.WATER_DEPTH };
    },
    height: (def) => def.bedY,
    surface: 'water',
    treeClearM: 1,
    spanGround: () => 0,
    apron: null,
  },
  rock: {
    placement: {
      get fromX(): number {
        return R.FROM_X;
      },
      chanceOf: (refuges) => refuges.ROCK_CHANCE,
    },
    // M9.98: a granite outcrop beside a flat trail, with a crack (the shelter mouth) the line crawls into.
    plan: ({ id, x0, kindRng, baseHeight }) => {
      const span = kindRng.int(R.SPAN_MIN, R.SPAN_MAX);
      const sx0 = x0 + kindRng.int(R.MOUTH_INSET, span - R.MOUTH_INSET - R.MOUTH_W);
      const shelter = { x0: sx0, x1: sx0 + R.MOUTH_W };
      const floor = baseHeight((shelter.x0 + shelter.x1) / 2);
      return { kind: 'rock', id, x0, x1: x0 + span, bedY: floor, waterY: floor, shelter, mass: rockMass(id, x0) };
    },
    height: (_def, base) => base,
    surface: 'slab',
    get treeClearM(): number {
      return R.CLEAR_M;
    },
    spanGround: (def, col) => R.SPAN_GROUND_MIN + (R.SPAN_GROUND_MAX - R.SPAN_GROUND_MIN) * rockColumnHash(def.id, col),
    apron: {
      get m(): number {
        return R.APRON_M;
      },
      ground: (def, col) => R.APRON_GROUND_MIN + (R.APRON_GROUND_MAX - R.APRON_GROUND_MIN) * rockColumnHash(def.id, col),
    },
  },
};

/** Spreads refuge ids across the hash so neighbouring rocks don't share a fuel pattern. */
const ROCK_HASH_K = 7919;

/**
 * Rock column hash `h` in [0, 1): the span and apron fuel load (sim) and the drawn bare patches (render, `h` below
 * `BARE_DRAW_BELOW`) read the same value, so the art's bare stone sits on the sim's thinnest fuel. No RNG draws.
 */
export function rockColumnHash(id: number, col: number): number {
  return hash01(id * ROCK_HASH_K, col);
}

/**
 * The drawn mass (render only): hashed from the id and the outcrop's start, so it costs no RNG draw, nothing in the sim
 * reads it, and rock #2 on one seed doesn't copy rock #2 on another.
 */
function rockMass(id: number, x0: number): { height: number; depth: number; seed: number } {
  const k = id * ROCK_HASH_K + x0 * 31 + 1;
  return {
    height: R.MASS_HEIGHT_MIN + (R.MASS_HEIGHT_MAX - R.MASS_HEIGHT_MIN) * hash01(k, 1),
    depth: R.MASS_DEPTH_MIN + (R.MASS_DEPTH_MAX - R.MASS_DEPTH_MIN) * hash01(k, 2),
    seed: Math.floor(hash01(k, 3) * 0x7fffffff),
  };
}

/** The terrain row for `def`, typed so it takes that def. */
export function terrainRowOf<K extends TerrainRefugeKind>(def: RefugeDefOf<K>): RefugeTerrainRow<K> {
  return REFUGE_TERRAIN[def.kind];
}

/** Terrain kinds in code order: `Terrain.refugeKindAt` stores index + 1 (0 = no refuge). */
export const TERRAIN_REFUGE_KINDS: readonly TerrainRefugeKind[] = ['stream', 'rock'];

/**
 * The kind of the refuge slot at `x0`. Placed kinds roll once (from `kindRng`, only once any is
 * eligible) against their summed chances; the same placed kind never comes twice in a row.
 * `refuges`: the biome at `x0` (its chances).
 */
export function pickTerrainKind(x0: number, prev: TerrainRefugeKind | null, kindRng: Rng, refuges: BiomeGameplay['refuges']): TerrainRefugeKind {
  const eligible = TERRAIN_REFUGE_KINDS.filter((k) => {
    const p = REFUGE_TERRAIN[k].placement;
    return p !== null && x0 >= p.fromX;
  });
  if (eligible.length === 0) return 'stream';
  const roll = kindRng.next();
  let acc = 0;
  for (const k of eligible) {
    acc += REFUGE_TERRAIN[k].placement?.chanceOf(refuges) ?? 0;
    if (roll < acc) return k === prev ? 'stream' : k;
  }
  return 'stream';
}
