import type { BiomeGameplay } from '../biomes/gameplay';
import { REFUGE_KINDS } from '../config/rules/animals';
import { TERRAIN } from '../config/rules/world';
import { hash01, type Rng } from '../kernel/rng';
import type { RefugeDefOf, RockBoulder, TerrainRefugeKind } from './terrain';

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
  },
  rock: {
    placement: {
      get fromX(): number {
        return R.FROM_X;
      },
      chanceOf: (refuges) => refuges.ROCK_CHANCE,
    },
    // A5: a granite outcrop (2–3 flat-topped boulders) with no fuel, no water and no trees.
    plan: ({ id, x0, kindRng, baseHeight }) => {
      const x1 = x0 + kindRng.int(R.W_MIN, R.W_MAX);
      const boulders = planBoulders(id, x0, x1, baseHeight);
      const top = Math.max(...boulders.map((b) => b.top));
      return { kind: 'rock', id, x0, x1, bedY: top, waterY: top, boulders };
    },
    height: (def, base, col) => boulderAt(def.boulders, col)?.top ?? base,
    surface: 'slab',
    get treeClearM(): number {
      return R.CLEAR_M;
    },
  },
};

/**
 * The outcrop's blocks: hashed from the refuge id (no RNG draws, so no seed's stream moves). Each
 * is at least 2 columns, rises `RAISE_MIN…RAISE_MAX` over its highest ground, and steps at most
 * `MAX_STEP` from its neighbour.
 */
function planBoulders(id: number, x0: number, x1: number, baseHeight: (x: number) => number): RockBoulder[] {
  const n = x1 - x0 >= R.THREE_FROM_W ? 3 : 2;
  const out: RockBoulder[] = [];
  let a = x0;
  for (let i = 0; i < n; i++) {
    const left = x1 - a;
    const rest = n - i - 1;
    const want = Math.round(left / (rest + 1) + (hash01(id, i) - 0.5) * 1.5);
    const b = rest === 0 ? x1 : a + Math.min(left - 2 * rest, Math.max(2, want));
    let ground = -Infinity;
    let foot = Infinity;
    for (let c = a - 1; c <= b; c++) {
      const h = baseHeight(c);
      ground = Math.max(ground, h);
      foot = Math.min(foot, h);
    }
    let top = ground + R.RAISE_MIN + hash01(id, i + 7) * (R.RAISE_MAX - R.RAISE_MIN);
    const prev = out[i - 1];
    if (prev) top = Math.max(ground + R.RAISE_MIN * 0.75, Math.min(prev.top + R.MAX_STEP, Math.max(prev.top - R.MAX_STEP, top)));
    out.push({ x0: a, x1: b, top, foot });
    a = b;
  }
  return out;
}

/** The boulder over column `col`, if any. */
export function boulderAt(boulders: readonly RockBoulder[], col: number): RockBoulder | null {
  for (const b of boulders) if (col >= b.x0 && col < b.x1) return b;
  return null;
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
