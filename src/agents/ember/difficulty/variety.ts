import { DIFFICULTY, TOKENS, type Token } from './definitions';

/** Decision variety over one policy's seeds (PM criteria 28–29; decision 13). Shares are 0..1. */
export interface Variety {
  readonly n: number;
  readonly modal: number | null;
  readonly distinct: number | null;
  /** Shannon entropy (bits) of the prefixes ÷ log2(min(N, |alphabet|^prefix)); 0 when N = 1. */
  readonly entropy: number | null;
  /** Mean token-level Levenshtein distance over all unordered pairs; null with fewer than two seeds. */
  readonly edit: number | null;
  /** Seeds whose prefix is shorter than the prefix length. */
  readonly short: number;
  /** The most common prefixes, by count then token string ascending. */
  readonly top: readonly { readonly prefix: string; readonly count: number }[];
  /** Tokens over every sequence's whole window, in alphabet order. */
  readonly tokens: Readonly<Record<Token, number>>;
}

/** A prefix as one string, tokens separated by a space (tokens never contain one). */
export const prefixKey = (p: readonly Token[]): string => p.join(' ');

/** Unit-cost Levenshtein distance between token sequences. */
export function editDistance(a: readonly string[], b: readonly string[]): number {
  let row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      const sub = (row[j - 1] ?? 0) + (a[i - 1] === b[j - 1] ? 0 : 1);
      next.push(Math.min((row[j] ?? 0) + 1, (next[j - 1] ?? 0) + 1, sub));
    }
    row = next;
  }
  return row[b.length] ?? 0;
}

const byCountThenText = (a: readonly [string, number], b: readonly [string, number]): number =>
  b[1] - a[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0);

/** `sequences`: each seed's tokens in the variety window, in order; the prefix is the first `VARIETY_PREFIX`. */
export function variety(sequences: readonly (readonly Token[])[]): Variety {
  const n = sequences.length;
  const tokens = Object.fromEntries(TOKENS.map((t) => [t, 0])) as Record<Token, number>;
  for (const s of sequences) for (const t of s) tokens[t]++;
  const prefixes = sequences.map((s) => s.slice(0, DIFFICULTY.VARIETY_PREFIX));
  const counts = new Map<string, number>();
  for (const p of prefixes) counts.set(prefixKey(p), (counts.get(prefixKey(p)) ?? 0) + 1);
  const ranked = [...counts.entries()].sort(byCountThenText);
  const short = prefixes.filter((p) => p.length < DIFFICULTY.VARIETY_PREFIX).length;
  const top = ranked.slice(0, DIFFICULTY.TOP_OPENINGS).map(([prefix, count]) => ({ prefix, count }));
  if (n === 0) return { n, modal: null, distinct: null, entropy: null, edit: null, short, top, tokens };

  const bits = ranked.reduce((h, [, c]) => h - (c / n) * Math.log2(c / n), 0);
  const reachable = Math.min(n, TOKENS.length ** DIFFICULTY.VARIETY_PREFIX);
  return {
    n,
    modal: (ranked[0]?.[1] ?? 0) / n,
    distinct: counts.size / n,
    entropy: n === 1 ? 0 : bits / Math.log2(reachable),
    edit: meanPairwiseEdit(ranked, n),
    short,
    top,
    tokens,
  };
}

/** Mean edit distance over the N(N−1)/2 seed pairs, computed once per pair of distinct prefixes. */
function meanPairwiseEdit(ranked: readonly (readonly [string, number])[], n: number): number | null {
  if (n < 2) return null;
  const split = ranked.map(([k, c]) => [k === '' ? [] : k.split(' '), c] as const);
  let sum = 0;
  for (let i = 0; i < split.length; i++) {
    for (let j = i + 1; j < split.length; j++) {
      const [a, ca] = split[i] ?? [[], 0];
      const [b, cb] = split[j] ?? [[], 0];
      sum += ca * cb * editDistance(a, b);
    }
  }
  return sum / ((n * (n - 1)) / 2);
}
