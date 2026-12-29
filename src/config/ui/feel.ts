/** Feel cues and render juice (from `config/ui.ts`, M9.97). */

/** Feel cues + render juice (M3; design spec B, PM §3.2–3.3). */
export const FEEL = {
  /** Landing tiers by impact (m/s): soft < 7, medium 7–11, hard ≥ 11 (visual/audio, separate from the sim dip). */
  LAND_MEDIUM: 7,
  LAND_HARD: 11,
  /** Landing intensity i = clamp((impact − I0) / RANGE): hop ≈ 0.33, leap ≈ 0.85. */
  LAND_I0: 6,
  LAND_I_RANGE: 9,
  SPEED_MIN: 10,
  SPEED_MAX: 13,
  /** Speed lines hysteresis (m/s) and arming delay (s). */
  LINES_ON: 10.5,
  LINES_OFF: 10,
  LINES_ARM_S: 0.15,
  NEAR_MISS_CLEARANCE: 2,
  NEAR_MISS_INTENSITY: 0.2,
  NEAR_MISS_COOLDOWN: 1.5,
  /** Heat-critical latch (HUD pulse + heartbeat). */
  HEAT_ON: 0.75,
  HEAT_OFF: 0.7,
  /** Camera kicks (3D metres; 2D converts with ppm). */
  KICK_LAND_PX: 5,
  KICK_LAND_MIN_I: 0.35,
  FOV_DASH_DEG: 1.2,
  FOV_SPEED_DEG: 1.5,
  /** Near-miss vignette peak alpha (normal / reduced flash). */
  VIGNETTE_PEAK: 0.22,
  VIGNETTE_PEAK_RF: 0.12,
  /** §4.1b: cleared columns (burnt ground+shrub, or water) that stop ground fire (matches FIRE.FALLOFF reach). */
  GAP_MIN: 3,
  /** The wild front must sit still at a gap this long before it counts as "stopped". */
  STALL_HOLD_S: 1.2,
} as const;
