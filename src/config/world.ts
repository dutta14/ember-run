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
  /** x ∈ [MIN_X, FLAT_END] is flat; heights blend in over FLAT_BLEND metres after it. */
  FLAT_END: 40,
  FLAT_BLEND: 40,
  FIRST_STREAM_X: 180,
  /** Stream bed sits this far below the lower bank. */
  STREAM_DIP: 1.2,
  /** Water surface height above the stream bed. */
  WATER_DEPTH: 0.55,
  BANK_ZONE: 12,
  /** Columns this close to water are a little damper (riparian strip; how damp is per biome). */
  RIPARIAN_ZONE: 3,
  FIRST_RABBIT_X: 70,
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
