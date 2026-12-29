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

/** From `game/hints.ts` (M9.97). */
export const HINT_TIMING = {
  /** "On screen" for the first-deer hint (m from the fox). */
  HINT_DEER_NEAR_M: 30,
  HINT_TRAMPLE_AFTER_S: 3,
};

/** From `game/rendererHost.ts` (M9.97). */
export const LOADING = {
  LOADING_SHOW_MS: 300,
  LOADING_SLOW_MS: 4000,
};

/** From `game/viewLoss.ts` (M9.97). */
export const VIEW_LOSS = {
  LOST_FINAL_MS: 5000,
  RESTORED_SHOW_MS: 3000,
};

/** From `ui/Flyout.tsx` (M9.97). */
export const FLYOUT = {
  /** Keep a popover at least this far inside the viewport edge (design spec §4.1). */
  EDGE: 16,
  /** Gap between the trigger row and the popover. */
  GAP: 12,
  /** U6: at this width and up, a panel that can't sit below its trigger docks in the right third. */
  SIDE_MIN_W: 992,
  /** Gap between a docked panel and the viewport's right edge (matches title.css `--title-side`). */
  SIDE_EDGE: 48,
};

/** From `ui/Hud.tsx` (M9.97). */
export const HUD_MARKERS = {
  FIRE_HIDDEN_GAP: 90,
  /**
   * M4 A2 left-edge caller marker: shown once the caller is likely off screen (the HUD has no camera, so by
   * distance; the fox sits left of centre and ~10 m behind it is the left edge on a phone) or hidden by smoke.
   */
  CALLER_MARKER_M: 10,
  FIRE_NEAR_GAP: 20,
  STREAM_NEAR: 40,
};

/** From `ui/RunOver.tsx` (M9.97). */
export const RUN_OVER = {
  COUNT_MS: 500,
  STAGGER_MS: 60,
};

/** Refuge hints: how near (m) the rock hint fires. */
export const REFUGE_HINTS_UI = {
  rock: {
    ahead: {
      within: 45,
    },
  },
};
