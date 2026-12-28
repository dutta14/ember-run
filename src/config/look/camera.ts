/** View scale shared by both renderers and the 3D camera (from `config/view.ts`, M9.97). */

export const RENDER = {
  /** Largest animation step a renderer takes per frame, so a hitch doesn't jump animations (the loop applies it; lifted with `?catchup=1`). */
  MAX_ANIM_DT: 0.1,
  BASE_PX_PER_M: 24,
  BASE_VIEW_H: 720,
  SCALE_MIN: 0.6,
  SCALE_MAX: 1.5,
  ACTOR_SCALE: 1.6,
  ACTOR_SCALE_SMALL: 1.9,
  SMALL_VIEW_H: 480,
  FOX_ANCHOR: 0.35,
  FOX_ANCHOR_NARROW: 0.3,
  NARROW_ASPECT: 1.4,
  NEARNESS_RANGE: 90,
  NEARNESS_TAU: 0.6,
  MAX_DPR: 2,
  /** Rabbits are drawn this much larger than `ACTOR_SCALE` so ears and tail read. */
  RABBIT_SCALE: 1.3,
} as const;

/** 2.5D Three.js renderer (M2). 3D-only values; shared framing still comes from FRAMING/INSET. */
export const RENDER3D = {
  /** Vertical field of view and camera pitch (degrees, negative = looking down). */
  FOV: 30,
  PITCH: -8,
  NEAR: 0.5,
  FAR: 1200,
  /** 3D nearness curve: 0 beyond NEAR_FAR_M, 1 at NEAR_FULL_M, shaped by NEAR_POW. */
  NEAR_FAR_M: 45,
  NEAR_FULL_M: 3,
  NEAR_POW: 1.8,
  /** Small viewports (h < RENDER.SMALL_VIEW_H): calm framing shows this many metres; never wider than MAX_W_SMALL. */
  CALM_W_SMALL: 32,
  MAX_W_SMALL: 72,
  /** Ground line under the fox, fraction of the height from the top: [calm, wide]. */
  GROUND_LINE: [0.7, 0.76] as readonly number[],
  GROUND_LINE_SMALL: [0.62, 0.7] as readonly number[],
  /** Phones: calm fox anchor while the refuge inset is live, so the inset fits left of the fox. */
  INSET_ANCHOR_SMALL: 0.42,
  ACTOR_SCALE: 1.9,
  ACTOR_SCALE_SMALL: 2.2,
  /** Rabbits are this much larger than the fox scale. */
  RABBIT_SCALE: 1.5,
  /** Title camera. */
  TITLE_DIST: 40,
  TITLE_PITCH: -6,
  TITLE_FOX_FRAC: 0.62,
  /** M96-13: title ground (actor lane) as a fraction of the view height, below the menu row; 0.93 at ≤ 479 px tall. */
  TITLE_GROUND_LINE: 0.86,
  TITLE_GROUND_LINE_SHORT: 0.93,
  TITLE_SHORT_MAX_H: 479,
  /** Fire point lights. */
  LIGHT_BIN_M: 4,
  LIGHT_DISTANCE: 26,
  LIGHT_Z: 1.5,
  /** Milliseconds allowed for the 3D chunk + scene build before falling back to 2D. */
  LOAD_TIMEOUT_MS: 10000,
} as const;
