/** UI timing: the store rate, toasts, hints and the run-over screen (from `config/ui.ts`, M9.97). */

export const UI = {
  STORE_HZ: 20,
  TOAST_MS: 2400,
  OBJECTIVE_TOAST_MS: 3500,
  MAX_TOASTS: 2,
  MERGE_WINDOW_MS: 1500,
  /** HUD toast exit fade (ms); a removed row stays on screen this long (M96-14 keys a re-soak to it). */
  TOAST_EXIT_MS: 160,
  ANNOUNCE_GAP_MS: 1500,
  HINT_MS: 4000,
  RUN_OVER_DELAY_MS: 600,
  RUN_OVER_LOCKOUT_MS: 600,
  DASH_HINT_DELAY_S: 4,
} as const;
