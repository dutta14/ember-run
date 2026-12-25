/** World tuning: the run window, global terrain layout, deer spawns, scoring and objectives. */

export const WORLD = {
  /** Leftmost generated column (m). The starting fire sits at x ∈ [-20, -5]. */
  MIN_X: -60,
  FOX_START_X: 20,
  /** Terrain is generated at least this far ahead of the fox. */
  GENERATE_AHEAD: 140,
  /** Fire is simulated from (fox.x - BEHIND) unless the front or a refuge needs more. */
  ACTIVE_BEHIND: 120,
  ACTIVE_AHEAD: 90,
  ACTIVE_FRONT_MARGIN: 30,
  ACTIVE_REFUGE_MARGIN: 40,
  START_FIRE_FROM: -20,
  START_FIRE_TO: -5,
} as const;

export const TERRAIN = {
  CHUNK: 256,
  HILL_AMP: 6,
  HILL_WAVELENGTH: 80,
  HILL_OCTAVES: 3,
  BUMP_AMP: 0.6,
  BUMP_WAVELENGTH: 7,
  /** x ∈ [MIN_X, FLAT_END] is flat; heights blend in over FLAT_BLEND metres after it. */
  FLAT_END: 40,
  FLAT_BLEND: 40,
  FIRST_STREAM_X: 180,
  STREAM_GAP_MIN: 220,
  STREAM_GAP_MAX: 380,
  STREAM_W_MIN: 5,
  STREAM_W_MAX: 8,
  /** Stream bed sits this far below the lower bank. */
  STREAM_DIP: 1.2,
  /** Water surface height above the stream bed. */
  WATER_DEPTH: 0.55,
  TREE_GAP_MIN: 3,
  TREE_GAP_MAX: 9,
  BANK_ZONE: 12,
  BANK_TREE_GAP_MIN: 2,
  BANK_TREE_GAP_MAX: 4,
  TREE_H_MIN: 5,
  TREE_H_MAX: 11,
  CANOPY_MIN: 0.6,
  CANOPY_MAX: 1.0,
  SHRUB_CHANCE: 0.35,
  SHRUB_MIN: 0.2,
  SHRUB_MAX: 0.8,
  GRASS_MIN: 0.4,
  GRASS_MAX: 0.7,
  MOISTURE_MIN: 0.08,
  MOISTURE_MAX: 0.3,
  /** Columns this close to water are a little damper (riparian strip). */
  RIPARIAN_ZONE: 3,
  RIPARIAN_MOISTURE: 0.45,
  FIRST_RABBIT_X: 70,
  RABBIT_GAP_MIN: 120,
  RABBIT_GAP_MAX: 200,
  /** Dense stand behind the start so the opening fire is a proper crown fire. */
  START_STAND_TO: 0,
} as const;

export const SCORE = {
  RABBIT_BASE: 100,
  RABBIT_PER_M: 1 / 1000,
  PROTECTED_BONUS: 250,
  CLOSE_CALL: 50,
} as const;

export type ObjectiveId = 'save3InRun' | 'backburnRefuge' | 'reach800';

export interface ObjectiveDef {
  readonly id: ObjectiveId;
  readonly kind: 'savedInRun' | 'protectedRefuges' | 'distance';
  readonly target: number;
}

export const LEVEL_1_OBJECTIVES: readonly ObjectiveDef[] = [
  { id: 'save3InRun', kind: 'savedInRun', target: 3 },
  { id: 'backburnRefuge', kind: 'protectedRefuges', target: 1 },
  { id: 'reach800', kind: 'distance', target: 800 },
];

/** M4 (T1): deer spawn list (terrain, separate RNG stream so existing seeds keep their layout). */
export const DEER = {
  /** First possible spawn x (400 m from the start). */
  FIRST_X: WORLD.FOX_START_X + 400,
  GAP_MIN: 280,
  GAP_MAX: 420,
} as const;
