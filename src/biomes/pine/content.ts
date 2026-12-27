/**
 * The content ids the pine biome draws (M9 criterion 17): its trees in `vegetation.shares` order, its props and its
 * scenery pieces. The 3D renderer reads them, so they sit outside `PINE_PRESENTATION`, which the 2D load path carries.
 */
export const PINE_CONTENT = {
  trees: ['pine', 'fir', 'aspen'],
  props: ['boulder', 'log', 'stump'],
  scenery: ['shrub', 'tuft', 'trunk'],
} as const;
