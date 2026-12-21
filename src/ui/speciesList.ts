import { plural } from '../copy';
import { SPECIES_ORDER, type Species } from '../sim/species';

export type SpeciesCounts = Readonly<Record<Species, number>>;

/** Species with a non-zero count, in species-table order. */
export function speciesGroups(counts: SpeciesCounts): { species: Species; n: number }[] {
  return SPECIES_ORDER.filter((s) => counts[s] > 0).map((s) => ({ species: s, n: counts[s] }));
}

/**
 * copy.md `{list}`: visible lists join with " · ", screen-reader lists with ", " and a final " and ".
 * An empty count reads "0 rabbits" so the rabbit-only wording holds.
 */
export function speciesList(counts: SpeciesCounts, style: 'visible' | 'sr'): string {
  const parts = speciesGroups(counts).map((g) => plural(`species.${g.species}`, g.n));
  if (parts.length === 0) return plural('species.rabbit', 0);
  if (style === 'visible' || parts.length === 1) return parts.join(' · ');
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1] ?? ''}`;
}
