import { describe, expect, it } from 'vitest';
import { PINE_PRESENTATION } from '../../biomes/pine/presentation';
import { TREE_ART } from '../../config/look/trees';
import { FRAMING } from '../../config/look/framing';
import { RENDER3D } from '../../config/look/camera';
import { basePpmFor, dollyDistance, visibleWidth2d, visibleWidthAt } from '../shared/view3d';
import { clearingAt, createRowTrees, genRow, rowSpecies, type RowParams } from './backdropRows';
import { pickSpecies } from './treeSpecies';

const rows: RowParams[] = [
  { spacing: 2.6, hMin: 7, hMax: 12, ...TREE_ART.BACKDROP[0] },
  { spacing: 2.4, hMin: 6, hMax: 11, ...TREE_ART.BACKDROP[1] },
  { spacing: 3.4, hMin: 7, hMax: 13, ...TREE_ART.BACKDROP[2] },
];
const KEY = 12345;
const SPAN = 4000;
/** Row keys as `backdrop.ts` mixes them: several run seeds × row index. */
const SEEDS = [1, 7, 16, 22, 4242];
const rowKey = (seed: number, ri: number): number => (Math.imul(seed | 0, 7919) + ri * 1009) | 0;
/** Row depths (z) and species-share rows for ROWS[ri] in `backdrop.ts` (far → near: B3, B2, B1). */
const ROW_Z = [-60, -30, -12];
const SHARES = [PINE_PRESENTATION.vegetation.shares[3], PINE_PRESENTATION.vegetation.shares[2], PINE_PRESENTATION.vegetation.shares[1]];
/** Desktop 1280×720 at the calm zoom: the narrowest framing, so the least of each row is on screen. */
const DESK_DIST = dollyDistance(visibleWidth2d(1280, basePpmFor(720), FRAMING.ZOOM_CALM), 1280 / 720);
/** Frame half-width at a row's depth, with `backdrop.ts`'s 1.15 margin (halfWidthAt). */
const rowHalf = (z: number, margin = 1.15): number => (visibleWidthAt(DESK_DIST + Math.abs(z), 1280 / 720, RENDER3D.FOV) / 2) * margin;

/** Gaps (m) between consecutive trees of a long row. */
function gaps(p: RowParams, key = KEY): number[] {
  const o = genRow(p, key, 0, SPAN, 1, 1e6, createRowTrees());
  const g: number[] = [];
  for (let i = 1; i < o.n; i++) g.push((o.x[i] ?? 0) - (o.x[i - 1] ?? 0));
  return g;
}

