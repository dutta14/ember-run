import type { RockFormation } from './rockShelter';

/** A box `[x0, x1, y0, y1, z0, z1]` in a kit part's own frame (+Y up, front +Z, origin at the bottom centre). */
export type BlockSpan = readonly [x0: number, x1: number, y0: number, y1: number, z0: number, z1: number];

/** A mouth socket: an empty under core `parent`, at `at` in its frame. */
export interface BlockSocket {
  readonly parent: string;
  readonly name: 'socket_mouth_l' | 'socket_mouth_r';
  readonly at: readonly [number, number, number];
}

/** A refuge rock kit built of plain boxes: each part's boxes and the cores' mouth sockets. */
export interface RockKitBlocks {
  readonly parts: Readonly<Record<string, readonly BlockSpan[]>>;
  readonly sockets: readonly BlockSocket[];
}

/** A wing: steps of `[x-end, height]` from `x0`, each the part's full depth `d`. */
const steps = (x0: number, d: number, s: readonly (readonly [number, number])[]): BlockSpan[] =>
  s.map(([x1, h], i) => [i === 0 ? x0 : (s[i - 1]?.[0] ?? x0), x1, 0, h, -d / 2, d / 2]);

/** Pile core: lower boulder L left of the mouth, tall R right of it, T as the lintel, both ends tapered to 0.3 H. */
const pileCore = (h: number, stones: number): BlockSpan[] => [
  [-8, -5, 0, 0.3 * h, -4, 4],
  [-5, -2.25, 0, 0.75 * h, -4, 4],
  [1.75, 5, 0, h, -4, 4],
  [5, 8, 0, 0.3 * h, -4, 4],
  [-2.25, 1.75, 0.55 * h, 0.9 * h, -4, 4],
  [-2.25, 1.75, 0, 0.55 * h, -4, -1],
  ...Array.from({ length: stones }, (_, k): BlockSpan => [-7.5 + k, -7 + k, 0, 0.4, 3.6, 4]),
];

/** Knoll core: the rock frame either side of a centred mouth, the crown over it and the hill behind. */
const knollCore = (w: number, h: number, d: number, stones: number): BlockSpan[] => [
  [-w / 2, -2, 0, 0.85 * h, -d / 2, d / 2],
  [2, w / 2, 0, 0.85 * h, -d / 2, d / 2],
  [-2, 2, 0.5 * h, h, -d / 2, d / 2],
  [-2, 2, 0, 0.5 * h, -d / 2, 0],
  ...Array.from({ length: stones }, (_, k): BlockSpan => [w / 2 - 1 - k, w / 2 - 0.5 - k, 0, 0.4, d / 2 - 0.4, d / 2]),
];

const mouth = (core: string, l: number, z: number): BlockSocket[] => [
  { parent: core, name: 'socket_mouth_l', at: [l, 0, z] },
  { parent: core, name: 'socket_mouth_r', at: [l + 4, 0, z] },
];

/**
 * Each formation's kit as plain boxes at the design spec's sizes (M9.982 design-spec §2; wings authored for the
 * right-hand side, inner end at −x), with `stones` small stones at a core's front for a tier's triangle count. The
 * test kit fixtures (`scripts/assets/make-fixtures.ts`) and the code-built stand-in (decision 10, `rockStandIn.ts`) are
 * both built from it.
 */
export function rockKitBlocks(formation: RockFormation, stones: number): RockKitBlocks {
  if (formation === 'pile')
    return {
      parts: {
        core_low: pileCore(5, stones),
        core_tall: pileCore(8, stones),
        trail_l: steps(-2.75, 4.5, [[0, 2.8], [2.75, 1.4]]),
        trail_m: steps(-2.25, 3.5, [[0, 1.8], [2.25, 0.9]]),
        trail_s: steps(-1.75, 2.5, [[0, 1], [1.75, 0.4]]),
      },
      sockets: [...mouth('core_low', -2.25, 3.8), ...mouth('core_tall', -2.25, 3.8)],
    };
  return {
    parts: {
      core_low: knollCore(12, 5.6, 9, stones),
      core_tall: knollCore(13.5, 8.4, 10, stones),
      shoulder_l: steps(-2.25, 8, [[-0.5, 6.7], [2.25, 3.4]]),
      shoulder_r: steps(-3.25, 9, [[-1.1, 6.7], [1.1, 4.6], [3.25, 2.8]]),
      cap_l: steps(-2.75, 5.5, [[-0.9, 3], [0.9, 1.6], [2.75, 0.7]]),
      cap_r: steps(-2.75, 6, [[-0.9, 3.3], [0.9, 1.8], [2.75, 0.8]]),
    },
    sockets: [...mouth('core_low', -2, 4.3), ...mouth('core_tall', -2, 4.8)],
  };
}
