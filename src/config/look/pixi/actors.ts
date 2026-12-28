/** Actor looks for the 2D renderer: followers, fox, riders, title poses and deer legs (from `render/pixi/`, M9.97). */

/** From `render/pixi/actors/followers.ts` (M9.97). */
export const FOLLOWERS_2D = {
  /** Seconds for a rabbit's hop from the bank into its huddle slot. */
  HOP_IN_S: 0.6,
  /** Banked rabbits cheer for this long. */
  CHEER_S: 2.4,
  /** Scattering rabbits run off for this long, fading at the end. */
  SCATTER_S: 2.4,
  /** Huddle spacing in rabbit-scale units (≈ 0.6 m at the main view's scale). */
  SLOT_DX: 0.3,
};

/** From `render/pixi/actors/foxTail.ts` (M9.97). */
export const FOX_TAIL_2D = {
  TAIL_LEN: 0.55,
};

/** From `render/pixi/actors/riders.ts` (M9.97). */
export const RIDERS_2D = {
  /** Pre-call lean before the beak opens (s), as the 3D owlet's CALL_OPEN_S. */
  CALL_OPEN_S: 0.15,
};

/** From `render/pixi/foxPose.ts` (M9.97). */
export const FOX_POSE_2D = {
  TITLE_FOX_X: 14,
  LEAVE_S: 0.6,
};

/** From `render/pixi/frame.ts` (M9.97). */
export const FRAME_2D = {
  TITLE_RABBIT_X: 19,
};

/** From `render/pixi/speciesDraw.ts` (M9.97). */
export const SPECIES_DRAW_2D = {
  DEER_UPPER: 0.22,
  DEER_CANNON: 0.25,
  DEER_HOCK: 0.4,
};
