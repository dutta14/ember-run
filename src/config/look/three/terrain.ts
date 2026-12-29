/** Ground, terrain, water and ridge looks for the 3D renderer (from `render/three/terrain/` and `ridges.ts`, M9.97). */

/** From `render/three/ridges.ts` (M9.97). */
export const RIDGES_3D = {
  /**
   * The camera here is a 30° side-on view, so the spec's "height above trend" (§C.1, written
   * for a wider frame) is scaled to keep the far range inside the sky band; `BASE` lifts each
   * layer like M2's parallax rows did. Far → near (R4, R3, R2, R1).
   */
  H_SCALE: [0.26, 0.28, 0.34, 0.42] as const,
  BASE: [2, 0, 0, 0] as const,
};

/** From `render/three/terrain/ground.ts` (M9.97). */
export const GROUND_3D = {
  C_SCORCH: 0x4a2c1c,
  /** Fire warms the grass this many columns either side of a burning column. */
  WARM_R: 7,
};

/** From `render/three/terrain/shared.ts` (M9.97). */
export const TERRAIN_SHARED_3D = {
  C_EMBER: 0xff5a1e,
  TRAMPLE_TINT: 0.35,
  TRAMPLE_FLAT: 0.35,
};

/** Ground colours (3D): the warm-ash emissive tint. */
export const GROUND_COLORS_3D = {
  ashWarm: 0xff5a1e,
};
