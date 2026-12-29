/** The audio scene: panning view, follower footfalls and foley spacing (from `audio/scene.ts`, M9.97). */

/** The screen the pan follows: the fox sits at FOX_SX of a VIEW_M-wide view. */
export const SOUND_SCENE = {
  FOX_SX: 0.35,
  VIEW_M: 36,
};

/** S2: per-species follower footfall voice (null = silent, e.g. owlets fly). `hz` scales the gait rate. */
export const FOLLOWER_STEP = {
  rabbit: { id: 'stepThump' as const, hz: 1.6, db: -2 },
  deer: { id: 'stepHoof' as const, hz: 0.8, db: 0 },
  owlet: null,
};

/** S2: only the followers nearest the fox are voiced, and one voice id never restarts within `gapS`. */
export const FOLLOWER_FOLEY = { voiced: 3, gapS: 0.09, rustleGapS: 0.35 };

/** Inline values from `audio/scene.ts` (M9.97 completion pass). */
export const SOUND_SCENE_CURVES = {
  createScene: {
    roarCutoff: 180,
    firePan: -0.75,
    crackleCutoff: 2200,
    waterCutoff: 3500,
    carriedCutoff: 2400,
    tunnel: 18000,
  },
  windSwell: {
    ret: 0.6,
  },
  updateScene: {
    roar: 0.05,
    roarDbToGainDb: -46,
    roarDbToGainDb2: 30,
    roarPowY: 1.3,
    roarCutoff: 180,
    roarCutoff2: 420,
    firePan: -0.75,
    firePan2: 0.55,
    crackle: 0.1,
    crackleDbToGainDb: -44,
    crackleDbToGainDb2: 26,
    crackleSparseSmoothstepA: 0.4,
    crackleSparseSmoothstepB: 0.8,
    crackleDenseSmoothstepA: 0.3,
    crackleDenseSmoothstepB: 0.9,
    crackleCutoff: 2200,
    crackleCutoff2: 3800,
    windDbToGainDb: 8,
    windDbToGainDb2: 12,
    windClamp01X: 4,
    windClamp01X2: 10,
    windDbToGainDb3: 10,
    windDbToGainDb4: 12,
    windCenter: 55,
    windCenter2: 140,
    whistleDbToGainDb: -48,
    whistleDbToGainDb2: 14,
    kSmoothstepA: 3,
    waterDbToGainDb: -20,
    waterDbToGainDb2: 3,
    waterCutoff: 2200,
    waterCutoff2: 3500,
    carriedDbToGainDb: -44,
    carriedDbToGainDb2: 6,
    carriedDbToGainDb3: -38,
    carriedCutoff: 1600,
    carriedCutoff2: 800,
    carriedCutoff3: 2400,
    heartbeat: 70,
    heartbeat2: 30,
    heartbeatClamp01X: 0.85,
    heartbeatClamp01X2: 0.15,
    tunnel: 2500,
    tunnel2: 18000,
  },
  update: {
    hzMaxValues: 1.1,
    hzMinValues: 4.2,
    hzMinValues2: 1.1,
    hzMinValues3: 0.28,
    floorX: 0.1,
    floorX2: 0.1,
    floorX3: 0.6,
    floorX4: 0.6,
    phase: 0.37,
    emitDb: -2,
  },
  stepDb: {
    n: 2,
    ret: -6,
    n2: 7.5,
    ret2: -6,
    ret3: 6,
    ret4: 2,
    ret5: 5.5,
    minValues: 2,
    minValues2: 2,
    minValues3: 7.5,
    minValues4: 3.5,
  },
  stingersFor: {
    n: 40,
    db: {
      log10X: 12,
    },
    dbV2: -12,
    addDelay: 0.12,
    addDelay2: 0.12,
    minValues: 3,
    addDelay3: 0.15,
    dbV3: 3,
    dbV4: -4,
    addDelay4: 0.18,
  },
};
