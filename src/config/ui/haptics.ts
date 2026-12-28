/** Haptic patterns and gate (from `config/ui.ts`, M9.97). */

/** Haptic patterns (ms) and gate (design spec C; PM §3.4). */
export const HAPTICS = {
  LAND_HARD: [14],
  DASH: [8, 30, 12],
  EMBER: [6, 40, 6],
  BANKED: [10, 100, 10, 100, 10, 100, 24],
  RUN_OVER: [20, 140, 40],
  SAMPLE: [10],
  MIN_GAP_MS: 150,
} as const;
