/** Fire, flame, smoke and juice looks for the 3D renderer (from `render/three/`, M9.97). */

/** From `render/three/fire.ts` (M9.97). */
export const FIRE_3D = {
  LAYER_W: [1, 1.6, 3] as const,
  C_GROUND: 0xff8a3d,
  C_SHRUB: 0xff7a2a,
  C_CANOPY: 0xff6a20,
  C_GLOW: 0xff6a2a,
  C_SPARK0: 0xffd27a,
  C_SPARK1: 0xff6a2a,
  C_DRIFT: 0xffd27a,
  C_RING: 0xfff3d6,
  /** §D.3 ember streak: length = |v|·0.035 s, aspect ≤ 4:1. */
  STREAK_S: 0.035,
  C_FIZZLE: 0xb8a898,
  /** D7b: a spark that jumped a gap gets a brighter, longer arc. */
  C_JUMP: 0xffe2a0,
  // M4.5 T-fix F1 ember bed: a desaturated (sat ≤ 0.6) ember base and sparse hot spots.
  C_BED: 0xc8703e,
  C_HOT: 0xffa04a,
};

/** From `render/three/flame.ts` (M9.97). */
export const FLAME_3D = {
  /** Card gain for backburns: keeps the peak (T = 1, HDR 1.25) under the 0.82 bloom threshold. */
  BACK_GAIN: 0.8,
  /** Post bloom luminance threshold the ramps are tuned against (§D.1). */
  BLOOM_THRESHOLD: 0.95,
};

/** From `render/three/juice.ts` (M9.97). */
export const JUICE_3D = {
  C_DUST_GRASS: 0x9c9374,
  C_STREAK: 0xfff3e0,
  C_MOTE: 0xe9fbff,
  C_PALE: 0xc9c4bc,
  C_BACKBURN: 0xffb070,
};

/** From `render/three/smoke.ts` (M9.97). */
export const SMOKE_3D = {
  /** Grey-violet top of the column. */
  C_TOP: 0x4a4252,
  COLUMN_PUFFS: 46,
  COLUMN_Z: -66,
};
