import type { FireTable } from '../biomes/gameplay';
import { LAYERS } from '../config/rules/engine';
import { FIRE } from '../config/rules/fire';
import { backburnSpreadMult, backingRos, capArrival, spreadMult, upwindFactor, windFactor } from './fireBehaviour';
import type { Hazard } from '../kernel/hazard';
import type { Rng } from '../kernel/rng';
import type { Terrain } from './terrain';

export const CELL_UNBURNED = 0;
export const CELL_BURNING = 1;
export const CELL_BURNT = 2;

/** Who lit the fire. Backburns burn cooler and never throw spot fires. */
export const KIND_WILD = 0;
export const KIND_BACKBURN = 1;
export type FireKind = typeof KIND_WILD | typeof KIND_BACKBURN;

interface SpotThrow {
  fromX: number;
  toX: number;
}

/**
 * Typed-array cellular fire along a strip of 1-m columns with three fuel layers
 * (ground, shrub, canopy). Only the active window is simulated each step.
 */
export class FireGrid implements Hazard {
  readonly terrain: Terrain;
  readonly minCol: number;
  fuel: Float32Array = new Float32Array(0);
  fuel0: Float32Array = new Float32Array(0);
  heatWild: Float32Array = new Float32Array(0);
  heatBack: Float32Array = new Float32Array(0);
  state: Uint8Array = new Uint8Array(0);
  kind: Uint8Array = new Uint8Array(0);
  /** Per column: summed exposure intensity of burning layers this step. */
  colIntensity: Float32Array = new Float32Array(0);
  /** Per column: sim time the canopy ignited (−1 never) and the column finished burning (−1 never). */
  canopyIgnitedAt: Float32Array = new Float32Array(0);
  burntAt: Float32Array = new Float32Array(0);
  /** Per column: 1 once trampled (M4 deer). */
  trampled: Uint8Array = new Uint8Array(0);
  /** Per column: backing-creep progress (m) of the ground fire into its upwind neighbour; −1 when not creeping. */
  creep: Float32Array = new Float32Array(0);
  /** Per cell: the (virtual) time the fire reached it, −1 unlit. Drives the ROS ceiling (`capArrival`). */
  arrivedAt: Float64Array = new Float64Array(0);

  activeMin: number;
  activeMax: number;
  time = 0;
  burningCount = 0;
  /** Rightmost burning column in the active window (−Infinity if none). */
  frontX = -Infinity;
  /** Spot fires never land right of this column (the world keeps them behind the fox). */
  spotCeil = Infinity;
  /** Spot throws produced by the last step (reused array). */
  readonly spots: SpotThrow[] = [];

  private cols = 0;

  constructor(
    terrain: Terrain,
    /** The world's fuel physics (architecture §5.5), resolved once per world. */
    readonly table: FireTable,
  ) {
    this.terrain = terrain;
    this.minCol = terrain.minCol;
    this.activeMin = this.minCol;
    this.activeMax = this.minCol;
    this.sync();
  }

  /** Pull newly generated terrain columns into the grid (grows storage by doubling). */
  sync(): void {
    const t = this.terrain;
    const needed = t.generatedTo - this.minCol;
    if (needed <= this.cols) return;
    const cap = this.colIntensity.length;
    if (needed > cap) {
      let n = Math.max(512, cap);
      while (n < needed) n *= 2;
      const growF = (a: Float32Array, size: number, fill = 0): Float32Array => {
        const b = new Float32Array(size);
        if (fill !== 0) b.fill(fill);
        b.set(a);
        return b;
      };
      const growU = (a: Uint8Array, size: number): Uint8Array => {
        const b = new Uint8Array(size);
        b.set(a);
        return b;
      };
      this.fuel = growF(this.fuel, n * LAYERS);
      this.fuel0 = growF(this.fuel0, n * LAYERS);
      this.heatWild = growF(this.heatWild, n * LAYERS);
      this.heatBack = growF(this.heatBack, n * LAYERS);
      this.state = growU(this.state, n * LAYERS);
      this.kind = growU(this.kind, n * LAYERS);
      this.colIntensity = growF(this.colIntensity, n);
      this.canopyIgnitedAt = growF(this.canopyIgnitedAt, n, -1);
      this.burntAt = growF(this.burntAt, n, -1);
      this.trampled = growU(this.trampled, n);
      this.creep = growF(this.creep, n, -1);
      const arrived = new Float64Array(n * LAYERS).fill(-1);
      arrived.set(this.arrivedAt);
      this.arrivedAt = arrived;
    }
    for (let i = this.cols; i < needed; i++) {
      const base = i * LAYERS;
      this.fuel[base] = this.fuel0[base] = t.groundFuel[i] ?? 0;
      this.fuel[base + 1] = this.fuel0[base + 1] = t.shrubFuel[i] ?? 0;
      this.fuel[base + 2] = this.fuel0[base + 2] = t.canopyFuel[i] ?? 0;
      this.canopyIgnitedAt[i] = -1;
      this.burntAt[i] = -1;
      this.creep[i] = -1;
    }
    this.cols = needed;
  }

