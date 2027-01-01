import { WORLD } from '../../../config/rules/world';
import { DIFFICULTY } from './definitions';

/** A terrain refuge as the spacing reads it: `[x0, x1, kind]`. */
export type RefugeSpan = readonly [number, number, 'stream' | 'rock'];

/** Terrain refuges (stream, rock) with `x0` up to `upTo`, in `x0` order. Meadows are player-made and never count. */
export function terrainSpans(defs: Iterable<{ readonly kind: string; readonly x0: number; readonly x1: number }>, upTo: number): RefugeSpan[] {
  const out: RefugeSpan[] = [];
  for (const d of defs) if ((d.kind === 'stream' || d.kind === 'rock') && d.x0 <= upTo) out.push([d.x0, d.x1, d.kind]);
  return out.sort((a, b) => a[0] - b[0]);
}

/** One consecutive pair: edge-to-edge spacing (m), the reference fox's stage on reaching `prev`, and its 500 m band. */
export interface SpacingPair {
  readonly gap: number;
  /** Null when the reference fox never reached `prev.x0`: the pair counts only in its band. */
  readonly stage: number | null;
  readonly band: number;
}

/**
 * PM criterion 21: consecutive pairs `next.x0 − prev.x1` whose `next.x0` is within `furthest` (the furthest any
 * policy reached on the seed). `reach[s]` is the reference fox's furthest x by the end of stage s (null if it never
 * lived there), so a pair belongs to the first stage whose reach covers `prev.x0`. Bands are by `prev.x0`.
 */
export function spacingPairs(spans: readonly RefugeSpan[], furthest: number, reach: readonly (number | null)[]): SpacingPair[] {
  const out: SpacingPair[] = [];
  for (let i = 1; i < spans.length; i++) {
    const prev = spans[i - 1];
    const next = spans[i];
    if (!prev || !next || next[0] > furthest) continue;
    const s = reach.findIndex((r) => r !== null && r >= prev[0]);
    out.push({ gap: next[0] - prev[1], stage: s < 0 ? null : s, band: Math.floor(prev[0] / DIFFICULTY.BAND_M) });
  }
  return out;
}

/** The first terrain refuge's near edge from the fox's start (m), or null with none generated. */
export const firstRefugeAt = (spans: readonly RefugeSpan[]): number | null =>
  spans[0] === undefined ? null : spans[0][0] - WORLD.FOX_START_X;
