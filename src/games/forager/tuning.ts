import type { BodyTuning } from '../../kernel/body';

/** The forager's feel: a slower walker than Ember Run's fox, so a full basket and the night both bite. */
export const FORAGER_BODY: BodyTuning = {
  RUN_SPEED: 6, PUSH: 1.5, WALK_BACK: -2, ACCEL: 9, BRAKE: 14, AIR_CONTROL: 0.4, UPHILL_SLOW: 0.3, MAX_SLOPE: 0.5,
  JUMP_VY: 8.5, GRAVITY: 26, JUMP_HOLD_MAX: 0.15, JUMP_HOLD_GRAVITY: 0.45, COYOTE: 0.1, JUMP_BUFFER: 0.1,
  DASH_TIME: 0.3, DASH_COST: 0.35, DASH_BOOST: 4, WADE_TOLERANCE: 0.15, DOWNHILL_FAST: 0.3, JUMP_CUT: 0.6,
  APEX_HANG_VY: 1.2, APEX_HANG_GRAVITY: 0.75, FALL_GRAVITY: 1.2, MAX_FALL: 18, COAST_DECEL: 5, MAX_SPEED: 12,
  LAND_HARD: 11, LAND_DIP_MAX: 1, LAND_SLOPE_BOOST: 0.5, CLEAN_SLOPE: -0.1, CLEAN_MAX_IMPACT: 6,
  DIP_MIN_SLOPE: -0.08, DIP_RANGE: 4,
  land: { speed: 1, accel: 1, jump: 1, drag: 0 },
  water: { speed: 0.5, accel: 0.6, jump: 0.75, drag: 16 },
};

/** Rolling hills from column `SAFE` on; a feature (pond or ditch) starts with `FEATURE_CHANCE` per column. */
export const GROUND = { SAFE: 12, FEATURE_CHANCE: 0.06, FEATURE_MIN: 2, FEATURE_MAX: 4, WATER_DEPTH: 0.4, DITCH: 1.2 };

/**
 * The dark starts at x = `START` at `SPEED` m/s, rising by `RAMP` m/s², and is felt `REACH` m ahead of its edge;
 * `CHILL_MAX` seconds of full dark end the run.
 */
export const NIGHT = { START: -40, SPEED: 2.5, RAMP: 0.15, REACH: 6, CHILL_MAX: 1 };

/**
 * Bushes every `GAP_MIN`–`GAP_MAX` m holding `MIN`–`MAX` berries, picked within `REACH` m at `PICK_SPEED` m/s or
 * slower. Each berry in the basket costs `SPEED_PER` of run speed and `JUMP_PER` of jump, down to `LOAD_FLOOR`.
 */
export const BASKET = {
  FIRST: 20, GAP_MIN: 18, GAP_MAX: 40, MIN: 2, MAX: 5, REACH: 1, PICK_SPEED: 1.5,
  SPEED_PER: 0.06, JUMP_PER: 0.04, LOAD_FLOOR: 0.6, POINTS: 10,
};

/** Camps `WIDTH` m wide every `EVERY` m from `FIRST`, out to the end of the `COURSE`. */
export const CAMP = { FIRST: 70, EVERY: 90, WIDTH: 6, COURSE: 1500 };
