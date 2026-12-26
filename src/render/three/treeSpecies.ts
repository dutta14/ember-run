import { PINE_CONTENT } from '../../biomes/pine/content';
import { h01 } from './frame';

/** The three tree species (the pine biome's tree content ids) and the per-tree picks the rows make from them. */
export const SPECIES = PINE_CONTENT.trees;
export type Species = (typeof SPECIES)[number];
export type { Lod } from './flora/builder';

/** Crown band (id = floor(y·7)) that "gap" pines (1 in 3) hide, so sky shows through (§B.2). */
export const GAP_WHORL = 4;

/** Per-tree hash `j(id, k)` (§B.1): species, value jitter, sway phase, gap. Render-only. */
export function treeHash(id: number, k: number): number {
  return h01(id * 31 + k, 4099);
}

/** Species for a tree from its id and its row's [pine, fir, aspen] shares. */
export function pickSpecies(id: number, shares: readonly [number, number, number] | readonly number[]): Species {
  const j = treeHash(id, 0);
  const p = shares[0] ?? 1;
  const f = shares[1] ?? 0;
  if (j < p) return 'pine';
  if (j < p + f) return 'fir';
  return (shares[2] ?? 0) > 0 ? 'aspen' : 'fir';
}
