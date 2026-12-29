/** Actor staging, follower states, riders and effects for the 3D renderer (from `render/three/`, M9.97). */

/** From `render/three/actorStage.ts` (M9.97). */
export const ACTOR_STAGE_3D = {
  TITLE_RABBIT_X: 19,
  // ── M4.5 A2: box widths come from each family's look row (`senseW`), no species literals ──
  SENSE_W: 0.6,
};

/** From `render/three/actors/followerStates.ts` (M9.97). */
export const FOLLOWER_STATES_3D = {
  HOP_IN_S: 0.45,
  CHEER_S: 2.4,
  SCATTER_S: 1.1,
};

/** From `render/three/actors/parts.ts` (M9.97). */
export const PARTS_3D = {
  /** The fox's lane depth (its z in the world). */
  FOX_Z: 0.15,
  /** Smoothing of the followers' fire nearness (s). */
  RABBIT_NEAR_TAU: 0.5,
};

/** From `render/three/actors/riders.ts` (M9.97). */
export const RIDERS_3D = {
  CALL_EVERY_S: 1.2,
  ARC_S: 0.9,
};

/** From `render/three/actorsWater.ts` (M9.97). */
export const ACTORS_WATER_3D = {
  /** Beyond this depth (+z, toward the camera) the stream bed drops with `floorOffset`, so a flat cut is wrong. */
  FLAT_BED_Z: 3,
};

/** From `render/three/director.ts` (M9.97). */
export const DIRECTOR_3D = {
  TITLE_FOX_X: 14,
  LEAVE_S: 0.6,
};

/** Shared actor effect colours (3D). */
export const ACTOR_COLORS_3D = {
  streak: 0xfff3d6,
};

/** Water splash and drop colours (3D). */
export const ACTOR_FX_COLORS_3D = {
  splash: 0xdff6f8,
  drop: 0xbfe9ef,
};
