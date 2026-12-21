/**
 * Perimeter contrast metric (actor-fidelity-spec §2.5): the real halo-deletion gate. Pure functions over a
 * label mask (0 background, k = actor k) and a per-pixel relative-luminance image of the same size.
 * Erasable-only TypeScript so `scripts/m45-actor-shots.mjs` can import it under Node's type stripping.
 */
import { clamp01 } from '../colorMath';

export interface EdgeSample {
  x: number;
  y: number;
  inner: number;
  outer: number;
  ratio: number;
  /** OKLab ΔE between the inner and outer colour, the smaller of normal and deuteranopia (0 without colour). */
  de: number;
}

export interface PerimeterResult {
  samples: EdgeSample[];
  /** Share of measured samples that pass (luminance ≥ 3.0:1, or ΔE ≥ 0.15 that survives deuteranopia). */
  p3: number;
  /** Median luminance contrast. */
  median: number;
  /** Longest circular run of consecutive samples under 2.0:1 and under ΔE 0.10. */
  minRun: number;
  pass: boolean;
}

/** Revised gate (art review 2 §2). */
export const RULE = { lum: 3, de: 0.15, share: 0.9, median: 2.5, weakLum: 2, weakDe: 0.1, run: 6 } as const;

export const contrastRatio = (a: number, b: number): number => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

const DIRS: readonly (readonly [number, number])[] = [
  [1, 0],
  [1, 1],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [-1, -1],
  [0, -1],
  [1, -1],
];

/** Moore-neighbour trace of the outer boundary of the label's first (top-left) component, in order. */
export function traceBoundary(mask: ArrayLike<number>, w: number, h: number, label: number): [number, number][] {
  const at = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < w && y < h && mask[y * w + x] === label;
  let sx = -1;
  let sy = -1;
  for (let i = 0; i < w * h && sx < 0; i++) {
    if (mask[i] === label) {
      sx = i % w;
      sy = Math.floor(i / w);
    }
  }
  if (sx < 0) return [];
  const out: [number, number][] = [[sx, sy]];
  let cx = sx;
  let cy = sy;
  // Entered from the west (the scan found no label pixel left of the start).
  let back = 4;
  const limit = 4 * w * h;
  for (let step = 0; step < limit; step++) {
    let found = false;
    for (let k = 1; k <= 8; k++) {
      const d = (back + k) % 8;
      const dir = DIRS[d];
      if (!dir) continue;
      const nx = cx + dir[0];
      const ny = cy + dir[1];
      if (at(nx, ny)) {
        back = (d + 4) % 8;
        cx = nx;
        cy = ny;
        found = true;
        break;
      }
    }
    if (!found || (cx === sx && cy === sy)) break;
    out.push([cx, cy]);
  }
  return out;
}

const pct = (a: number[], q: number): number => {
  if (!a.length) return Number.NaN;
  const s = [...a].sort((x, y) => x - y);
  return s[Math.min(s.length - 1, Math.max(0, Math.round(q * (s.length - 1))))] ?? Number.NaN;
};

/** Longest circular run of `true`. */
export function longestRun(flags: readonly boolean[]): number {
  if (!flags.length) return 0;
  if (flags.every(Boolean)) return flags.length;
  let best = 0;
  let run = 0;
  for (let i = 0; i < flags.length * 2; i++) {
    if (flags[i % flags.length]) {
      run++;
      best = Math.max(best, Math.min(run, flags.length));
    } else run = 0;
  }
  return best;
}

/** Linear sRGB → OKLab (Ottosson 2020). */
export function oklab(r: number, g: number, b: number): [number, number, number] {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}


/** Deuteranopia simulation on linear RGB (Machado, Oliveira & Fernandes 2009, severity 1.0). */
export function deutan(r: number, g: number, b: number): [number, number, number] {
  return [
    clamp01(0.367322 * r + 0.860646 * g - 0.227968 * b),
    clamp01(0.280085 * r + 0.672501 * g + 0.047413 * b),
    clamp01(-0.01182 * r + 0.04294 * g + 0.968881 * b),
  ];
}

const dist = (p: readonly number[], q: readonly number[]): number => Math.hypot((p[0] ?? 0) - (q[0] ?? 0), (p[1] ?? 0) - (q[1] ?? 0), (p[2] ?? 0) - (q[2] ?? 0));

/** OKLab ΔE between two linear-RGB colours: the smaller of the normal and the deuteranopia-simulated distance. */
export function safeDeltaE(a: readonly [number, number, number], b: readonly [number, number, number]): number {
  const n = dist(oklab(...a), oklab(...b));
  const d = dist(oklab(...deutan(...a)), oklab(...deutan(...b)));
  return Math.min(n, d);
}

