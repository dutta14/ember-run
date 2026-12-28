import { h01 } from './frame';
import { pickSpecies, treeHash, type Species } from './treeSpecies';

/**
 * M4.94 W16 (design spec §6): clumped backdrop rows. A 2-octave clump field on world x sets dense stands
 * (capped at one tree per spacing by the block budget, decision 18), normal and thin stretches and the tree heights; clearings are placed one-or-none per
 * clump wavelength cell, inside the cell with a margin, so their width is bounded by `clearW[1]`; rare
 * tall trees break the skyline. Pure and deterministic for (params, key, x range): a tree's slot, x and
 * height never depend on the window, so nothing pops while the camera pans.
 */
export interface RowParams {
  /** Mean spacing (m) of the old even row; the fine lattice is 0.7 × this. */
  spacing: number;
  hMin: number;
  hMax: number;
  wave: number;
  clear: number;
  clearW: readonly [number, number];
  clearP: number;
  jitter: number;
  tall: number;
  tallH: number;
}

interface RowTrees {
  n: number;
  x: Float64Array;
  h: Float64Array;
  /** Fine-lattice slot (stable per-tree id). */
  slot: Int32Array;
}

/** Species for backdrop tree `id` of height `H`: emergent tall trees (H > 1.1 × hMax) are conifers (decision 15). */
export function rowSpecies(id: number, shares: readonly number[], H: number, hMax: number): Species {
  const sp = pickSpecies(id, shares);
  // A rounded aspen crown above the canopy line reads as floating.
  if (sp === 'aspen' && H > hMax * 1.1) return treeHash(id, 9) < 0.5 ? 'pine' : 'fir';
  return sp;
}

export function createRowTrees(cap = 256): RowTrees {
  return { n: 0, x: new Float64Array(cap), h: new Float64Array(cap), slot: new Int32Array(cap) };
}

export const DENSE = 0.65;
export const FINE = 0.7;
/** Keep rates on the fine lattice: dense stands, normal forest, thin stretch next to a clearing value. */
export const KEEP_DENSE = 1;
export const KEEP = 0.62;
export const KEEP_THIN = 0.4;
export const THIN_BAND = 0.12;
export const EDGE_BAND = 0.08;
export const WARM = 8;
/** Clearings keep this margin (m) inside their cell, so two neighbouring clearings never merge. */
export const CELL_MARGIN = 3;

function vnoise(x: number, key: number): number {
  const i = Math.floor(x);
  const t = x - i;
  const a = h01(i, key);
  const b = h01(i + 1, key);
  return a + (b - a) * t * t * (3 - 2 * t);
}

/** 2-octave clump field 0..1 at world x. */
function clumpField(p: RowParams, key: number, x: number): number {
  const u = x / p.wave;
  return (vnoise(u, key + 11) * 2 + vnoise(u * 2.03 + 7.3, key + 13)) / 3;
}

/** Clearing in the wavelength cell containing x, as [x0, x1) (empty when x0 ≥ x1). */
export function clearingAt(p: RowParams, key: number, x: number, out: [number, number]): [number, number] {
  const c = Math.floor(x / p.wave);
  if (h01(c, key + 21) >= p.clearP) {
    out[0] = out[1] = 0;
    return out;
  }
  const w = p.clearW[0] + (p.clearW[1] - p.clearW[0]) * h01(c, key + 22);
  const room = Math.max(0, p.wave - w - 2 * CELL_MARGIN);
  out[0] = c * p.wave + CELL_MARGIN + room * h01(c, key + 23);
  out[1] = out[0] + w;
  return out;
}

const clr: [number, number] = [0, 0];
const clr2: [number, number] = [0, 0];
/** Longest run (× spacing, ÷ tier density) thinning may leave between two trees outside a clearing. */
export const MAX_GAP = 2.2;

function inClearing(p: RowParams, key: number, x: number): boolean {
  clearingAt(p, key, x, clr2);
  return x >= clr2[0] && x < clr2[1];
}

