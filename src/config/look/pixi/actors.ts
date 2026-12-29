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

/** Follower poses and motion (2D). */
export const FOLLOWER_POSES_2D = {
  slot: {
    cx: 0.4,
    y: 0.2,
    y2: 0.1,
  },
  draw: {
    outlineA: 0.45,
    outlineASmoothstepE0: 0.3,
    outlineASmoothstepE1: 0.7,
    outlineA2: 0.35,
    left: 3,
    right: 3,
    calm: 0.4,
    x: 6.5,
    lift: 0.35,
    lift2: 0.35,
    ph: 16,
    hopY: 0.35,
    sq: 0.25,
    earTilt: 0.6,
    setValue: 0.4,
    y: 4,
    y2: 0.8,
    sq2: 0.15,
    sq3: 0.8,
    sq4: 0.85,
    sq5: 0.85,
    sq6: 1.15,
    earTilt2: 0.4,
    inWater: 0.75,
    settled: 0.75,
    ph2: 2.2,
    ph3: 1.7,
    hopY2: 0.035,
    period: 1.6,
    period2: 1.4,
    earTilt3: 0.18,
    earTilt4: 0.3,
    x2: 0.035,
    xSinX: 47,
    xSinX2: 3,
    cSinX: 7,
    cSinX2: 0.9,
    hopY3: 0.55,
    sq7: 0.2,
    earTilt5: -0.15,
    inWater2: 0.15,
    ttMaxValues: 0.12,
    y3: 1.4,
    yMinValues: 0.35,
    hopY4: 0.04,
    hopYSinX: 7,
    aMinValues: 1.1,
    n: 0.01,
    ph4: 6,
    moving: 0.2,
    n2: 0.08,
    ph5: 3,
    hopY5: 0.08,
    hopY6: 0.22,
    sq8: 0.2,
    sq9: 0.82,
    sq10: 0.9,
    sq11: 0.18,
    earTilt6: 0.15,
    earTilt7: 0.25,
    n3: -0.3,
    earTilt8: 0.15,
    earTilt9: 0.14,
    beakCallArcsY: 0.3,
    setPoseSq: 0.06,
    topSyYm: 0.03,
    topSyYm2: 0.05,
    half: 0.26,
    syYm: 0.2,
    alpha: 0.82,
    alpha2: 0.55,
  },
};

/** Fox pose and motion (2D). */
export const FOX_MOTION_2D = {
  draw: {
    runPhase: 1.6,
    n: 0.3,
    sw: 35,
    sw2: 180,
    swMinValues: 3,
    bob: 0.03,
    rot: 0.8,
    legA: -30,
    legA2: 180,
    legB: 40,
    legB2: 180,
    rot2: -0.35,
    rotMinValues: 0.35,
    rotAtan2X: 0.001,
    rotMinValues2: 0.4,
    bob2: 0.12,
    sxS: 1.15,
    syS: 0.9,
    alphas: [0.25, 0.15, 0.08] as const,
    drawOx: 0.25,
    n2: 3,
    addX: 0.3,
    exLxMx: 0.56,
    exLxMy: 0.52,
    eyLyMx: 0.56,
    eyLyMy: 0.52,
    fading: 3,
    flick: 0.35,
    flickSinX: 12,
    flick2: 0.85,
    flick3: 0.15,
    flickValueNoise1DX: 6,
    glowR: 0.2,
    glowR2: 0.35,
    widthHeight: 2.6,
    alphaMinValues: 0.8,
    maxValues: 0.05,
  },
};

/** Fox tail motion (2D). */
export const FOX_TAIL_MOTION_2D = {
  update: {
    rootX: -0.32,
    rootY: 0.45,
    y: 0.02,
    kPowX: 0.35,
    kPowY: 60,
    speedMinValues: 6,
    droop: 0.05,
    sway: 0.02,
    swaySinX: 2.2,
    ty: 0.03,
    ty2: 0.3,
    n: 1.3,
    x: 1.3,
    y2: 1.3,
  },
  draw: {
    w: 0.16,
    w2: 0.1,
    wMinValues: 1.4,
    w3: 0.12,
    n: 0.7,
  },
};

/** Riders on the fox (2D): the carried owlet's pose and motion. */
export const RIDER_POSES_2D = {
  callArcs: {
    arcStartAngle: 1.15,
    arcEndAngle: 1.85,
    alpha: 0.55,
    k: 0.15,
    k2: 0.9,
    r: 0.25,
    r2: 0.85,
    arcStartAngle2: 1.15,
    arcEndAngle2: 1.85,
    alpha2: 0.7,
    o: 0.3,
  },
  drawCarried: {
    setPoseX: 0.1,
    setPoseX2: 0.16,
    setPoseS: 1.15,
    setPoseS2: 0.1,
  },
  drawFetched: {
    riseMaxValues: 0.4,
    rise: 6,
    fade: 0.7,
    fade2: 0.3,
    paMinValues: 0.3,
    descend: 0.05,
    descendMaxValues: 0.4,
    descend2: 4,
    descend3: 0.35,
    flap: 0.6,
    flap2: 0.7,
    flapSinX: 3.5,
    parentOwlX: 0.6,
    parentOwlX2: 0.35,
    setPoseX: 0.6,
  },
};

/** Rabbit ears (2D): rest tilt (rad) of the near and far ear. */
export const RABBIT_EARS_2D = {
  nearTilt: 0.42,
  farTilt: 0.2,
};
