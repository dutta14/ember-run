/** Deer look and rig for the 3D renderer (from `render/three/species/`, M9.97). */

/** From `render/three/species/deer.ts` (M9.97). */
export const DEER_3D = {
  // M4.5 art review A4: back #8a5a3a → flank #c9a27a, belly #e8dcc8 only below 35% of the body height.
  coat: 0xc9a27a,
  /** Forearm / gaskin and cannon lengths; leg pivots sit inside the chest and the haunch. */
  UPPER: 0.24,
  CANNON: 0.27,
  HIND_Y: 0.535,
};

/** From `render/three/species/deerFrame.ts` (M9.97). */
export const DEER_FRAME_3D = {
  /** The deer's leg and neck frame, shared by its geometry (deer.ts) and its motion spec (motion.ts). */
  FORE_Y: 0.56,
  /** Peak hip swing (rad) at stride 1. */
  SWING: 0.42,
  NECK_BASE: [0.3, 0.76, 0] as const,
  NECK_LEN: 0.32,
};

/** Deer coat colours (3D), linearised at load by `species/deer.ts`. */
export const DEER_COLORS_3D = {
  back: 0x6e452c,
  belly: 0xe8dcc8,
  white: 0xf6f1e8,
  earIn: 0xe6cbb8,
  earRim: 0x5a4232,
  hoof: 0x4a362a,
  shank: 0x9a7354,
  inner: 0xe0d0b8,
  nose: 0x1e1612,
  eye: 0x140e0a,
  glint: 0xfff8ec,
  sideCreamMix: 0.12,
};