function grow(o: RowTrees, need: number): void {
  if (need <= o.x.length) return;
  const cap = Math.max(need, o.x.length * 2);
  const x = new Float64Array(cap);
  const h = new Float64Array(cap);
  const s = new Int32Array(cap);
  x.set(o.x);
  h.set(o.h);
  s.set(o.slot);
  o.x = x;
  o.h = h;
  o.slot = s;
}

/** Fine-lattice x of slot j. */
function slotX(p: RowParams, key: number, j: number, step: number): number {
  return (j + 0.5) * step + (h01(j, key + 1) - 0.5) * 2 * p.jitter * step;
}

/**
 * Instance budget (decision 18): at most BLOCK_MAX of every world-fixed BLOCK lattice slots stand, so no
 * stretch is denser than one tree per `spacing` (the old even row) and a window never needs edge trimming.
 */
export const BLOCK = 6;
export const BLOCK_MAX = 4;
/** How far back (slots) the gap cap looks for the last planned tree before falling back to a world-fixed phase. */
const LOOK = 64;
export const TWIN_UP = 1.11;
export const TWIN_DOWN = 0.9;
const NONE = 0;
const BASE = 1;
const EDGE = 2;
const CLEAR = 3;

/** Planned state of slot j from its own hashes and the clearing cells only (no scan state). */
function slotKind(p: RowParams, key: number, j: number, step: number, dens: number): number {
  const x = slotX(p, key, j, step);
  if (inClearing(p, key, x)) return CLEAR;
  if (inClearing(p, key, slotX(p, key, j - 1, step)) || inClearing(p, key, slotX(p, key, j + 1, step))) return EDGE;
  const f = clumpField(p, key, x);
  const keep = f > DENSE ? KEEP_DENSE : f < p.clear + THIN_BAND ? KEEP_THIN : KEEP;
  return h01(j, key + 2) < keep * dens ? BASE : NONE;
}

/** Per-call memo of slotKind over [kc0, kc0 + kc.length) (-1 = not yet computed); a pure cache, no state. */
let kc = new Int8Array(256);
let kc0 = 0;

function kindAt(p: RowParams, key: number, j: number, step: number, dens: number): number {
  const i = j - kc0;
  if (i < 0 || i >= kc.length) return slotKind(p, key, j, step, dens);
  let k = kc[i] ?? -1;
  if (k < 0) kc[i] = k = slotKind(p, key, j, step, dens);
  return k;
}

/** Gap cap, stateless: a slot stands if it falls on every `run`-th slot after the last planned tree or clearing. */
function forced(p: RowParams, key: number, j: number, step: number, dens: number, run: number): boolean {
  for (let i = j - 1; i >= j - LOOK; i--) if (kindAt(p, key, i, step, dens) !== NONE) return (j - i) % run === 0;
  return ((j % run) + run) % run === 0;
}

/** Un-nudged height of the tree in slot j. */
function rawH(p: RowParams, key: number, j: number, x: number): number {
  clearingAt(p, key, x, clr);
  const f = clumpField(p, key, x);
  const ck = Math.min(1, Math.max(0, (f - p.clear) / (1 - p.clear)));
  let H = p.hMin + (p.hMax - p.hMin) * (0.55 * ck + 0.45 * h01(j, key + 4));
  const nearClear = (clr[1] > clr[0] && Math.min(Math.abs(x - clr[0]), Math.abs(x - clr[1])) < 1.5 * p.spacing) || f < p.clear + EDGE_BAND;
  if (nearClear) H *= 0.85;
  if (h01(j, key + 5) < p.tall) H = p.tallH * p.hMax;
  return H;
}

const blk = new Uint8Array(BLOCK);
const pri = new Float64Array(BLOCK);

