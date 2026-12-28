/** Owlet look and motion for the 3D renderer (from `render/three/species/`, M9.97). */

/** From `render/three/species/owlMotion.ts` (M9.97). */
export const OWL_MOTION_3D = {
  CALL_OPEN_S: 0.15,
  P: [
    [-3, 7, -6],
    [-1, 1.2, -2],
    [1.5, 0.6, -1],
    [5, 8, -9],
  ] as const,
  PICK_S: 0.5,
  /** P3: two 0.28 s wingbeats, after the M96-10 spread-wing hold at the pickup (± OWL_WING.holdS). */
  BEAT_S: 0.28,
  /** Glide dihedral eases to flat over this long either side of the hold (no snap). */
  HOLD_EASE_S: 0.1,
};

/** From `render/three/species/owlet.ts` (M9.97). */
export const OWLET_3D = {
  /** Head pivot on the chick's body. */
  NECK: [0.006, 0.165, 0] as const,
  /** O1: the chick is top-heavy, its head as wide as its body, so the face reads at gameplay zoom. */
  HEAD_S: 1.3,
  /** Lower beak hinge in head-local space. */
  BEAK_HINGE: [0.08, 0.03, 0] as const,
  /** Wing: arm card from the shoulder (along +z), the hand segment carries 5 separate primaries. */
  ARM: 0.17,
};
