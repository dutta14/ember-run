import type { BiomeGameplay } from '../biomes/gameplay';
import type { BiomeSampler } from '../biomes/sampler';
import { DEER, TERRAIN, WORLD } from '../config/rules/world';
import type { Ground } from '../kernel/ground';
import type { DropZone } from '../kernel/zone';
import { fbm1D, valueNoise1D } from './noise';
import { REFUGE_TERRAIN, TERRAIN_REFUGE_KINDS, pickTerrainKind, terrainRowOf, type RefugeSurface, type TerrainRefugeDef } from './refugeTerrain';
import type { Rng } from '../kernel/rng';
import { deriveRng } from './rng';
import type { RefugeKind } from './types';


/** A refuge is a kernel drop zone: its span is `[x0, x1)`. */
interface RefugeDefBase extends DropZone {
  /** Unique id (A9). Terrain refuges count up from 0; runtime ones from `RUNTIME_ID_BASE` (refugeRegistry.ts). */
  id: number;
  /** First refuge column (inclusive). */
  x0: number;
  /** One past the last refuge column (exclusive). */
  x1: number;
  bedY: number;
  /** The surface sheltered animals rest on: water for a stream, the slab top for rocks, the ash for a meadow. */
  waterY: number;
}

/** What each kind's def carries beyond the base (A9: one typed row per kind). */
interface RefugeDefExtras {
  stream: Record<never, never>;
  /**
   * `shelter`: the crack's mouth `[x0, x1)` inside the span, where the line commits and shelters. `mass`: the drawn
   * outcrop (height above the trail and depth back from it, in metres, and a facet seed); render only, the sim never reads it.
   */
  rock: {
    shelter: { readonly x0: number; readonly x1: number };
    mass: { readonly height: number; readonly depth: number; readonly seed: number };
  };
  /** `burntAt`: fire time the span's last column finished burning (smoulder age, A8). */
  meadow: { burntAt: number };
}

/** The def of a refuge of kind `K`. */
export type RefugeDefOf<K extends RefugeKind> = RefugeDefBase & { kind: K } & RefugeDefExtras[K];

export type RefugeDef = { [K in RefugeKind]: RefugeDefOf<K> }[RefugeKind];

/** Refuge kinds the terrain generator places. */
export type TerrainRefugeKind = Exclude<RefugeKind, 'meadow'>;

interface Tree {
  x: number;
  col: number;
  height: number;
  trunkW: number;
}

/** Growable Float32Array/Uint8Array pair helpers. */
function growF32(a: Float32Array, size: number): Float32Array {
  const b = new Float32Array(size);
  b.set(a);
  return b;
}
function growU8(a: Uint8Array, size: number): Uint8Array {
  const b = new Uint8Array(size);
  b.set(a);
  return b;
}

/**
 * Lazily generated 1-m column heightfield with fuel and features.
 * Columns are addressed by integer world x (may be negative down to WORLD.MIN_X).
 */
export class Terrain implements Ground {
  readonly seed: number;
  readonly minCol = WORLD.MIN_X;
  readonly refuges: TerrainRefugeDef[] = [];
  readonly trees: Tree[] = [];
  readonly rabbitSpawns: number[] = [];
  /** M4: deer spawn x positions (own RNG stream, so adding them left every seed's layout unchanged). */
  readonly deerSpawns: number[] = [];

  height: Float32Array = new Float32Array(0);
  water: Uint8Array = new Uint8Array(0);
  /** M4 A5: terrain refuge kind per column, `TERRAIN_REFUGE_KINDS` index + 1 (0 = none). */
  refugeKindAt: Uint8Array = new Uint8Array(0);
  groundFuel: Float32Array = new Float32Array(0);
  shrubFuel: Float32Array = new Float32Array(0);
  canopyFuel: Float32Array = new Float32Array(0);
  moisture: Float32Array = new Float32Array(0);
  /** Index into `trees` + 1 for tree columns, else 0. */
  treeAt: Int32Array = new Int32Array(0);

