import { h01 } from './frame';
import { aspen, ASPEN_SURVIVOR } from './flora/aspen';
import { Builder, type Lod, type Rng, type TreeGeometryData } from './flora/builder';
import { fir, pine } from './flora/conifer';
import type { Species } from './treeSpecies';

/**
 * Procedural tree kit (M3.5 design spec §B.2; M4.95 needle sprays and leaf cards): unit-height,
 * non-indexed trees for three species at three LODs. Pure (no three.js objects) so the triangle
 * budgets and determinism are unit-testable. Charred branch stubs are built into the same geometry
 * and scaled by `branchK` in the shader, so live and charred trees share one instanced draw.
 * The species builders live in `./flora/`; this module is their public face (species picks: `treeSpecies.ts`).
 */
export type { Lod, TreeGeometryData };
export { ASPEN_SURVIVOR };

/** Triangle ceilings per species [LOD0, LOD1, LOD2] (M4.95 architecture §5). */
export const TRI_BUDGET: Record<Species, readonly [number, number, number]> = {
  pine: [1800, 600, 160],
  fir: [1800, 600, 160],
  aspen: [2000, 600, 160],
};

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
