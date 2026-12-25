/** View tuning shared by both renderers: framing, the inset, fire effects and 3D camera numbers. */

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

/** Dynamic camera framing (M1.5). Zoom multiplies `RENDER.BASE_PX_PER_M × uiScale`. */
export const FRAMING = {
  /** Calm running: close enough that the fox is ≥ 40 px tall at 720 p. */
  ZOOM_CALM: 1.65,
  ZOOM_CALM_SMALL: 1.25,
  /**
   * M4.5 review-2: portrait (aspect < 1) zoom multiplier on the 3D rig's calm AND minimum zoom. 1 = off.
   * At 390 px the fire framing holds ZOOM_MIN whenever the front is within ~33 m, so the fox is ~13% wide;
   * 1.4 makes it ~18% but shows ~9 m behind the fox instead of ~12 m. Owner call (decisions U-15).
   */
  ZOOM_PORTRAIT: 1,
  /** Never pull back further than this. */
  ZOOM_MIN: 0.62,
  /** Fox anchor (fraction of width) when the fire is framed behind it. */
  ANCHOR_WIDE: 0.55,
  /** Start framing the fire front when it is this close behind the fox (m)… */
  FIRE_FRAME_DIST: 45,
  /** …fully framed by this distance. */
  FIRE_FRAME_FULL: 33,
  /** Metres of burning forest kept in view behind the front. */
  FIRE_MARGIN: 7,
  /** A spot fire landing this close behind the fox pulls the camera back. */
  SPOT_DIST: 40,
  SPOT_HOLD_S: 3,
  SPOT_MARGIN: 5,
  /** Rabbits hopping into a refuge hold a gentle pull-back so the moment is seen. */
  SHELTER_HOLD_S: 2.2,
  SHELTER_MARGIN: 4,
  /** Critically damped spring smooth time (s) for zoom and anchor. */
  SMOOTH_S: 0.7,
  SMOOTH_S_REDUCED: 1.1,
  /** Ground baseline moves down when zoomed out so the smoke column has sky. */
  BASELINE_CALM: 0.72,
  BASELINE_WIDE: 0.78,
} as const;

/** Picture-in-picture view of an off-screen refuge (M1.5). */
export const INSET = {
  /** Width as a fraction of the viewport, clamped to [MIN_W, MAX_W] px. */
  WIDTH_FRAC: 0.3,
  MIN_W: 168,
  MAX_W: 400,
  ASPECT: 16 / 9,
  MARGIN: 16,
  /** Extra left offset when touch controls are shown (clears the Brake button). */
  TOUCH_CLEAR: 104,
  /** Hide when the viewport is shorter than this (it would cover the action). */
  MIN_VIEW_H: 300,
  /** Keep the inset's right edge this far left of the fox. */
  FOX_CLEAR: 36,
  /** World metres shown left / right of the refuge. */
  VIEW_BEHIND: 17,
  VIEW_AHEAD: 5,
  /** Actors are drawn larger in the inset so the huddle reads at small size. */
  ACTOR_BOOST: 2,
  /** Seconds the inset lingers after the refuge resolves. */
  LINGER_S: 2.5,
  FADE_S: 0.25,
  /** 3D: scene columns built around an inset refuge (left of x0 / right of the water). */
  CONTENT_BEHIND: 70,
  CONTENT_AHEAD: 12,
  /** 3D: least ground left of x0 worth showing; with less room the inset hides instead of showing sky. */
  CONTENT_MIN_BEHIND: 24,
} as const;

/** Fire spectacle budget and look (M1.5). Particle caps are per view (main / inset). */
export const FIRE_FX = {
  FLAME_CAP: 520,
  WALL_CAP: 240,
  SPARK_CAP: 220,
  SMOKE_CAP: 170,
  INSET_SCALE: 0.35,
  /** Towering plume: puffs cycling up a wind-bent column above the main fire. */
  PLUME_PUFFS: 18,
  PLUME_HEIGHT: 70,
  PLUME_RISE: 5,
  /** Burnt trees' glowing cracks cool over this many seconds (M4.9 Track P: 14 → 30, audit §3.5: trunks smoulder 15–40 s). */
  CRACK_COOL_S: 30,
  /** Heat shimmer strength (px at 720 p) and reach ahead of / behind the front (m). M96-2: 8 / 16 → 4 / 4. */
  SHIMMER_PX: 9,
  SHIMMER_AHEAD: 4,
  SHIMMER_BEHIND: 4,
  /** M96-2: flame-top height above the ground used to project the band (m), UV amplitude at full strength, spatial frequency ×. */
  SHIMMER_TOP_M: 4,
  SHIMMER_AMP: 0.0006,
  SHIMMER_FREQ: 3,
  /** M96-2: vertical band around the projected flame tops (screen UV, below / above), feather (UV), luminance gate [lo, hi]. */
  SHIMMER_BAND: [-0.03, 0.05] as readonly [number, number],
  SHIMMER_FEATHER: 0.015,
  SHIMMER_LUMA: [0.5, 1.0] as readonly [number, number],
  /** M96-3: sheet-card base erosion (bottom `band` of the card ± `erode`, noise freq across x) and stable per-card jitter (± m). */
  SHEET_BASE: { band: 0.18, erode: 0.1, noiseFreq: 5, jitterY: 0.15, jitterZ: 0.3 },
  /** M96-3: steady additive ember strip under odd burning ground columns (in the glows batch): size, height, z, α·(aI[0] + aI[1]·I). */
  GLOW_STRIP: { col: 0xff6a2a, w: 2.8, h: 0.45, y: 0.08, z: -0.3, a: 0.3, aI: [0.6, 0.4] as readonly [number, number] },
  /** M96-3: glows batch capacity (was 80; one strip per odd burning column). */
  GLOWS_CAP: 120,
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