  /** One past the last generated column. */
  generatedTo: number;
  private capacity = 0;
  private readonly rng: Rng;
  private readonly kindRng: Rng;
  private nextTreeX: number;
  private nextRabbitX: number = TERRAIN.FIRST_RABBIT_X;
  private readonly deerRng: Rng;
  private nextDeerX: number;
  private nextStream: TerrainRefugeDef;
  private lastTerrainKind: TerrainRefugeKind | null = null;

  /** `biome`: the world's gameplay sampler (architecture §4.3). Columns read it, never a config constant. */
  constructor(
    seed: number,
    readonly biome: BiomeSampler<BiomeGameplay>,
  ) {
    this.seed = seed >>> 0;
    this.rng = deriveRng(this.seed, 'terrain');
    // Separate streams (rng.ts RNG_STREAMS) keep the main terrain stream, and every seed's layout, unchanged.
    this.kindRng = deriveRng(this.seed, 'terrainRefuge');
    this.deerRng = deriveRng(this.seed, 'deer');
    this.nextDeerX = DEER.FIRST_X + this.deerRng.int(0, DEER.GAP_MIN / 4);
    this.generatedTo = this.minCol;
    this.nextTreeX = this.minCol + 1;
    this.nextStream = this.planStream(TERRAIN.FIRST_STREAM_X + this.rng.int(-4, 4));
    this.ensure(WORLD.FOX_START_X + WORLD.GENERATE_AHEAD);
  }

  /** Array index for a world column. */
  idx(col: number): number {
    return col - this.minCol;
  }

  inRange(col: number): boolean {
    return col >= this.minCol && col < this.generatedTo;
  }

  /**
   * Deterministic base height before streams are carved. Across a transition the two biomes' heights blend, never
   * their parameters (octaves are integers; architecture §5.1 rule 2); a pure position computes only biome a's.
   */
  baseHeight(x: number): number {
    const b = this.biome.blendAt(x);
    const hA = this.shapeHeight(x, this.biome.def(b.a).shape);
    if (b.t === 0) return hA;
    return hA * (1 - b.t) + this.shapeHeight(x, this.biome.def(b.b).shape) * b.t;
  }

  /** One biome's base height: the pre-M7 formula, operand order unchanged (P1/P3 pin it bit for bit). */
  private shapeHeight(x: number, sh: BiomeGameplay['shape']): number {
    const hills = fbm1D(x / sh.HILL_WAVELENGTH, this.seed, sh.HILL_OCTAVES, 0.5) * sh.HILL_AMP;
    const bumps = valueNoise1D(x / sh.BUMP_WAVELENGTH, this.seed ^ 0x5bd1e995) * sh.BUMP_AMP;
    const raw = hills + bumps;
    const anchor = fbm1D(TERRAIN.FLAT_END / sh.HILL_WAVELENGTH, this.seed, sh.HILL_OCTAVES, 0.5) * sh.HILL_AMP;
    if (x <= TERRAIN.FLAT_END) return 0;
    const t = Math.min(1, (x - TERRAIN.FLAT_END) / TERRAIN.FLAT_BLEND);
    const s = t * t * (3 - 2 * t);
    return (raw - anchor) * s;
  }

  private planStream(x0: number): TerrainRefugeDef {
    const r = this.biome.at(x0).refuges;
    // The main-stream width draw always happens, so the main RNG sequence doesn't depend on the kind.
    const streamW = this.rng.int(r.STREAM_W_MIN, r.STREAM_W_MAX);
    const kind = pickTerrainKind(x0, this.lastTerrainKind, this.kindRng, r);
    const def = REFUGE_TERRAIN[kind].plan({ id: this.refuges.length, x0, streamW, kindRng: this.kindRng, baseHeight: (x) => this.baseHeight(x) });
    this.lastTerrainKind = kind;
    this.refuges.push(def);
    return def;
  }