describe('genRow', () => {
  it('is deterministic for the same key and window', () => {
    const a = genRow(rows[0]!, KEY, -50, 50, 1, 999, createRowTrees());
    const b = genRow(rows[0]!, KEY, -50, 50, 1, 999, createRowTrees());
    expect(Array.from(a.x.subarray(0, a.n))).toEqual(Array.from(b.x.subarray(0, b.n)));
    expect(Array.from(a.h.subarray(0, a.n))).toEqual(Array.from(b.h.subarray(0, b.n)));
  });

  it('gives a different layout for a different key', () => {
    const a = genRow(rows[0]!, KEY, -50, 50, 1, 999, createRowTrees());
    const b = genRow(rows[0]!, KEY + 1, -50, 50, 1, 999, createRowTrees());
    expect(Array.from(a.x.subarray(0, a.n))).not.toEqual(Array.from(b.x.subarray(0, b.n)));
  });

  it('keeps tree positions and heights stable while the window pans', () => {
    const a = genRow(rows[1]!, KEY, 0, 80, 1, 999, createRowTrees());
    const b = genRow(rows[1]!, KEY, 30, 110, 1, 999, createRowTrees());
    const at = new Map<number, number>();
    for (let i = 0; i < b.n; i++) at.set(b.slot[i] ?? 0, b.h[i] ?? 0);
    let shared = 0;
    for (let i = 0; i < a.n; i++) {
      const h = at.get(a.slot[i] ?? 0);
      if (h === undefined) continue;
      shared++;
      expect(h).toBe(a.h[i]);
    }
    expect(shared).toBeGreaterThan(5);
  });

  it.each([0, 1, 2])('row %i has clearings no wider than its max clearing width', (ri) => {
    const p = rows[ri]!;
    const g = [7, 911, KEY, 2 ** 30 + 3].flatMap((k) => gaps(p, k));
    const open = g.filter((d) => d > 2.5 * p.spacing);
    expect(open.length).toBeGreaterThan(20);
    // A clearing plus the lattice step and jitter on each side.
    const slack = 2 * p.spacing * 0.7 * (1 + p.jitter);
    for (const d of g) expect(d).toBeLessThanOrEqual(p.clearW[1] + slack + 1e-9);
  });

  it.each([0, 1, 2])('row %i places clearings fully inside their cell within the configured widths', (ri) => {
    const p = rows[ri]!;
    const c: [number, number] = [0, 0];
    for (let k = 0; k < 200; k++) {
      clearingAt(p, KEY, (k + 0.5) * p.wave, c);
      if (c[1] <= c[0]) continue;
      const w = c[1] - c[0];
      expect(w).toBeGreaterThanOrEqual(p.clearW[0] - 1e-9);
      expect(w).toBeLessThanOrEqual(p.clearW[1] + 1e-9);
      expect(c[0]).toBeGreaterThanOrEqual(k * p.wave);
      expect(c[1]).toBeLessThanOrEqual((k + 1) * p.wave);
    }
  });

  it.each([0, 1, 2])('row %i has rare tall trees near the configured rate', (ri) => {
    const p = rows[ri]!;
    const o = genRow(p, KEY, 0, SPAN, 1, 1e6, createRowTrees());
    const tallH = p.tallH * p.hMax;
    let tall = 0;
    for (let i = 0; i < o.n; i++) if (Math.abs((o.h[i] ?? 0) - tallH) < 0.05 * tallH) tall++;
    const rate = tall / o.n;
    expect(rate).toBeGreaterThan(p.tall * 0.5);
    expect(rate).toBeLessThan(p.tall * 1.6);
  });

  it('keeps every height between the row minimum after edge shrink and the tall-tree height', () => {
    for (const p of rows) {
      const o = genRow(p, KEY, 0, 1000, 1, 1e6, createRowTrees());
      for (let i = 0; i < o.n; i++) {
        expect(o.h[i]).toBeGreaterThanOrEqual(p.hMin * 0.85 * 0.94 - 1e-9);
        expect(o.h[i]).toBeLessThanOrEqual(p.tallH * p.hMax * 1.06 + 1e-9);
      }
    }
  });

  it('thins dense stretches per lattice block instead of trimming the window ends', () => {
    const p = rows[2]!;
    const full = genRow(p, KEY, -60, 60, 1, 1e6, createRowTrees());
    const cap = Math.ceil(120 / p.spacing) + 2;
    expect(full.n).toBeLessThanOrEqual(cap);
    // At most 4 of every 6 fine-lattice slots stand (one tree per spacing).
    const per = new Map<number, number>();
    for (let i = 0; i < full.n; i++) per.set(Math.floor(full.slot[i]! / 6), (per.get(Math.floor(full.slot[i]! / 6)) ?? 0) + 1);
    for (const c of per.values()) expect(c).toBeLessThanOrEqual(4);
  });

  it('stays within the old even-row instance budget at full density', () => {
    for (const p of rows) {
      const half = 70;
      const cap = Math.ceil((2 * half) / p.spacing) + 2;
      const o = genRow(p, KEY, -half, half, 1, cap, createRowTrees());
      expect(o.n).toBeLessThanOrEqual(cap);
    }
  });

  it('thins the row at lower tier density', () => {
    const p = rows[0]!;
    const hi = genRow(p, KEY, 0, 1000, 1, 1e6, createRowTrees()).n;
    const lo = genRow(p, KEY, 0, 1000, 0.5, 1e6, createRowTrees()).n;
    expect(lo).toBeLessThan(hi * 0.7);
  });

  it.each([0, 1, 2])('row %i has at least one clearing in every 1 km, with no tree standing inside it, for several seeds', (ri) => {
    const p = rows[ri]!;
    const c: [number, number] = [0, 0];
    for (const seed of SEEDS) {
      const key = rowKey(seed, ri);
      const o = genRow(p, key, 0, 3000, 1, 1e6, createRowTrees());
      for (let km = 0; km < 3; km++) {
        let found = 0;
        for (let cell = Math.floor((km * 1000) / p.wave); (cell + 1) * p.wave <= (km + 1) * 1000; cell++) {
          clearingAt(p, key, (cell + 0.5) * p.wave, c);
          if (c[1] <= c[0]) continue;
          found++;
          for (let i = 0; i < o.n; i++) expect(o.x[i]! >= c[0] && o.x[i]! < c[1], `seed ${seed}: tree at ${o.x[i]} inside clearing ${c[0]}–${c[1]}`).toBe(false);
        }
        expect(found, `seed ${seed}, km ${km}`).toBeGreaterThan(0);
      }
    }
  });

  // Design spec §6 table: clearing share of the row's length (B3 12–18%, B2 10–14%, B1 6–10%).
  it.each([
    [0, 0.12, 0.18],
    [1, 0.1, 0.14],
    [2, 0.06, 0.1],
  ])('row %i keeps its clearing share of the length inside the design range', (ri, lo, hi) => {
    const p = rows[ri]!;
    const c: [number, number] = [0, 0];
    let open = 0;
    let len = 0;
    for (const seed of SEEDS) {
      const key = rowKey(seed, ri);
      for (let cell = 0; cell < 400; cell++) {
        clearingAt(p, key, (cell + 0.5) * p.wave, c);
        open += Math.max(0, c[1] - c[0]);
        len += p.wave;
      }
    }
    expect(open / len).toBeGreaterThanOrEqual(lo);
    expect(open / len).toBeLessThanOrEqual(hi);
  });

  it.each([0, 1, 2])('row %i keeps its tall-tree rate and height bounds for every seed over 1 km', (ri) => {
    const p = rows[ri]!;
    const tallH = p.tallH * p.hMax;
    for (const seed of SEEDS) {
      const o = genRow(p, rowKey(seed, ri), 0, 1000, 1, 1e6, createRowTrees());
      let tall = 0;
      for (let i = 0; i < o.n; i++) {
        const h = o.h[i]!;
        // hMin less the clearing-edge ×0.85 and the twin push ×0.94 (design spec §6), up to the tall height plus a twin push.
        expect(h).toBeGreaterThanOrEqual(p.hMin * 0.85 * 0.94 - 1e-9);
        expect(h).toBeLessThanOrEqual(tallH * 1.06 + 1e-9);
        if (Math.abs(h - tallH) < 0.07 * tallH) tall++;
      }
      // About 1 in 12 (1 in 16 on B1): a 1 km sample of ~300–400 trees stays within 0.4×–1.8× of the rate.
      expect(tall / o.n, `seed ${seed}`).toBeGreaterThan(p.tall * 0.4);
      expect(tall / o.n, `seed ${seed}`).toBeLessThan(p.tall * 1.8);
    }
  });

  it.each([0, 1, 2])('row %i jitters every tree within its configured ± jitter of its lattice slot', (ri) => {
    const p = rows[ri]!;
    const step = p.spacing * 0.7;
    const o = genRow(p, rowKey(7, ri), 0, 2000, 1, 1e6, createRowTrees());
    for (let i = 0; i < o.n; i++) expect(Math.abs(o.x[i]! - (o.slot[i]! + 0.5) * step)).toBeLessThanOrEqual(p.jitter * step + 1e-9);
  });

  it.each([0, 1, 2])('row %i never stands two neighbouring trees within 4 percent of the same height (no twins)', (ri) => {
    const p = rows[ri]!;
    for (const seed of SEEDS) {
      const o = genRow(p, rowKey(seed, ri), 0, 1000, 1, 1e6, createRowTrees());
      for (let i = 1; i < o.n; i++) {
        if (o.x[i]! - o.x[i - 1]! >= 3 * p.spacing) continue;
        expect(Math.abs(o.h[i]! - o.h[i - 1]!) / o.h[i - 1]!, `seed ${seed} at x ${o.x[i]}`).toBeGreaterThanOrEqual(0.04 - 1e-9);
      }
    }
  });

  it.each([0, 1, 2])('row %i never leaves a gap as wide as the frame at the desktop calm framing', (ri) => {
    const p = rows[ri]!;
    const frame = (2 * rowHalf(ROW_Z[ri]!)) / 1.15;
    const g = SEEDS.flatMap((s) => gaps(p, rowKey(s, ri)));
    expect(Math.max(...g)).toBeLessThan(frame / 2);
  });
});

