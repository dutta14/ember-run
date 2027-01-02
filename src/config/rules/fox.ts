/** Fox tuning: running, jumping, landing, stamina and the ember. */

export const FOX = {
  /** M4.9 owner change ("it's a fox after all"): cruise 7.5 → 8.5; push stays +2 (held 10.5); dash peak 13.5. */
  RUN_SPEED: 8.5,
  PUSH: 2,
  WALK_BACK: -3,
  /** M4.9: 10 → 11.3 with the faster cruise, so 95% of cruise still takes about 0.71 s. */
  ACCEL: 11.3,
  /** M4.9: 16 → 12 (about 1.2 g; a stop from the 8.5 cruise in about 0.71 s and 3.0 m, a slight skid of weight). */
  BRAKE: 12,
  AIR_CONTROL: 0.35,
  UPHILL_SLOW: 0.35,
  MAX_SLOPE: 0.5,
  JUMP_VY: 9,
  GRAVITY: 30,
  /** M4.9: 0.25 → 0.15, so a full hold peaks at about 2.0 m (2.47 before; 0.2 measured 2.29). */
  JUMP_HOLD_MAX: 0.15,
  JUMP_HOLD_GRAVITY: 0.4,
  COYOTE: 0.1,
  JUMP_BUFFER: 0.1,
  DASH_TIME: 0.35,
  DASH_COST: 0.3,
  STAMINA_REGEN: 0.15,
  SMOKE_REGEN_MULT: 0.3,
  HEAT_RADIUS: 6,
  HEAT_GAIN: 0.32,
  /** Extra heat per second per unit of column intensity when standing in flames. */
  IN_FIRE_HEAT: 0.45,
  /**
   * M4.9 Track F: heat per second for standing (grounded) in a burning column, by the hottest burning kind there, on top
   * of the intensity terms. Inside even a thin wildfire grass front this is lethal in about 1–1.5 s (stop-and-wait:
   * 40/40 seeds), so waiting out the front is never a strategy. Running head-on through a full grass front at cruise
   * costs about 0.96. A fox in the air (any jump, even a tap) takes none; your own low backburn adds none (its
   * intensity terms still apply, about 0.05/s).
   */
  IN_FIRE_BASE: { WILD: 0.4, BACKBURN: 0 },
  HEAT_COOL: 0.12,
  COOL_EXPOSURE: 0.12,
  SOAK_TIME: 3,
  CLOSE_CALL_HIGH: 0.85,
  CLOSE_CALL_LOW: 0.5,
  HEAT_WARN: 0.75,
  /**
   * M13.5 decision 36, radiant pre-heat: within `PRE_HEAT_RANGE` m ahead of the wildfire head (`wildFrontX`; backburns
   * never count) the fox gains `PRE_HEAT_GAIN × (1 − gap / PRE_HEAT_RANGE)` heat per second, a linear ramp from 0 at the
   * range to the full gain at contact. It never lifts heat past `PRE_HEAT_CEIL`, so only contact kills (decision 11);
   * the normal cooling still runs, so a fox that pulls away cools off.
   */
  PRE_HEAT_RANGE: 14,
  PRE_HEAT_GAIN: 1.7,
  PRE_HEAT_CEIL: 0.8,
  /** Water surface tolerance for "in the water". */
  WADE_TOLERANCE: 0.15,
  /** M4.9 wading (physics audit §2.4): target speed, acceleration and jump launch multipliers in a stream. */
  WATER_SPEED_MULT: 0.45,
  WATER_ACCEL_MULT: 0.6,
  WATER_JUMP_MULT: 0.7,
  /** Deceleration (m/s²) while wading faster than the wading target: the splash that checks a running entry. */
  WATER_DRAG: 20,
} as const;

/** Movement tuning that changed in M3 (design spec A.3). `?feel=0` swaps in `MOVE_M2`. */
export interface MoveTuning {
  DOWNHILL_FAST: number;
  DASH_BOOST: number;
  /** Multiplier on vy when the jump button is released while still rising (1 = no cut). */
  JUMP_CUT: number;
  /** Below this |vy| while airborne, gravity × APEX_HANG_GRAVITY. */
  APEX_HANG_VY: number;
  APEX_HANG_GRAVITY: number;
  /** Gravity multiplier while falling (vy < 0). */
  FALL_GRAVITY: number;
  MAX_FALL: number;
  /** Grounded, not braking, faster than the target: slow down at this rate. */
  COAST_DECEL: number;
  /** Impact speed (m/s, along the ground normal) where the landing dip starts. */
  LAND_HARD: number;
  LAND_DIP_MAX: number;
  /** Clean landing onto a downslope (slope ≤ −0.1, impact < 6): +vx. */
  LAND_SLOPE_BOOST: number;
  MAX_SPEED: number;
}

export const MOVE: MoveTuning = {
  DOWNHILL_FAST: 0.4,
  DASH_BOOST: 5,
  JUMP_CUT: 0.6,
  APEX_HANG_VY: 1.5,
  APEX_HANG_GRAVITY: 0.7,
  FALL_GRAVITY: 1.25,
  MAX_FALL: 20,
  COAST_DECEL: 4,
  LAND_HARD: 12,
  LAND_DIP_MAX: 1.5,
  LAND_SLOPE_BOOST: 1,
  /** Kept at 16 in M4.9 (owner; audit asked 14): guard rail 2 needs max-gust fire ROS < MAX_SPEED − 1.5, and the ROS cap is 14. */
  MAX_SPEED: 16,
};

/** M2 movement (the `?feel=0` A/B arm): identical to the pre-M3 `moveFox`. */
export const MOVE_M2: MoveTuning = {
  DOWNHILL_FAST: 0.3,
  DASH_BOOST: 6,
  JUMP_CUT: 1,
  APEX_HANG_VY: 0,
  APEX_HANG_GRAVITY: 1,
  FALL_GRAVITY: 1,
  MAX_FALL: Infinity,
  COAST_DECEL: 10,
  LAND_HARD: Infinity,
  LAND_DIP_MAX: 0,
  LAND_SLOPE_BOOST: 0,
  MAX_SPEED: Infinity,
};

/** Landing classification shared by the sim (clean landing) and feel cues. */
export const LANDING = {
  CLEAN_SLOPE: -0.1,
  CLEAN_MAX_IMPACT: 6,
  DIP_MIN_SLOPE: -0.08,
  DIP_RANGE: 4,
} as const;

export const EMBER = {
  LIFE: 14,
  FADING_AT: 3,
  PICKUP_RADIUS: 2.5,
  DRIFT_TOUCH: 0.9,
  /** Vertical pickup reach around the fox's mouth (m). Below is generous so a jump over a landed drift takes it. */
  DRIFT_REACH_ABOVE: 1.2,
  DRIFT_REACH_BELOW: 3,
  DRIFT_FALL: 0.8,
  DRIFT_START_HEIGHT: 4.5,
  DRIFT_SMOLDER: 9,
  DRIFT_EVERY_MIN: 6,
  DRIFT_EVERY_MAX: 10,
  DRIFT_AHEAD_MIN: 25,
  DRIFT_AHEAD_MAX: 45,
  NO_EMBER_TOAST_EVERY: 2,
  /** Seconds after a drop before auto-pickup re-arms (M4.9). */
  REPICK_LOCK: 1.5,
  MAX_DRIFTS: 6,
} as const;

/** From `sim/embers.ts` (M9.97). */
export const EMBER_PICKUP = {
  FOX_MOUTH_Y: 0.45,
};
