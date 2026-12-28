import { FIRE_ART } from '../../config/look/fire';
import { SIM } from '../../config/rules/engine';
import { CELL_BURNING, KIND_BACKBURN, type FireGrid } from '../../sim/fire';

/**
 * Owner feedback (M3.5 item 5, "flames progress discretely"): the sim ignites whole 1 m cells
 * per tick. This renderer-side tracker turns that into a continuous creeping front. It reads the
 * grid through read-only accessors only, and never writes to it.
 */
const F = FIRE_ART.FLAME.front;
const LAYERS = 3;

/** Side the fire entered a cell from: −1 left neighbour, +1 right, 0 none (spot / vertical), 2 both. */
export type EntrySide = -1 | 0 | 1 | 2;

function clamp01(x: number): number {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}

function smoothstep01(x: number): number {
  const t = clamp01(x);
  return t * t * (3 - 2 * t);
}

/** Sub-cell creep time (s): the time between neighbour ignitions (spread rate), clamped. */
export function creepRampS(interval: number | null): number {
  if (interval === null || !Number.isFinite(interval)) return F.growMin;
  return Math.min(F.creepMax, Math.max(F.creepMin, interval));
}

/** Height-growth ramp (s): 0.4–0.8 s, never shorter than the creep. */
export function growRampS(creep: number): number {
  return Math.min(F.creepMax, Math.max(F.growMin, creep));
}

/** 0 → 1 linear progress after `start` over `ramp` seconds (constant edge speed through a cell). */
export function rampProgress(now: number, start: number, ramp: number): number {
  return ramp <= 0 ? 1 : clamp01((now - start) / ramp);
}

// ── M3.7 B: spot fires grow in ──
const SP = FIRE_ART.SPOT;
/**
 * Presence of a spot fire `age` s after it landed (visual only): a small flare to `flare`, a dip,
 * then a smoothstep ramp to 1 over `rampS`, so it catches instead of popping in. Under reduced
 * flash there is no flare: a plain ramp from the dip level.
 */
export function spotRamp(age: number, reducedFlash: boolean): number {
  if (age <= 0) return 0;
  const tail = SP.flareS + SP.dipS;
  if (!reducedFlash) {
    if (age < SP.flareS) return SP.flare * smoothstep01(age / SP.flareS);
    if (age < tail) return SP.flare + (SP.dip - SP.flare) * smoothstep01((age - SP.flareS) / SP.dipS);
  } else if (age < tail) return SP.dip * (age / tail);
  return SP.dip + (1 - SP.dip) * smoothstep01((age - tail) / SP.rampS);
}

/**
 * Burning span [a, b] (cell-local 0..1) at creep progress `p`: it grows from the side touching
 * the burning neighbour toward the far side; spot ignitions grow from the centre; fire entering
 * from both sides closes in from both edges (whole cell, as it has nowhere to creep).
 */
export function frontSpan(p: number, side: EntrySide, out: [number, number]): [number, number] {
  const q = clamp01(p);
  if (side === -1) {
    out[0] = 0;
    out[1] = q;
  } else if (side === 1) {
    out[0] = 1 - q;
    out[1] = 1;
  } else if (side === 0) {
    out[0] = 0.5 - 0.5 * q;
    out[1] = 0.5 + 0.5 * q;
  } else {
    out[0] = 0;
    out[1] = 1;
  }
  return out;
}

/** Burn-down shrink: full height until the last `tailFuel` of fuel, then down to 0.3×. */
export function tailK(fuelFrac: number): number {
  return 0.3 + 0.7 * smoothstep01(fuelFrac / F.tailFuel);
}

/** Burn-out release: presence decays linearly over `fadeOut` s once the cell stops burning. */
export function fadeStep(vis: number, burning: boolean, dt: number): number {
  if (burning) return 1;
  return Math.max(0, vis - dt / F.fadeOut);
}

/** Pre-ignition glow strength (0..1) from the cell's accumulated heat ratio. */
export function preheatK(heatRatio: number): number {
  return smoothstep01((heatRatio - F.preheat) / (1 - F.preheat));
}