  private reserve(cols: number): void {
    if (cols <= this.capacity) return;
    let cap = Math.max(512, this.capacity);
    while (cap < cols) cap *= 2;
    this.height = growF32(this.height, cap);
    this.water = growU8(this.water, cap);
    this.refugeKindAt = growU8(this.refugeKindAt, cap);
    this.groundFuel = growF32(this.groundFuel, cap);
    this.shrubFuel = growF32(this.shrubFuel, cap);
    this.canopyFuel = growF32(this.canopyFuel, cap);
    this.moisture = growF32(this.moisture, cap);
    const t = new Int32Array(cap);
    t.set(this.treeAt);
    this.treeAt = t;
    this.capacity = cap;
  }

  /** Generate columns (in whole chunks) until at least `xMax` exists. */
  ensure(xMax: number): void {
    const target = Math.ceil(xMax) + 4;
    if (target < this.generatedTo) return;
    const chunks = Math.ceil((target - this.generatedTo) / TERRAIN.CHUNK);
    const end = this.generatedTo + chunks * TERRAIN.CHUNK;
    this.reserve(end - this.minCol);
    for (let c = this.generatedTo; c < end; c++) this.generateColumn(c);
    this.generatedTo = end;
  }

  /**
   * Around the last few terrain refuges: distance to the nearest wet one (0 inside it) and
   * whether a tree may stand here (beyond every kind's `treeClearM`).
   */
  private nearRefuges(c: number): { dWet: number; treeOk: boolean; apronGround: number | null } {
    let dWet = Infinity;
    let treeOk = true;
    let apronGround: number | null = null;
    for (let i = this.refuges.length - 1; i >= 0 && i >= this.refuges.length - 3; i--) {
      const r = this.refuges[i];
      if (!r) continue;
      const row = terrainRowOf(r);
      const d = c < r.x0 ? r.x0 - c : c >= r.x1 ? c - r.x1 + 1 : 0;
      if (row.surface === 'water') dWet = Math.min(dWet, d);
      if (d <= row.treeClearM) treeOk = false;
      if (row.apron && d > 0 && d <= row.apron.m) apronGround = row.apron.ground(r, c);
    }
    return { dWet, treeOk, apronGround };
  }