describe('rowSpecies', () => {
  it('turns every emergent tall aspen into a pine or fir and leaves ordinary trees on the row shares', () => {
    const hMax = 12;
    let aspens = 0;
    for (let id = 0; id < 5000; id++) {
      const base = pickSpecies(id, PINE_PRESENTATION.vegetation.shares[1]);
      expect(rowSpecies(id, PINE_PRESENTATION.vegetation.shares[1], hMax, hMax)).toBe(base);
      const tall = rowSpecies(id, PINE_PRESENTATION.vegetation.shares[1], hMax * 1.35, hMax);
      expect(tall).not.toBe('aspen');
      if (base === 'aspen') aspens++;
      else expect(tall).toBe(base);
    }
    expect(aspens, 'the B1 shares include aspens to convert').toBeGreaterThan(300);
  });

  it.each([0, 1, 2])('row %i draws only conifers above 1.1 × hMax, and still has aspens below it where the shares allow', (ri) => {
    const p = rows[ri]!;
    const o = genRow(p, rowKey(7, ri), 0, 3000, 1, 1e6, createRowTrees());
    let tall = 0;
    let aspens = 0;
    for (let i = 0; i < o.n; i++) {
      const id = o.slot[i]! * 7 + ri * 100003;
      const sp = rowSpecies(id, SHARES[ri]!, o.h[i]!, p.hMax);
      if (o.h[i]! > p.hMax * 1.1) {
        tall++;
        expect(sp).not.toBe('aspen');
      } else if (sp === 'aspen') aspens++;
    }
    expect(tall).toBeGreaterThan(10);
    if ((SHARES[ri]![2] ?? 0) > 0) expect(aspens).toBeGreaterThan(10);
  });
});

