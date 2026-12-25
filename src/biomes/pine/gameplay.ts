import { PINE_FIRE } from './fire';

/**
 * Pine's gameplay half (was the per-biome part of `TERRAIN` and `REFUGE_KINDS.rock.CHANCE`), values unchanged.
 * Typed by its `BIOME_GAMEPLAY` row (annotating it here would import `../gameplay` back: a madge cycle).
 */
export const PINE_GAMEPLAY = {
  shape: { HILL_AMP: 6, HILL_WAVELENGTH: 80, HILL_OCTAVES: 3, BUMP_AMP: 0.6, BUMP_WAVELENGTH: 7 },
  fuel: {
    GRASS_MIN: 0.4,
    GRASS_MAX: 0.7,
    SHRUB_CHANCE: 0.35,
    SHRUB_MIN: 0.2,
    SHRUB_MAX: 0.8,
    CANOPY_MIN: 0.6,
    CANOPY_MAX: 1.0,
    TREE_H_MIN: 5,
    TREE_H_MAX: 11,
    TREE_GAP_MIN: 3,
    TREE_GAP_MAX: 9,
    BANK_TREE_GAP_MIN: 2,
    BANK_TREE_GAP_MAX: 4,
  },
  /** `RIPARIAN_MOISTURE`: columns within `TERRAIN.RIPARIAN_ZONE` of water are a little damper. */
  moisture: { MOISTURE_MIN: 0.08, MOISTURE_MAX: 0.3, RIPARIAN_MOISTURE: 0.45 },
  /** `ROCK_CHANCE`: rocks replace about 1 in 3 streams from `REFUGE_KINDS.rock.FROM_X` on, never twice in a row. */
  refuges: { STREAM_GAP_MIN: 220, STREAM_GAP_MAX: 380, STREAM_W_MIN: 5, STREAM_W_MAX: 8, ROCK_CHANCE: 1 / 3 },
  wildlife: { RABBIT_GAP_MIN: 120, RABBIT_GAP_MAX: 200 },
  wind: { MULT: 1 },
  fire: PINE_FIRE,
};
