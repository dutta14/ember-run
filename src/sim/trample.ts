import { LAYER } from '../config/rules/engine';
// FireGrid, not Hazard: trampling edits a fuel layer.
import type { FireGrid } from './fire';
import { SPECIES, type SpeciesRules } from './species';
import type { Rabbit } from './followers';

/** A1: flatten the brush in one column (shrub fuel × `mult`). Idempotent per column. */
export function trample(fire: FireGrid, col: number, mult: number): boolean {
  return fire.trampleLayer(col, LAYER.SHRUB, mult);
}

/** Trample under every following or committed animal whose species tramples. Returns columns newly trampled. */
export function stepTrample(fire: FireGrid, animals: readonly Rabbit[]): number {
  let n = 0;
  for (const a of animals) {
    if (a.state !== 'following' && a.state !== 'committed') continue;
    const rules: SpeciesRules = SPECIES[a.kind];
    if (rules.trample !== null && trample(fire, Math.floor(a.x), rules.trample)) n++;
  }
  return n;
}