  get maxCol(): number {
    return this.minCol + this.cols - 1;
  }

  private cell(col: number, layer: number): number {
    return (col - this.minCol) * LAYERS + layer;
  }

  inGrid(col: number): boolean {
    return col >= this.minCol && col <= this.maxCol;
  }

  cellState(col: number, layer: number): number {
    if (!this.inGrid(col)) return CELL_UNBURNED;
    return this.state[this.cell(col, layer)] ?? CELL_UNBURNED;
  }

  cellFuel(col: number, layer: number): number {
    if (!this.inGrid(col)) return 0;
    return this.fuel[this.cell(col, layer)] ?? 0;
  }

  cellFuel0(col: number, layer: number): number {
    if (!this.inGrid(col)) return 0;
    return this.fuel0[this.cell(col, layer)] ?? 0;
  }

  cellKind(col: number, layer: number): FireKind {
    if (!this.inGrid(col)) return KIND_WILD;
    return (this.kind[this.cell(col, layer)] ?? KIND_WILD) as FireKind;
  }

  /**
   * M4 trampling: scale one layer's unburnt fuel (current and original, so intensity and spread
   * both drop) once per column. Skips columns that are burning, burnt on the ground, or water.
   */
  trampleLayer(col: number, layer: number, mult: number): boolean {
    if (!this.inGrid(col) || this.terrain.isWater(col)) return false;
    const ci = col - this.minCol;
    if (this.trampled[ci] === 1 || this.isBurning(col) || this.cellState(col, 0) !== CELL_UNBURNED) return false;
    this.trampled[ci] = 1;
    const k = this.cell(col, layer);
    if (this.state[k] !== CELL_UNBURNED) return true;
    this.fuel[k] = (this.fuel[k] ?? 0) * mult;
    this.fuel0[k] = (this.fuel0[k] ?? 0) * mult;
    return true;
  }

  isTrampled(col: number): boolean {
    return this.inGrid(col) && this.trampled[col - this.minCol] === 1;
  }

  /** Set the simulated window. Burning cells that fall behind the window are retired as burnt. */
  setWindow(minCol: number, maxCol: number): void {
    const lo = Math.max(this.minCol, Math.floor(minCol));
    const hi = Math.min(this.maxCol, Math.ceil(maxCol));
    for (let c = this.activeMin; c < lo && c <= this.maxCol; c++) {
      for (let l = 0; l < LAYERS; l++) {
        const k = this.cell(c, l);
        if (this.state[k] === CELL_BURNING) {
          this.state[k] = CELL_BURNT;
          this.fuel[k] = 0;
        }
      }
    }
    this.activeMin = Math.min(lo, hi);
    this.activeMax = hi;
  }

  /** Ignite one cell. Returns false if out of range, water, fuel-less, burning or burnt. */
  ignite(col: number, layer: number, kind: FireKind = KIND_WILD): boolean {
    if (!this.inGrid(col) || this.terrain.isWater(col)) return false;
    const k = this.cell(col, layer);
    if (this.state[k] !== CELL_UNBURNED || (this.fuel[k] ?? 0) <= 0) return false;
    this.state[k] = CELL_BURNING;
    this.kind[k] = kind;
    this.arrivedAt[k] = this.time;
    if (layer === 0) this.creep[col - this.minCol] = 0;
    if (layer === 2) this.canopyIgnitedAt[col - this.minCol] = this.time;
    return true;
  }

