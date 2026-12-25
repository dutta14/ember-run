/** Engine tuning: the fixed sim step, fuel layers and the per-tier render budgets. */

export const SIM = {
  /** Fixed simulation step (s). */
  DT: 1 / 60,
  /** Max sim steps per rendered frame; slow frames slow the game rather than skipping physics. */
  MAX_STEPS_PER_FRAME: 5,
  /**
   * `?debug=1&catchup=1` only (E2E on CI's software WebGL): let the sim keep real time by stepping
   * up to this many times per frame, over up to CATCHUP_MAX_FRAME_S of elapsed time. Measured on
   * GitHub-hosted runners: High at 1280×720 draws under 1 fps (2–3 s frames), so the window is 4 s.
   */
  CATCHUP_MAX_STEPS_PER_FRAME: 240,
  CATCHUP_MAX_FRAME_S: 4,
} as const;

export const LAYER = { GROUND: 0, SHRUB: 1, CANOPY: 2 } as const;

export const LAYERS = 3;

/** Per-tier budgets for the 3D renderer (design spec §9). */
export const QUALITY = {
  high: { lights: 6, dprDesktop: 1.5, dprPhone: 1.5, flames: 700, sparks: 400, smoke: 160, misc: 80, bloom: 0.5, bloomThreshold: 0.95, bloomRadius: 0.45, shimmer: true, msaa: 4, cardsPerCell: [3, 3, 6], wallStep: 1.5, tufts: 4 },
  medium: { lights: 4, dprDesktop: 1.25, dprPhone: 1.25, flames: 480, sparks: 260, smoke: 110, misc: 60, bloom: 0.4, bloomThreshold: 0.95, bloomRadius: 0.4, shimmer: false, msaa: 2, cardsPerCell: [2, 2, 4], wallStep: 2, tufts: 3 },
  low: { lights: 2, dprDesktop: 1, dprPhone: 1, flames: 300, sparks: 160, smoke: 70, misc: 40, bloom: 0, bloomThreshold: 1, bloomRadius: 0, shimmer: false, msaa: 0, cardsPerCell: [1, 1, 2], wallStep: 3, tufts: 2 },
  /** Rolling frame-time window and thresholds for Auto. */
  WINDOW_S: 2,
  /** Ignore frames for this long after a run start, resize, tier change or tab return. */
  SETTLE_S: 2,
  DOWN_MS: 20,
  FALLBACK_MS: 24,
  FALLBACK_HOLD_S: 5,
} as const;

/** Decision #27: High's pixel ratio on a desktop screen with DPR ≥ 2 (2× p95 missed the 25 ms target at 1.5). */
export const HIGH_RETINA_DPR = 1.25;
