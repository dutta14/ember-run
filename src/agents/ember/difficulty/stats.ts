import { DIFFICULTY } from './definitions';

/** Ascending copy. */
export const sorted = (xs: readonly number[]): number[] => [...xs].sort((a, b) => a - b);

/** Quantile of ascending `xs` by linear interpolation between closest ranks (Hyndman–Fan type 7); null when empty. */
export function quantile(xs: readonly number[], q: number): number | null {
  if (xs.length === 0) return null;
  const h = (xs.length - 1) * q;
  const lo = Math.floor(h);
  const a = xs[lo] ?? 0;
  const b = xs[Math.min(lo + 1, xs.length - 1)] ?? a;
  return a + (h - lo) * (b - a);
}

export const median = (xs: readonly number[]): number | null => quantile(xs, DIFFICULTY.HALF_Q);

export const mean = (xs: readonly number[]): number | null => (xs.length === 0 ? null : xs.reduce((s, x) => s + x, 0) / xs.length);

/** Median, p10 and p90 with the n behind them. */
export interface Spread3 {
  readonly median: number | null;
  readonly p10: number | null;
  readonly p90: number | null;
  readonly n: number;
}

export function spread3(values: readonly number[]): Spread3 {
  const xs = sorted(values);
  return { median: median(xs), p10: quantile(xs, DIFFICULTY.LOW_Q), p90: quantile(xs, DIFFICULTY.HIGH_Q), n: xs.length };
}

/** A sparse histogram: `[bin, count]` pairs, ascending by bin. */
export type Histogram = readonly (readonly [number, number])[];

/** Merged histograms, ascending by bin. */
export function mergeHistograms(hs: readonly Histogram[]): Histogram {
  const m = new Map<number, number>();
  for (const h of hs) for (const [bin, n] of h) m.set(bin, (m.get(bin) ?? 0) + n);
  return [...m.entries()].sort((a, b) => a[0] - b[0]);
}

/** The value (bin × width) of the bin holding the q-quantile, by nearest rank; null when empty. */
export function histogramQuantile(h: Histogram, q: number, width: number): number | null {
  const total = h.reduce((s, [, n]) => s + n, 0);
  if (total === 0) return null;
  const rank = Math.max(1, Math.ceil(q * total));
  let seen = 0;
  for (const [bin, n] of h) {
    seen += n;
    if (seen >= rank) return bin * width;
  }
  return null;
}