describe('genRow while the camera pans (criterion 24)', () => {
  // M4.94-QA-1 (fixed): the cap used to trim trees at both window ends, so trees near the screen edges popped.
  it.each([0, 1, 2])('row %i never pops a tree inside the visible frame on High while the camera pans', (ri) => {
    const p = rows[ri]!;
    const half = rowHalf(ROW_Z[ri]!);
    const cap = Math.ceil((2 * half) / p.spacing) + 2;
    const key = rowKey(1, ri);
    let prev: Set<number> | null = null;
    for (let cx = 0; cx < 2000; cx += 0.5) {
      const o = genRow(p, key, cx - half, cx + half, 1, cap, createRowTrees());
      const kept = new Set(Array.from(o.slot.subarray(0, o.n)));
      if (prev) {
        const all = genRow(p, key, cx - half, cx + half, 1, 1e6, createRowTrees());
        for (let i = 0; i < all.n; i++) {
          if (Math.abs(all.x[i]! - cx) >= half / 1.15) continue;
          expect(kept.has(all.slot[i]!), `camX ${cx}: tree at x ${all.x[i]!.toFixed(1)} pops`).toBe(prev.has(all.slot[i]!));
        }
      }
      prev = kept;
    }
  });

  it.each([
    [0, 1],
    [1, 1],
    [2, 1],
    [0, 0.85],
    [1, 0.85],
    [2, 0.85],
    [0, 0.6],
    [1, 0.6],
    [2, 0.6],
  ])('row %i at density %f keeps the same slots and heights inside the overlap of every small pan step', (ri, dens) => {
    const p = rows[ri]!;
    const half = rowHalf(ROW_Z[ri]!);
    const cap = Math.ceil((2 * half) / p.spacing) + 2;
    for (const seed of [1, 7, 4242]) {
      const key = rowKey(seed, ri);
      let prev = genRow(p, key, -half, half, dens, cap, createRowTrees());
      let prevMap = new Map<number, number>();
      for (let i = 0; i < prev.n; i++) prevMap.set(prev.slot[i]!, prev.h[i]!);
      for (let cx = 0.13; cx < 600; cx += 0.37) {
        const o = genRow(p, key, cx - half, cx + half, dens, cap, createRowTrees());
        const map = new Map<number, number>();
        for (let i = 0; i < o.n; i++) map.set(o.slot[i]!, o.h[i]!);
        const lo = cx - half + 0.37;
        const hi = cx + half - 0.37;
        for (let i = 0; i < o.n; i++) {
          if (o.x[i]! < lo || o.x[i]! > hi) continue;
          expect(prevMap.get(o.slot[i]!), `seed ${seed} camX ${cx.toFixed(2)}: slot ${o.slot[i]} appears or changes height`).toBe(o.h[i]);
        }
        for (const [slot, h] of prevMap) {
          const x = prev.x[Array.from(prev.slot.subarray(0, prev.n)).indexOf(slot)]!;
          if (x < lo || x > hi) continue;
          expect(map.get(slot), `seed ${seed} camX ${cx.toFixed(2)}: slot ${slot} disappears`).toBe(h);
        }
        prev = o;
        prevMap = map;
      }
    }
  });
});
