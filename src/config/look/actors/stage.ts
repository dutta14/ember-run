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
  /**
   * How long a follower's pose takes to blend into each state it changes to (s, M9.985 criterion 29, decision 31): its
   * limb channels ease from the pose it left, so no bone snaps when it shelters, banks, escapes, scatters or rejoins.
   */
  BLEND_S: { following: 0.25, sheltered: 0.3, banked: 0.3, escaping: 0.3, scattered: 0.3 },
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

/** Follower states (3D): scatter, shelter, banked cheer, escape, follow, idle and call poses and timings. */
export const FOLLOWER_POSES_3D = {
  scatter: {
    x: 5.4,
    z: 7.2,
    lift: 0.3,
    yaw: 0.927,
    yawMinValues: 0.15,
    ear: 15,
    shrink: 0.6,
    hopRate: 16,
    hopHeightBy: 2.5,
  },
  shelter: {
    ht: 0.12,
    sq: 0.1,
    sq2: 0.85,
    sq3: 0.9,
    sq4: 0.85,
    sq5: 1.12,
    ear: 15,
    addY: 0.02,
    addLife: 0.4,
    addY2: 0.05,
    addVx: 2.4,
    addVy: 2.5,
    x: 1.3,
    xExpX: 0.2,
    y: 0.4,
    foldMinValues: 1.5,
    yaw: -2.61,
    hop: 0.025,
    hopSinX: 0.6,
    ear2: 0.15,
    ear3: 8,
    x2: 0.01,
    xSinX: 14,
    xSinX2: 3,
    ear4: 30,
    age: 0.2,
    age2: 0.08,
    sq6: 0.12,
    ear5: -10,
    sink: 0.3,
    yaw2: -1.22,
    n2: 0.64,
    yaw3: -1.22,
    ttMaxValues: 0.12,
    dz: 5.2,
    dzMinValues: 0.35,
    y2: 0.4,
    y3: 0.22,
    hop3: 0.06,
    hopSinX2: 7,
    yaw4: 0.15,
    yawSinX: 3,
    ear6: 10,
    shrinkMinValues: 1.1,
    cheerS: 0.64,
    cheerHopS: 0.32,
    cheerHop: 0.35,
  },
  follow: {
    movingR: 0.2,
    n: 0.08,
    sq: 0.15,
    sq2: 0.94,
    sq3: 0.06,
    lean: 12,
    ear: -10,
    n2: -0.3,
    zMinValues: 4,
    n3: 1.6,
    hop: 0.02,
    pushWakeX: -0.3,
    pushWakeX2: 0.3,
    pushWakeLen: 0.9,
  },
  idle: {
    ear: 0.15,
    ear2: 8,
    z: 0.2,
    look: 0.6,
  },
};

/** Riders on the fox (3D): the carried owlet's pose and motion. */
export const RIDER_POSES_3D = {
  drawRider: {
    headYaw: -0.7,
  },
  drawSwoop: {
    n: 0.01,
    n2: 0.01,
    n3: 0.01,
    setX: 0.45,
    setY: -0.4,
    n4: 0.01,
    setY2: 0.05,
  },
  callPose: {
    pushCY: 0.3,
    pushCW: 1.2,
    pushCH: 1.2,
    pushCA: 0.45,
    pushCM1: 0.12,
    k: 0.15,
    rad: 0.25,
    rad2: 0.85,
    pushCY2: 0.15,
    pushCY3: 0.4,
    pushCA2: 0.7,
    pushCM12: 0.05,
  },
};

/** Actors view (3D). */
export const ACTORS_VIEW_3D = {
  recruitRing: {
    addY: 0.05,
    addZ: 0.3,
    addLife: 0.35,
  },
  dropRing: {
    addY: 0.05,
    addLife: 0.3,
  },
};
