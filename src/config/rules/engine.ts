/** Engine tuning: the fixed sim step and the fuel layers. */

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