/**
 * Cell rule (art review 2 §2): a sample passes on luminance ≥ 3.0:1 or colour-blind-safe ΔE ≥ 0.15; the cell
 * passes with ≥ 90% passing samples, median luminance ≥ 2.5:1, and no run of more than 6 samples that are
 * both under 2.0:1 and under ΔE 0.10. `des` defaults to 0 (luminance only).
 */
export function verdict(ratios: readonly number[], des: readonly number[] = []): Pick<PerimeterResult, 'p3' | 'median' | 'minRun' | 'pass'> {
  const idx = ratios.map((_, i) => i).filter((i) => Number.isFinite(ratios[i]));
  if (!idx.length) return { p3: 0, median: 0, minRun: 0, pass: false };
  const r = idx.map((i) => ratios[i] ?? 0);
  const d = idx.map((i) => des[i] ?? 0);
  const p3 = r.filter((x, i) => x >= RULE.lum || (d[i] ?? 0) >= RULE.de).length / r.length;
  const median = pct(r, 0.5);
  const minRun = longestRun(r.map((x, i) => x < RULE.weakLum && (d[i] ?? 0) < RULE.weakDe));
  return { p3, median, minRun, pass: p3 >= RULE.share && median >= RULE.median && minRun <= RULE.run };
}

/**
 * Measure one actor: 64 evenly spaced samples along its traced boundary. `scale` is device px per CSS px
 * (the bands are 0–3 px inside and 4–10 px outside, in CSS px). Samples whose outer band is all other
 * actors are skipped (NaN). `rgb` (linear RGB triplets, w × h × 3) enables the colour test; without it ΔE is 0.
 */
export function perimeter(mask: ArrayLike<number>, lum: ArrayLike<number>, w: number, h: number, label: number, scale = 1, count = 64, rgb?: ArrayLike<number>): PerimeterResult {
  const edge = traceBoundary(mask, w, h, label);
  const samples: EdgeSample[] = [];
  if (edge.length < 8) return { samples, ...verdict([]) };
  const r = Math.max(2, Math.round(2.5 * scale));
  for (let s = 0; s < count; s++) {
    const p = edge[Math.floor((s * edge.length) / count)];
    if (!p) continue;
    const [x, y] = p;
    // Outward normal: from the centroid of nearby label pixels to the sample.
    let mx = 0;
    let my = 0;
    let mn = 0;
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) {
        const xx = x + dx;
        const yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= w || yy >= h || mask[yy * w + xx] !== label) continue;
        mx += dx;
        my += dy;
        mn++;
      }
    let nx = -mx / Math.max(1, mn);
    let ny = -my / Math.max(1, mn);
    const nl = Math.hypot(nx, ny);
    if (nl < 1e-3) continue;
    nx /= nl;
    ny /= nl;
    const inner: number[] = [];
    const outer: number[] = [];
    const inPx: number[] = [];
    const outPx: number[] = [];
    for (let t = -1; t <= 1; t++) {
      const ox = -ny * t;
      const oy = nx * t;
      for (let d = 0; d <= 10 * scale; d += 0.5) {
        const ix = Math.round(x - nx * d + ox);
        const iy = Math.round(y - ny * d + oy);
        if (d <= 3 * scale && ix >= 0 && iy >= 0 && ix < w && iy < h && mask[iy * w + ix] === label) {
          inner.push(lum[iy * w + ix] ?? 0);
          inPx.push(iy * w + ix);
        }
        const qx = Math.round(x + nx * d + ox);
        const qy = Math.round(y + ny * d + oy);
        if (d >= 4 * scale && qx >= 0 && qy >= 0 && qx < w && qy < h && mask[qy * w + qx] === 0) {
          outer.push(lum[qy * w + qx] ?? 0);
          outPx.push(qy * w + qx);
        }
      }
    }
    if (!inner.length || !outer.length) {
      samples.push({ x, y, inner: Number.NaN, outer: Number.NaN, ratio: Number.NaN, de: Number.NaN });
      continue;
    }
    const o = pct(outer, 0.5);
    const bright = o > pct(inner, 0.5);
    const i = pct(inner, bright ? 0.1 : 0.9);
    const de = rgb ? safeDeltaE(medianRgb(rgb, inPx), medianRgb(rgb, outPx)) : 0;
    samples.push({ x, y, inner: i, outer: o, ratio: contrastRatio(i, o), de });
  }
  return { samples, ...verdict(samples.map((s) => s.ratio), samples.map((s) => s.de)) };
}

/** Per-channel median colour of the given pixels. */
function medianRgb(rgb: ArrayLike<number>, px: readonly number[]): [number, number, number] {
  const ch = (c: number): number => pct(px.map((p) => rgb[p * 3 + c] ?? 0), 0.5);
  return [ch(0), ch(1), ch(2)];
}
