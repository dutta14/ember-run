import { TERRAIN, WORLD } from '../config';
import { fbm1D, valueNoise1D } from './noise';
import { createRng, type Rng } from './rng';

export interface RefugeDef {
  id: number;
  /** First water column (inclusive). */
  x0: number;
  /** One past the last water column (exclusive). */
  x1: number;
  bedY: number;
  waterY: number;
}

export interface Tree {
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
export class Terrain {
  readonly seed: number;
  readonly minCol = WORLD.MIN_X;
  readonly refuges: RefugeDef[] = [];
  readonly trees: Tree[] = [];
  readonly rabbitSpawns: number[] = [];

  height: Float32Array = new Float32Array(0);
  water: Uint8Array = new Uint8Array(0);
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
  private nextTreeX: number;
  private nextRabbitX: number = TERRAIN.FIRST_RABBIT_X;
  private nextStream: RefugeDef;

  constructor(seed: number) {
    this.seed = seed >>> 0;
    this.rng = createRng(this.seed);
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

  /** Deterministic base height before streams are carved. */
  baseHeight(x: number): number {
    const hills = fbm1D(x / TERRAIN.HILL_WAVELENGTH, this.seed, TERRAIN.HILL_OCTAVES, 0.5) * TERRAIN.HILL_AMP;
    const bumps = valueNoise1D(x / TERRAIN.BUMP_WAVELENGTH, this.seed ^ 0x5bd1e995) * TERRAIN.BUMP_AMP;
    const raw = hills + bumps;
    const anchor = fbm1D(TERRAIN.FLAT_END / TERRAIN.HILL_WAVELENGTH, this.seed, TERRAIN.HILL_OCTAVES, 0.5) * TERRAIN.HILL_AMP;
    if (x <= TERRAIN.FLAT_END) return 0;
    const t = Math.min(1, (x - TERRAIN.FLAT_END) / TERRAIN.FLAT_BLEND);
    const s = t * t * (3 - 2 * t);
    return (raw - anchor) * s;
  }

  private planStream(x0: number): RefugeDef {
    const width = this.rng.int(TERRAIN.STREAM_W_MIN, TERRAIN.STREAM_W_MAX);
    const x1 = x0 + width;
    const bank = Math.min(this.baseHeight(x0 - 1), this.baseHeight(x1));
    const bedY = bank - TERRAIN.STREAM_DIP;
    const def: RefugeDef = { id: this.refuges.length, x0, x1, bedY, waterY: bedY + TERRAIN.WATER_DEPTH };
    this.refuges.push(def);
    return def;
  }

  private reserve(cols: number): void {
    if (cols <= this.capacity) return;
    let cap = Math.max(512, this.capacity);
    while (cap < cols) cap *= 2;
    this.height = growF32(this.height, cap);
    this.water = growU8(this.water, cap);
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

  private distanceToWater(c: number): number {
    let best = Infinity;
    for (let i = this.refuges.length - 1; i >= 0 && i >= this.refuges.length - 3; i--) {
      const r = this.refuges[i];
      if (!r) continue;
      if (c < r.x0) best = Math.min(best, r.x0 - c);
      else if (c >= r.x1) best = Math.min(best, c - r.x1 + 1);
      else return 0;
    }
    return best;
  }

  private generateColumn(c: number): void {
    const i = this.idx(c);
    const rng = this.rng;
    const s = this.nextStream;
    if (c >= s.x1) this.nextStream = this.planStream(s.x1 + rng.int(TERRAIN.STREAM_GAP_MIN, TERRAIN.STREAM_GAP_MAX));

    const inWater = c >= s.x0 && c < s.x1;
    if (inWater) {
      this.height[i] = s.bedY;
      this.water[i] = 1;
      this.moisture[i] = 1;
      this.groundFuel[i] = 0;
      this.shrubFuel[i] = 0;
      this.canopyFuel[i] = 0;
      if (this.nextTreeX <= c) this.nextTreeX = s.x1 + 1;
      if (this.nextRabbitX <= c) this.nextRabbitX = s.x1 + 3;
      return;
    }

    this.height[i] = this.baseHeight(c);
    this.water[i] = 0;
    const dWater = this.distanceToWater(c);
    const riparian = dWater <= TERRAIN.RIPARIAN_ZONE;
    this.moisture[i] = riparian ? TERRAIN.RIPARIAN_MOISTURE : rng.range(TERRAIN.MOISTURE_MIN, TERRAIN.MOISTURE_MAX);
    this.groundFuel[i] = rng.range(TERRAIN.GRASS_MIN, TERRAIN.GRASS_MAX);
    const stand = c < TERRAIN.START_STAND_TO;
    this.shrubFuel[i] = stand || rng.chance(TERRAIN.SHRUB_CHANCE) ? rng.range(TERRAIN.SHRUB_MIN, TERRAIN.SHRUB_MAX) : 0;
    this.canopyFuel[i] = 0;
    this.treeAt[i] = 0;

    if (c >= this.nextTreeX && dWater > 1) {
      const height = rng.range(TERRAIN.TREE_H_MIN, TERRAIN.TREE_H_MAX);
      const tree: Tree = { x: c + 0.5, col: c, height, trunkW: 0.22 + height * 0.025 };
      this.trees.push(tree);
      this.treeAt[i] = this.trees.length;
      this.canopyFuel[i] = rng.range(TERRAIN.CANOPY_MIN, TERRAIN.CANOPY_MAX);
      const nearBank = dWater <= TERRAIN.BANK_ZONE;
      this.nextTreeX =
        c +
        (stand
          ? rng.int(2, 3)
          : nearBank
            ? rng.int(TERRAIN.BANK_TREE_GAP_MIN, TERRAIN.BANK_TREE_GAP_MAX)
            : rng.int(TERRAIN.TREE_GAP_MIN, TERRAIN.TREE_GAP_MAX));
    } else if (c >= this.nextTreeX) {
      this.nextTreeX = c + 1;
    }

    if (c >= this.nextRabbitX) {
      this.rabbitSpawns.push(c + 0.5);
      this.nextRabbitX = c + rng.int(TERRAIN.RABBIT_GAP_MIN, TERRAIN.RABBIT_GAP_MAX);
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

  refugeAtCol(col: number): RefugeDef | null {
    for (const r of this.refuges) {
      if (col >= r.x0 && col < r.x1) return r;
      if (r.x0 > col) break;
    }
    return null;
  }

  treeAtCol(col: number): Tree | null {
    if (!this.inRange(col)) return null;
    const t = this.treeAt[this.idx(col)] ?? 0;
    return t > 0 ? (this.trees[t - 1] ?? null) : null;
  }
}