  isBurning(col: number): boolean {
    if (!this.inGrid(col)) return false;
    const base = this.cell(col, 0);
    return this.state[base] === CELL_BURNING || this.state[base + 1] === CELL_BURNING || this.state[base + 2] === CELL_BURNING;
  }

  /** True when every layer is burnt or has no fuel. */
  isSpent(col: number): boolean {
    if (!this.inGrid(col)) return false;
    const base = this.cell(col, 0);
    for (let l = 0; l < LAYERS; l++) {
      if (this.state[base + l] !== CELL_BURNT && (this.fuel[base + l] ?? 0) > 0) return false;
    }
    return true;
  }

  /** Ground layer still has unburned fuel (used for "is the approach burnt out"). */
  groundUnburned(col: number): boolean {
    if (!this.inGrid(col)) return false;
    const k = this.cell(col, 0);
    return this.state[k] === CELL_UNBURNED && (this.fuel[k] ?? 0) > 0;
  }

  /** 0..1 visual intensity of one layer (0 unless burning). */
  layerIntensity(col: number, layer: number): number {
    if (!this.inGrid(col)) return 0;
    const k = this.cell(col, layer);
    if (this.state[k] !== CELL_BURNING) return 0;
    return this.rawIntensity(k);
  }

  private rawIntensity(k: number): number {
    const f0 = this.fuel0[k] ?? 0;
    if (f0 <= 0) return 0;
    const f = this.fuel[k] ?? 0;
    const kindMult = this.kind[k] === KIND_BACKBURN ? FIRE.BACKBURN_INTENSITY : 1;
    return f0 * kindMult * (0.55 + 0.45 * (f / f0));
  }

  /** Any layer of the column at `x` burning as `kind`. */
  burningKindAt(x: number, kind: FireKind): boolean {
    const col = Math.floor(x);
    if (!this.inGrid(col)) return false;
    const base = this.cell(col, 0);
    for (let l = 0; l < LAYERS; l++) if (this.state[base + l] === CELL_BURNING && this.kind[base + l] === kind) return true;
    return false;
  }

  /** Summed exposure intensity of a column (all burning layers). */
  intensityAt(x: number): number {
    const col = Math.floor(x);
    if (!this.inGrid(col)) return 0;
    return this.colIntensity[col - this.minCol] ?? 0;
  }

  /**
   * Radiant exposure at x: Σ intensity / (1 + d²) over columns within `radius`.
   * Flames lean downwind, so sources upwind of x count more.
   */
  exposureAt(x: number, radius: number, wind = 0): number {
    const lo = Math.max(this.minCol, Math.floor(x - radius));
    const hi = Math.min(this.maxCol, Math.floor(x + radius));
    const lean = Math.min(1, Math.abs(wind) / 2.5) * this.table.EXPOSURE_LEAN;
    let sum = 0;
    for (let c = lo; c <= hi; c++) {
      const I = this.colIntensity[c - this.minCol] ?? 0;
      if (I <= 0) continue;
      const d = c + 0.5 - x;
      let m = 1;
      if (wind !== 0 && d !== 0) m = d * wind < 0 ? 1 + lean : 1 - lean * 0.5;
      sum += (I * m) / (1 + d * d);
    }
    return sum;
  }

  /** Any burning cell (any layer) within `radius` of x. */
  burningWithin(x: number, radius: number): boolean {
    const lo = Math.floor(x - radius);
    const hi = Math.floor(x + radius);
    for (let c = lo; c <= hi; c++) if (this.isBurning(c)) return true;
    return false;
  }

  /** Any burning cell in columns [a, b]. */
  burningInRange(a: number, b: number): boolean {
    for (let c = Math.floor(a); c <= Math.floor(b); c++) if (this.isBurning(c)) return true;
    return false;
  }

  /** Hazard: the cached wildfire-or-backburn front, or null when nothing burns. */
  front(): number | null {
    return this.burningCount > 0 ? this.frontX : null;
  }

  /** Hazard: any layer of the column at x burning. */
  activeAt(x: number): boolean {
    return this.isBurning(Math.floor(x));
  }

  /** Hazard: any burning cell in columns [floor(a), floor(b)]. */
  activeInRange(a: number, b: number): boolean {
    return this.burningInRange(a, b);
  }