  private generateColumn(c: number): void {
    const i = this.idx(c);
    const rng = this.rng;
    // The column's biome, read before any draw. A transition returns the sampler's scratch, valid until the next `at()`.
    let g = this.biome.at(c);
    const s = this.nextStream;
    if (c >= s.x1) {
      // c === s.x1 here: the gap after a stream is read where the stream ends.
      this.nextStream = this.planStream(s.x1 + rng.int(g.refuges.STREAM_GAP_MIN, g.refuges.STREAM_GAP_MAX));
      // planStream read the biome at the next stream's x0 (same scratch): read this column again (decision 13).
      g = this.biome.at(c);
    }

    if (c >= s.x0 && c < s.x1) {
      const row = terrainRowOf(s);
      const wet = row.surface === 'water' ? 1 : 0;
      this.height[i] = row.height(s, this.baseHeight(c), c);
      this.water[i] = wet;
      this.refugeKindAt[i] = TERRAIN_REFUGE_KINDS.indexOf(s.kind) + 1;
      this.moisture[i] = wet;
      this.groundFuel[i] = row.spanGround(s, c);
      this.shrubFuel[i] = 0;
      this.canopyFuel[i] = 0;
      this.treeAt[i] = 0;
      if (this.nextTreeX <= c) this.nextTreeX = s.x1 + 1;
      if (this.nextRabbitX <= c) this.nextRabbitX = s.x1 + 3;
      if (this.nextDeerX <= c) this.nextDeerX = s.x1 + 3;
      return;
    }

    this.height[i] = this.baseHeight(c);
    this.water[i] = 0;
    const { dWet: dWater, treeOk, apronGround } = this.nearRefuges(c);
    const riparian = dWater <= TERRAIN.RIPARIAN_ZONE;
    this.moisture[i] = riparian ? g.moisture.RIPARIAN_MOISTURE : rng.range(g.moisture.MOISTURE_MIN, g.moisture.MOISTURE_MAX);
    this.groundFuel[i] = rng.range(g.fuel.GRASS_MIN, g.fuel.GRASS_MAX);
    const stand = c < TERRAIN.START_STAND_TO;
    this.shrubFuel[i] = stand || rng.chance(g.fuel.SHRUB_CHANCE) ? rng.range(g.fuel.SHRUB_MIN, g.fuel.SHRUB_MAX) : 0;
    this.canopyFuel[i] = 0;
    this.treeAt[i] = 0;

    if (c >= this.nextTreeX && treeOk) {
      const height = rng.range(g.fuel.TREE_H_MIN, g.fuel.TREE_H_MAX);
      const tree: Tree = { x: c + 0.5, col: c, height, trunkW: 0.22 + height * 0.025 };
      this.trees.push(tree);
      this.treeAt[i] = this.trees.length;
      this.canopyFuel[i] = rng.range(g.fuel.CANOPY_MIN, g.fuel.CANOPY_MAX);
      const nearBank = dWater <= TERRAIN.BANK_ZONE;
      this.nextTreeX =
        c +
        (stand
          ? rng.int(2, 3)
          : nearBank
            ? rng.int(g.fuel.BANK_TREE_GAP_MIN, g.fuel.BANK_TREE_GAP_MAX)
            : rng.int(g.fuel.TREE_GAP_MIN, g.fuel.TREE_GAP_MAX));
    } else if (c >= this.nextTreeX) {
      this.nextTreeX = c + 1;
    }

    // A rock's apron: thin fuel written over this column's draws (the main RNG sequence is unchanged by it).
    if (apronGround !== null) {
      this.groundFuel[i] = apronGround;
      this.shrubFuel[i] = 0;
    }

    if (c >= this.nextRabbitX) {
      this.rabbitSpawns.push(c + 0.5);
      this.nextRabbitX = c + rng.int(g.wildlife.RABBIT_GAP_MIN, g.wildlife.RABBIT_GAP_MAX);
    }
    if (c >= this.nextDeerX) {
      this.deerSpawns.push(c + 0.5);
      this.nextDeerX = c + this.deerRng.int(DEER.GAP_MIN, DEER.GAP_MAX);
    }
  }

  private h(col: number): number {
    if (col < this.minCol) return this.height[0] ?? 0;
    if (col >= this.generatedTo) return this.height[this.idx(this.generatedTo - 1)] ?? 0;
    return this.height[this.idx(col)] ?? 0;
  }

  /** Ground height at world x (linear interpolation between column samples). */
  heightAt(x: number): number {
    const c = Math.floor(x);
    const f = x - c;
    const a = this.h(c);
    const b = this.h(c + 1);
    return a + (b - a) * f;
  }

  /** Rise over run at x (positive = uphill to the right). */
  slopeAt(x: number): number {
    const c = Math.floor(x);
    return this.h(c + 1) - this.h(c);
  }

  isWater(col: number): boolean {
    return this.inRange(col) && this.water[this.idx(col)] === 1;
  }

  /** A stream's surface sits this far over its bed. A getter, so `Terrain`'s own keys are unchanged. */
  get waterDepth(): number {
    return TERRAIN.WATER_DEPTH;
  }

  /** The surface of the terrain refuge at `col` (render ground), or null. */
  refugeSurface(col: number): RefugeSurface | null {
    if (!this.inRange(col)) return null;
    const kind = TERRAIN_REFUGE_KINDS[(this.refugeKindAt[this.idx(col)] ?? 0) - 1];
    return kind ? REFUGE_TERRAIN[kind].surface : null;
  }

  treeAtCol(col: number): Tree | null {
    if (!this.inRange(col)) return null;
    const t = this.treeAt[this.idx(col)] ?? 0;
    return t > 0 ? (this.trees[t - 1] ?? null) : null;
  }
}
