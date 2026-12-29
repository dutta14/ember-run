/** Fox look and rig for the 3D renderer (from `render/three/species/`, M9.97). */

/** From `render/three/species/fox.ts` (M9.97). */
export const FOX_3D = {
  // ───────────── skeleton (bind pose: every rotation zero; the tables are in foxSkeleton.ts) ─────────────
  FOX_TAIL_SEG: 0.042,
  BODY: [-0.04, 0.42] as readonly [number, number],
  HEAD_AT: [0.36, 0.13, 0] as const,
  EAR_AT: [-0.005, 0.075, 0.042] as const,
  FORE_HIP: [0.22, -0.08, 0.062] as const,
  HIND_HIP: [-0.2, -0.04, 0.062] as const,
  TAIL_AT: [-0.31, 0.045, 0] as const,
};

/** From `render/three/species/foxSkeleton.ts` (M9.97). */
export const FOX_SKELETON_3D = {
  /** Upper / lower leg lengths: fore (shoulder → carpus → paw) and hind (hip → hock → paw). */
  FOX_LEG: { foreUp: 0.17, foreLo: 0.15, hindUp: 0.21, hindLo: 0.17 } as const,
  /** Hind rest angles: the femur back, the hock forward again (a backward hock, spec §3.1). */
  FOX_HOCK: { up: -0.32, lo: 0.52 } as const,
  /** Rotary gallop footfalls (spec §5.1): LH 0, RH 0.10, LF 0.45, RF 0.55, in FOX_BONE.leg order (LF, RF, LH, RH). */
  FOX_FOOTFALL: [0.45, 0.55, 0, 0.1] as const,
};

/** Fox coat colours (3D), linearised at load by `species/fox.ts`. */
export const FOX_COLORS_3D = {
  dorsal: 0xc4602a,
  flank: 0xec8a48,
  cream: 0xf3e6d2,
  sock: 0x45302a,
  tailLine: 0x9c4a22,
  tip: 0xf6efe4,
  lip: 0x3a2418,
  nose: 0x140c08,
  iris: 0xc98a2a,
  pupil: 0x0e0806,
  earIn: 0xf0dcc4,
};

/** Fox animation (3D): run, jump, land, idle and carry poses and timings. */
export const FOX_ANIM_3D = {
  air: {
    landT: 9,
  },
  squashT: {
    n: 9,
  },
  stretchT: {
    n: 9,
  },
  ctor: {
    setX: 0.205,
    setY: -0.012,
  },
  update: {
    moving: 0.2,
    runMinValues: 4,
    hz: 0.08,
    yawKRamp01Step: 0.16,
    n: 0.12,
    sy: 0.12,
    sy2: 0.12,
    sx: 1.15,
    sy3: 0.9,
    pitch: 0.8,
    pitchMaxValues: -20,
    pitchMinValues: 20,
    pitchMinValues2: 0.4,
    sy4: 0.006,
    sySinX: 0.3,
    lookT: 1.5,
    lookT2: 1.5,
    lookT3: 9,
    look: 1.5,
    setY: -35,
    setZ: 0.6,
    setZ2: 0.7,
    setZ3: 0.3,
    setZ4: 3,
    y: 0.13,
    y2: 0.6,
    droop: 5,
    brakeMinValues: 25,
    k: 260,
    k2: 16,
    target: 3,
    target2: 0.4,
    target3: 10,
    target4: 3,
    target5: 2.7,
    target6: 4,
    targetSinX: 0.55,
    target7: 8,
    targetSinX2: 0.3,
    targetSinX3: 0.45,
    target8: 0.35,
    n2: 3,
    target9: 5,
    targetMaxValues: -0.12,
    targetMinValues: 0.12,
    targetMinValues2: 0.03,
    valSpringStepZeta: 0.85,
    setY2: 0.12,
    back: 0.6,
    back2: -25,
    backMinValues: 0.6,
    backMinValues2: 0.2,
    period: 3,
    period2: 4,
    periodFloorX: 7,
    flick: 1.7,
    flick2: 0.14,
    flick3: -0.35,
    target10: 6,
    targetMinValues3: 60,
    valSpringStepK: 300,
    valSpringStepZeta2: 0.6,
    setX: 0.12,
    setY3: 0.77,
  },
};

/** Fox trail (3D): dust, ember and paw-print effects. */
export const FOX_TRAIL_FX_3D = {
  update: {
    soakMinValues: 0.3,
    soakMinValues2: 6,
    pushWakeX: 0.55,
    pushWakeLen: 0.6,
    n: 3,
    floorX: 10,
    addX: 0.6,
    addY: 0.45,
    addZ: 0.1,
    pushCY: 0.04,
    pushCY2: 0.035,
    len: 0.6,
    len2: 0.6,
    pushCX: 0.6,
    pushCY3: 0.2,
    pushCY4: 0.1,
    pushCH: 0.05,
    pushCM1: 1.2,
  },
};