  /**
   * Advance one step. `dryness` multiplies moisture (1 = normal, lower = drier).
   * `spotScale` escalates crown spotting with distance.
   */
  step(dt: number, wind: number, dryness: number, rng: Rng, spotScale = 1): void {
    this.time += dt;
    this.spots.length = 0;
    const t = this.terrain;
    const tb = this.table;
    const lo = this.activeMin;
    const hi = this.activeMax;
    const windAbs = Math.abs(wind);
    const downwind = windFactor(tb, wind);
    const upwind = upwindFactor(tb, wind);
    const rightMult = wind >= 0 ? downwind : upwind;
    const leftMult = wind >= 0 ? upwind : downwind;
    const backMult = backburnSpreadMult(tb);
    const spotChanceBase = tb.SPOT_RATE * (windAbs / 2.5) * spotScale * dt;
    const falloff = tb.FALLOFF;

    // 1) Burn fuel and emit heat.
    for (let c = lo; c <= hi; c++) {
      const ci = c - this.minCol;
      const base = ci * LAYERS;
      const hc = t.height[ci] ?? 0;
      for (let l = 0; l < LAYERS; l++) {
        const k = base + l;
        if (this.state[k] !== CELL_BURNING) continue;
        const f = (this.fuel[k] ?? 0) - (tb.BURN_RATE[l] ?? 0.2) * dt;
        if (f <= 0) {
          this.fuel[k] = 0;
          this.state[k] = CELL_BURNT;
          continue;
        }
        this.fuel[k] = f;
        const isBack = this.kind[k] === KIND_BACKBURN;
        const heatArr = isBack ? this.heatBack : this.heatWild;
        const e =
          tb.EMIT * (tb.SPREAD_WEIGHT[l] ?? 1) * (this.fuel0[k] ?? 0) * (isBack ? backMult : 1) * dt;

        for (let d = 1; d <= 3; d++) {
          const w = e * (falloff[d - 1] ?? 0);
          const r = c + d;
          if (r <= hi) {
            const ri = r - this.minCol;
            if (t.water[ri] !== 1) {
              const s = ((t.height[ri] ?? 0) - hc) / d;
              heatArr[ri * LAYERS + l] = (heatArr[ri * LAYERS + l] ?? 0) + w * spreadMult(tb, rightMult, s);
            }
          }
          const lc = c - d;
          if (lc >= lo) {
            const li = lc - this.minCol;
            if (t.water[li] !== 1) {
              const s = ((t.height[li] ?? 0) - hc) / d;
              heatArr[li * LAYERS + l] = (heatArr[li * LAYERS + l] ?? 0) + w * spreadMult(tb, leftMult, s);
            }
          }
        }
        if (l + 1 < LAYERS) heatArr[k + 1] = (heatArr[k + 1] ?? 0) + e * tb.UP_ONE;
        if (l + 2 < LAYERS) heatArr[k + 2] = (heatArr[k + 2] ?? 0) + e * tb.UP_TWO;
        if (l > 0) heatArr[k - 1] = (heatArr[k - 1] ?? 0) + e * tb.DOWN;

        if (l === 2 && !isBack && spotChanceBase > 0 && rng.next() < spotChanceBase * this.rawIntensity(k) * (tb.INTENSITY_WEIGHT[2] ?? 1)) {
          this.throwSpot(c, wind, rng);
        }
      }
    }

    this.creepUpwind(dt, wind, dryness);

    // 2) Ignite, decay heat, tally intensity and the front.
    const decay = Math.exp(-tb.HEAT_DECAY * dt);
    let count = 0;
    let front = -Infinity;
    for (let c = lo; c <= hi; c++) {
      const ci = c - this.minCol;
      const base = ci * LAYERS;
      const thresholdBase = tb.IGNITION_HEAT * (1 + 2 * (t.moisture[ci] ?? 0) * dryness);
      let colI = 0;
      for (let l = 0; l < LAYERS; l++) {
        const k = base + l;
        if (this.state[k] === CELL_UNBURNED && (this.fuel[k] ?? 0) > 0) {
          const hw = this.heatWild[k] ?? 0;
          const hb = this.heatBack[k] ?? 0;
          const due = hw + hb >= thresholdBase ? this.earliestArrival(c, lo, hi) : Infinity;
          if (this.time >= due) {
            // Carry the fraction of a tick so a capped front averages exactly ROS_CAP instead of a whole-tick cadence.
            this.arrivedAt[k] = Math.max(due, this.time - dt);
            this.state[k] = CELL_BURNING;
            this.kind[k] = hb > hw ? KIND_BACKBURN : KIND_WILD;
            if (l === 0) this.creep[ci] = 0;
            if (l === 2) this.canopyIgnitedAt[ci] = this.time;
          }
        }
        this.heatWild[k] = (this.heatWild[k] ?? 0) * decay;
        this.heatBack[k] = (this.heatBack[k] ?? 0) * decay;
        if (this.state[k] === CELL_BURNING) {
          count++;
          colI += (tb.INTENSITY_WEIGHT[l] ?? 1) * this.rawIntensity(k);
        }
      }
      if (colI === 0 && (this.colIntensity[ci] ?? 0) > 0) this.burntAt[ci] = this.time;
      this.colIntensity[ci] = colI;
      if (colI > 0) front = c;
    }
    this.burningCount = count;
    this.frontX = front;
  }

