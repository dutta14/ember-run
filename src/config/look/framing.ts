/** Dynamic camera framing and the refuge inset, shared by both renderers (from `config/view.ts`, M9.97). */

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
