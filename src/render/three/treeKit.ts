import { h01 } from './frame';
import { aspen, ASPEN_SURVIVOR } from './flora/aspen';
import { Builder, TRUNK_W, type Lod, type Rng, type TreeGeometryData } from './flora/builder';
import { fir, pine, spruceR } from './flora/conifer';

/**
 * Procedural tree kit (M3.5 design spec §B.2; M4.95 needle sprays and leaf cards): unit-height,
 * non-indexed trees for three species at three LODs. Pure (no three.js objects) so the triangle
 * budgets and determinism are unit-testable. Charred branch stubs are built into the same geometry
 * and scaled by `branchK` in the shader, so live and charred trees share one instanced draw.
 * The species builders live in `./flora/`; this module is the public face.
 */
export const SPECIES = ['pine', 'fir', 'aspen'] as const;
export type Species = (typeof SPECIES)[number];
export type { Lod, TreeGeometryData };
export { ASPEN_SURVIVOR, spruceR, TRUNK_W };

/** Triangle ceilings per species [LOD0, LOD1, LOD2] (M4.95 architecture §5). */
export const TRI_BUDGET: Record<Species, readonly [number, number, number]> = {
  pine: [1800, 600, 160],
  fir: [1800, 600, 160],
  aspen: [2000, 600, 160],
};

/** Crown band (id = floor(y·7)) that "gap" pines (1 in 3) hide, so sky shows through (§B.2). */
export const GAP_WHORL = 4;

const SEED: Record<Species, number> = { pine: 11, fir: 23, aspen: 37 };

/** Build the geometry for a species at a LOD without the cache (load-time measurement). Deterministic. */
export function buildTreeUncached(species: Species, lod: Lod): TreeGeometryData {
  const seed = SEED[species];
  const rng: Rng = (k) => h01(seed, k);
  const b = new Builder();
  if (species === 'pine') pine(b, lod, rng);
  else if (species === 'fir') fir(b, lod, rng);
  else aspen(b, lod, rng);
  return b.build();
}

const CACHE = new Map<string, TreeGeometryData>();

/** Build (or reuse) the unit-height geometry data for a species at a LOD. Deterministic. */
export function buildTree(species: Species, lod: Lod): TreeGeometryData {
  const key = `${species}-${lod}`;
  const hit = CACHE.get(key);
  if (hit) return hit;
  const d = buildTreeUncached(species, lod);
  CACHE.set(key, d);
  return d;
}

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
