/** Motion feel shared by both renderers: perch rows and weather anticipation (from `render/shared/`, M9.97). */

/** From `render/shared/perch.ts` (M9.97). */
export const PERCH = {
  /** Rows behind the fox's lane (z 0.15), so a sheltered animal never overlaps the fox. */
  BACK_ROWS: [-0.95, -1.65] as const,
  /** Half-width kept clear around the fox: its body (~1.4 m) plus the parallax of the back rows. */
  FOX_CLEAR: 1.25,
};

/** From `render/shared/weather.ts` (M9.97). */
export const WEATHER_MOTION = {
  ANTICIPATION: {
    gust: { sway: 0.35, shear: 0.4, leanWarn: 0.21, leanActive: 0.31 },
    lull: { sway: -0.5, shear: -0.8, leanWarn: 0, leanActive: 0 },
  } as const,
  /** Renderer smoothing of the sim smoke (s) and its slew limit under reduced flash (/s), design spec §6/§H. */
  SMOKE_TAU: 0.6,
  SMOKE_SLEW_RF: 0.25,
};