  /**
   * 1b) Backing creep (audit §3.2): every ignited ground cell lights its upwind neighbour after 1 m ÷ backing ROS,
   * whether or not it is still burning, so fire always backs into the wind. Walks upwind so a freshly lit cell
   * isn't advanced twice in one step; the overshoot carries over. Stops at water, bare ground and burnt cells.
   */
  /** Earliest time column `c` may ignite: the soonest `capArrival` from any lit cell within the heat reach. */
  private earliestArrival(c: number, lo: number, hi: number): number {
    let due = -Infinity;
    let found = false;
    const reach = this.table.FALLOFF.length;
    for (let d = -reach; d <= reach; d++) {
      const n = c + d;
      if (d === 0 || n < lo || n > hi) continue;
      const base = (n - this.minCol) * LAYERS;
      for (let l = 0; l < LAYERS; l++) {
        const a = this.arrivedAt[base + l] ?? -1;
        if (a < 0) continue;
        const at = capArrival(a, d);
        due = found ? Math.min(due, at) : at;
        found = true;
      }
    }
    return due;
  }

  private creepUpwind(dt: number, wind: number, dryness: number): void {
    const dir = wind >= 0 ? -1 : 1;
    const t = this.terrain;
    const first = dir < 0 ? this.activeMin : this.activeMax;
    const last = dir < 0 ? this.activeMax : this.activeMin;
    for (let c = first; dir < 0 ? c <= last : c >= last; c -= dir) {
      const ci = c - this.minCol;
      const p = this.creep[ci] ?? -1;
      if (p < 0) continue;
      const to = c + dir;
      const ti = to - this.minCol;
      if (to < this.activeMin || to > this.activeMax || !this.groundUnburned(to) || t.water[ti] === 1) {
        this.creep[ci] = -1;
        continue;
      }
      const next = p + backingRos(this.table, wind, t.moisture[ti] ?? 0, dryness) * dt;
      if (next < 1) {
        this.creep[ci] = next;
        continue;
      }
      this.creep[ci] = -1;
      if (this.ignite(to, 0, (this.kind[ci * LAYERS] ?? KIND_WILD) as FireKind)) this.creep[ti] = next - 1;
    }
  }

  private throwSpot(fromCol: number, wind: number, rng: Rng): void {
    const dir = wind >= 0 ? 1 : -1;
    const target = Math.min(fromCol + Math.round(dir * rng.range(FIRE.SPOT_MIN, FIRE.SPOT_MAX)), this.activeMax, this.spotCeil);
    const to = this.nearestFuelLeft(target, 30);
    if (to === null || dir * (to - fromCol) < FIRE.SPOT_MIN / 2) return;
    if (this.ignite(to, 0, KIND_WILD)) this.spots.push({ fromX: fromCol + 0.5, toX: to + 0.5 });
  }

  /** Nearest non-water column at or left of `col` (within `maxSearch`) whose ground is unburned with fuel. */
  nearestFuelLeft(col: number, maxSearch: number): number | null {
    for (let c = col; c >= col - maxSearch; c--) {
      if (!this.inGrid(c)) return null;
      if (!this.terrain.isWater(c) && this.groundUnburned(c)) return c;
    }
    return null;
  }
}
