/** Global fire rules: fairness limits on spread and spotting, the pressure director, wind shifts and smoke. Fuel physics is per biome (`biomes/pine/fire.ts`). */

export const FIRE = {
  SPOT_MIN: 15,
  SPOT_MAX: 45,
  /** Spot fires land at least this far behind the fox: pressure from behind, never an unpassable wall ahead. */
  SPOT_BEHIND_FOX: 12,
  /** Backburns (ember-lit fire and anything they ignite) are lower intensity and never spot. Spread: `FireTable.BACKBURN`. */
  BACKBURN_INTENSITY: 0.2,
  /**
   * Hard ceiling on spread rate (m/s), any fuel, wind or slope: a cell can't ignite sooner than 1 m ÷ ROS_CAP after the
   * fire reached a neighbour (`capArrival`). Must stay < MOVE.MAX_SPEED − 1.5 (asserted across the fuel range).
   */
  ROS_CAP: 14,
} as const;

export const DIRECTOR = {
  WIND_START: 1.75,
  WIND_PER_M: 0.5 / 500,
  WIND_MAX: 6,
  /** Moisture multiplier falls with distance (fuel dries out), floored. */
  DRYNESS_PER_M: 1 / 4000,
  DRYNESS_MIN: 0.4,
  SPOT_ESCALATION_PER_M: 1 / 1500,
  /** Crown spotting fades in over the first metres so the opening is fair. */
  SPOT_RAMP_M: 2000,
  RUBBER_BAND_GAP: 95,
  RUBBER_BAND_BEHIND: 40,
  RUBBER_BAND_IDLE: 6,
  RUBBER_BAND_COOLDOWN: 2,
  REIGNITE_AFTER: 3,
  REIGNITE_AHEAD: 20,
  FUEL_SEARCH: 30,
} as const;

/** Wind-shift schedule (A10). Per-kind multipliers live in `SHIFT_RULES` below. */
export const WEATHER = {
  /** No shift before this distance (m). */
  FROM_M: 350,
  /** Delay before the first warning once FROM_M is reached (s): a run must see one before it ends. */
  FIRST_MIN_S: 8,
  FIRST_MAX_S: 30,
  /** Gap between one shift settling and the next warning (s). */
  EVERY_MIN_S: 50,
  EVERY_MAX_S: 90,
  /** Lead time of the warning before the wind changes (s). */
  WARN_S: 4,
} as const;

/** Visibility smoke (A11): presentation only, plus the existing `smoky` stamina effect. */
export const SMOKE = {
  /** Columns sampled on each side of the fox (m). */
  RADIUS: 40,
  /** Distance falloff length (m): weight 1 / (1 + (d / FALLOFF)²). */
  FALLOFF: 10,
  /** Wind speed that carries upwind smoke at full weight (m/s); capped at ×2. */
  WIND_REF: 2.5,
  /** Weight of burning columns downwind of the fox (smoke mostly blows away from it). */
  DOWNWIND_W: 0.2,
  /** Raw sample that maps to smoke ≈ 0.63 (1 − e⁻¹). Tuned so `smoky` (> 0.35) tracks the M1 rule (exposure within 14 m > 0.18). */
  SCALE: 8,
  /** Smoothing time constant (s). */
  TAU_S: 1.5,
  /** `fox.smoky` threshold. */
  SMOKY: 0.35,
} as const;

/**
 * Per-kind wind shifts (from `sim/weather.ts`, M9.97), shaped as `sim/weather.ts` `ShiftRules`: `peak` is the effect at
 * full strength, ramps in and out (s; gusts hit fast and die slowly, M4.9 audit §3.11), a hold drawn in
 * [holdMinS, holdMaxS) (s), and relative odds `weight`.
 */
export const SHIFT_RULES = {
  gust: { peak: { wind: 1.5 }, rampS: 1.2, rampOutS: 3, holdMinS: 8, holdMaxS: 12, weight: 1 },
  lull: { peak: { wind: 0.3 }, rampS: 1.5, rampOutS: 1.5, holdMinS: 8, holdMaxS: 12, weight: 1 },
};
