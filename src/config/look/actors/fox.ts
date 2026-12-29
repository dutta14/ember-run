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
