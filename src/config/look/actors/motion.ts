/** Follower and fox motion and look specs (3D). */

/** Per-species hop, lanes, top and look row (3D). */
export const FOLLOWER_MOTION_3D = {
  owlet: {
    hop: 0.02,
    top: 0.32,
    foldDrop: 0,
    look: {
      coat: 0x7a6a58,
      length: 0.22,
      senseW: 0.5,
    },
    scaleDivisor: 1.5,
    lane: 0.3,
  },
  rabbit: {
    scale: 1,
    hop: 0.12,
    lanes: [0.3, -0.3, 0.5, -0.1, 0.2, -0.4] as const,
    top: 0.3,
    foldDrop: 0,
    look: {
      length: 0.38,
      senseW: 0.6,
    },
  },
  deer: {
    hop: 0.025,
    lanes: [-0.55, -0.75] as const,
    foldDrop: 0.36,
    look: {
      coat: 0xc9a27a,
      length: 0.9,
      senseW: 0.6,
    },
    scaleDivisor: 1.5,
    topAboveHead: 0.14,
  },
  parentOwl: {
    look: {
      length: 1,
    },
    scaleDivisor: 1.5,
    scaleBy: 2.2,
  },
  foxLook: {
    length: 0.8,
    senseW: 0.9,
  },
};

/** Owlet idles (3D): look-arounds and the calling stretch. */
export const OWLET_IDLE_3D = {
  lookYaw: {
    period: 2.5,
    period2: 2.5,
    amp: 40,
    amp2: 30,
    k: 0.25,
    k2: 0.25,
    k3: 0.75,
    k4: 0.75,
    k5: 0.25,
  },
  callPose: {
    call: 0.22,
    settle: 0.4,
    stretch: 0.06,
    lean: -10,
    headPitch: -6,
    stretch2: 1.06,
    stretch3: 0.06,
    lean2: -10,
    lean3: 14,
    headPitch2: -6,
    headPitch3: 24,
    callMinValues: 1.15,
    stretch4: 1.12,
    stretch5: 0.12,
    lean4: 4,
    headPitch4: 18,
  },
  swoopFlap: {
    ret: 5,
    ret2: 5,
    ret3: 50,
    ret4: 0.3,
    ret5: 8,
    ret6: 22,
    cosX: 0.36,
    ret7: 5,
  },
  swoopPose: {
    fadeInMinValues: 0.3,
    fadeOut: 0.75,
    fadeOutMaxValues: 0.75,
    fadeOutMaxValues2: 0.4,
    px: 0.05,
    pz: 0.35,
    flap: 35,
    owlet: 0.6,
    tailMaxValues: 0.25,
    pick: {
      maxValues: 0.1,
    },
  },
};

/** Follower view (3D). */
export const FOLLOWERS_VIEW_3D = {
  update: {
    sr: 1.5,
    n: 0.01,
    visible: 0.01,
  },
  draw: {
    t: 1.37,
    pushCY: 0.04,
    swMaxValues: 1.2,
    swMaxValues2: 2.5,
    pushCY2: 0.035,
  },
};