/** Standing flags of the BLOCK slots of block b into `blk` (1 = stands). */
function standBlock(p: RowParams, key: number, b: number, step: number, dens: number, run: number): void {
  let n = 0;
  for (let k = 0; k < BLOCK; k++) {
    const j = b * BLOCK + k;
    const kind = kindAt(p, key, j, step, dens);
    const on = kind === BASE || kind === EDGE || (kind === NONE && forced(p, key, j, step, dens, run));
    blk[k] = on ? 1 : 0;
    // Clearing edges and gap-cap trees go last; the rest by a per-slot hash.
    pri[k] = (kind === BASE ? 0 : 1) + h01(j, key + 6);
    n += blk[k] ?? 0;
  }
  while (n > BLOCK_MAX) {
    let m = -1;
    for (let k = 0; k < BLOCK; k++) if (blk[k] && (m < 0 || (pri[k] ?? 0) < (pri[m] ?? 0))) m = k;
    blk[m] = 0;
    n--;
  }
}

/**
 * Trees of one row between world x `xa` and `xb`, at tier density `dens`, at most `cap` (the old even row's
 * slot count for the window). Whether a slot stands and its height depend only on world-fixed hashes, the
 * clearing cells and its lattice block, never on the window, so panning never pops or resizes a tree. The
 * block budget keeps every window within the cap; the final clamp is a guard only.
 */
export function genRow(p: RowParams, key: number, xa: number, xb: number, dens: number, cap: number, out: RowTrees): RowTrees {
  const step = p.spacing * FINE;
  const j0 = Math.floor(xa / step);
  const j1 = Math.ceil(xb / step);
  const run = Math.max(1, Math.floor(MAX_GAP / (FINE * dens)));
  grow(out, j1 - j0 + 1);
  // The twin push chains through neighbours, so the scan must start at a chain start (see below) before j0.
  for (let back = WARM; ; back *= 2) {
    const len = j1 - j0 + back + BLOCK + LOOK + 2;
    if (kc.length < len) kc = new Int8Array(len * 2);
    kc0 = j0 - back - BLOCK - LOOK;
    kc.fill(-1);
    out.n = 0;
    if (scanRow(p, key, xa, xb, j0, j1, j0 - back, step, dens, run, cap, out) || back > 4096) return out;
  }
}

/** Heights are final once the scan passes a chain start; false if none was found before j0. */
function scanRow(
  p: RowParams, key: number, xa: number, xb: number, j0: number, j1: number, js: number,
  step: number, dens: number, run: number, cap: number, out: RowTrees,
): boolean {
  let n = 0;
  let prevRaw = -1;
  let prevH = -1;
  let prevX = -1e9;
  let valid = false;
  for (let b = Math.floor(js / BLOCK); b * BLOCK <= j1; b++) {
    standBlock(p, key, b, step, dens, run);
    for (let k = 0; k < BLOCK; k++) {
      if (!blk[k]) continue;
      const j = b * BLOCK + k;
      const x = slotX(p, key, j, step);
      const H0 = rawH(p, key, j, x);
      const near = prevH > 0 && x - prevX < 3 * p.spacing;
      // A pushed height stays within ±6% of its own raw height, so a tree far from the previous one, or
      // whose raw height is > 11% / < 90% of the previous raw height, can't be a twin: the chain restarts.
      if (prevRaw > 0 && (!near || H0 > prevRaw * TWIN_UP || H0 < prevRaw * TWIN_DOWN)) valid = true;
      let H = H0;
      // No twins: a tree within 4% of its neighbour's final height is pushed 6% away from it.
      if (near && Math.abs(H0 - prevH) < 0.04 * prevH) H = H0 >= prevH ? prevH * 1.06 : prevH * 0.94;
      prevRaw = H0;
      prevH = H;
      prevX = x;
      if (j < j0 || x < xa || x > xb || n >= cap) continue;
      if (!valid) return false;
      out.x[n] = x;
      out.h[n] = H;
      out.slot[n] = j;
      n++;
    }
  }
  out.n = n;
  return true;
}