function hashI(i: number, s: number): number {
  let h = Math.imul(i ^ Math.imul(s, 0x27d4eb2d), 0x9e3779b1);
  h ^= h >>> 15;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

/** Continuous 1D value noise in [0, 1]: smooth per-card jitter over time (no per-tick re-roll). */
export function smoothNoise1(x: number, seed = 0): number {
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * (3 - 2 * f);
  const a = hashI(i, seed);
  const b = hashI(i + 1, seed);
  return a + (b - a) * u;
}

/** Copy `old` into the larger `next` (same-grid growth keeps every cell's ramp state). */
function grown<T extends { set(a: ArrayLike<number>): void }>(old: ArrayLike<number>, next: T): T {
  next.set(old);
  return next;
}

/** Per-cell render state for the creeping front, indexed like the sim grid. */
export class FlameFront {
  /** Sim-time-free clock (render seconds) at which each cell was seen to ignite. */
  ignT = new Float32Array(0);
  /** Creep start (may wait for the neighbour to finish creeping) and creep / growth ramps. */
  start = new Float32Array(0);
  creep = new Float32Array(0);
  grow = new Float32Array(0);
  side = new Int8Array(0);
  /** M3.7 B: 1 for spot ignitions (no burning neighbour on any side or below): they grow in via `spotRamp`. */
  spot = new Uint8Array(0);
  /** Set by the owner from `flags.reducedFlash`: spot fires ramp without the flare. */
  reducedFlash = false;
  /** Presence 0..1 (1 while burning, released over `fadeOut` after). */
  vis = new Float32Array(0);
  /** Last intensity while burning (held through the release). */
  lastI = new Float32Array(0);
  private was = new Uint8Array(0);
  private grid: FireGrid | null = null;
  private now = 0;
  private readonly span: [number, number] = [0, 0];
  /** Any cell still visible (burning or releasing). */
  live = false;
  /** Leading edge (world x) of the rightmost visible wildfire ground-or-shrub flame, or null. */
  leadX: number | null = null;

  reset(): void {
    this.grid = null;
    this.live = false;
    this.leadX = null;
  }

  private ensure(fire: FireGrid): void {
    const n = Math.max(0, fire.maxCol - fire.minCol + 1) * LAYERS;
    if (this.grid !== fire) {
      // New grid (restart): forget every cell. Same-grid growth below keeps the state.
      this.vis.fill(0);
      this.was.fill(0);
      this.grid = fire;
    }
    if (this.ignT.length >= n) return;
    // The grid grows by appending columns (minCol is fixed), so indices stay valid: grow geometrically
    // and copy, or every burning cell would restart its ramps each time a terrain chunk is generated.
    const cap = Math.max(n, 2 * this.ignT.length, 512);
    this.ignT = grown(this.ignT, new Float32Array(cap));
    this.start = grown(this.start, new Float32Array(cap));
    this.creep = grown(this.creep, new Float32Array(cap));
    this.grow = grown(this.grow, new Float32Array(cap));
    this.side = grown(this.side, new Int8Array(cap));
    this.spot = grown(this.spot, new Uint8Array(cap));
    this.vis = grown(this.vis, new Float32Array(cap));
    this.lastI = grown(this.lastI, new Float32Array(cap));
    this.was = grown(this.was, new Uint8Array(cap));
  }

  idx(fire: FireGrid, col: number, layer: number): number {
    return (col - fire.minCol) * LAYERS + layer;
  }

  /**
   * Advance with the render clock. `alpha` is the sim interpolation factor: a cell that ignited
   * on the latest tick did so `alpha·DT` before the displayed instant.
   */
  update(fire: FireGrid, clock: number, alpha: number, dt: number): void {
    this.ensure(fire);
    this.now = clock;
    const tIgn = clock - alpha * SIM.DT;
    let live = false;
    let lead = -Infinity;
    const span = this.span;
    for (let col = fire.activeMin; col <= fire.activeMax; col++) {
      for (let l = 0; l < LAYERS; l++) {
        const k = this.idx(fire, col, l);
        const burning = fire.cellState(col, l) === CELL_BURNING;
        if (burning && this.was[k] === 0) this.ignite(fire, col, l, k, tIgn);
        this.was[k] = burning ? 1 : 0;
        if (burning) this.lastI[k] = fire.layerIntensity(col, l);
        const v = fadeStep(this.vis[k] ?? 0, burning, dt);
        this.vis[k] = v;
        if (v <= 0) continue;
        live = true;
        if (l < 2 && fire.cellKind(col, l) !== KIND_BACKBURN) {
          frontSpan(this.progress(k), (this.side[k] ?? 0) as EntrySide, span);
          // A cell still waiting for its neighbour to finish creeping has no extent yet.
          if (span[1] > span[0]) lead = Math.max(lead, col + span[1]);
        }
      }
    }
    this.live = live;
    this.leadX = lead > -Infinity ? lead : null;
  }

  private ignite(fire: FireGrid, col: number, l: number, k: number, t: number): void {
    const left = this.was[this.idx(fire, col - 1, l)] === 1 && fire.inGrid(col - 1);
    const right = this.was[this.idx(fire, col + 1, l)] === 1 && fire.inGrid(col + 1);
    const side: EntrySide = left && right ? 2 : left ? -1 : right ? 1 : 0;
    let interval: number | null = null;
    let start = t;
    if (side === -1 || side === 1) {
      const nb = this.idx(fire, col + side, l);
      interval = t - (this.ignT[nb] ?? t);
      // Chain: start once the neighbour has finished creeping (never more than maxDelay late), and aim
      // to finish one spread interval after ignition so the visual edge never drifts behind the sim.
      start = Math.min(t + F.maxDelay, Math.max(t, (this.start[nb] ?? t) + (this.creep[nb] ?? 0)));
    }
    const creep = interval === null ? creepRampS(null) : creepRampS(t + interval - start);
    this.ignT[k] = t;
    this.start[k] = start;
    this.creep[k] = creep;
    this.grow[k] = growRampS(creep);
    this.side[k] = side;
    this.spot[k] = side === 0 && (l === 0 || this.was[this.idx(fire, col, l - 1)] !== 1) ? 1 : 0;
    this.vis[k] = 1;
  }

  /** Creep progress 0..1 of cell index `k`. */
  progress(k: number): number {
    return rampProgress(this.now, this.start[k] ?? 0, this.creep[k] ?? 0);
  }

  /** Height growth of cell index `k`: 0 before its creep starts, then 0.06 → 1 (smoothstep). */
  growth(k: number): number {
    if (this.now < (this.start[k] ?? 0)) return 0;
    if (this.spot[k] === 1) return Math.max(0.06, spotRamp(this.now - (this.start[k] ?? 0), this.reducedFlash));
    return 0.06 + 0.94 * smoothstep01(rampProgress(this.now, this.start[k] ?? 0, this.grow[k] ?? 0));
  }

  /** Heat ratio of an unburned cell (read-only view of the sim's heat accumulators). */
  heatRatio(fire: FireGrid, col: number, l: number): number {
    if (!fire.inGrid(col)) return 0;
    const k = this.idx(fire, col, l);
    return ((fire.heatWild[k] ?? 0) + (fire.heatBack[k] ?? 0)) / fire.table.IGNITION_HEAT;
  }
}
