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
