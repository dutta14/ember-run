/** Quadruped posing for the 3D renderer (from `render/three/content/`, M9.97). */

/** From `render/three/content/poseQuadruped.ts` (M9.97). */
export const POSE_QUADRUPED_3D = {
  /** Peak hip swing (rad) at stride 1; a hopper's reach and tuck in the air where its spec has no leg keys. */
  SWING: 0.42,
  REACH: { fore: -0.6, hind: 0.6 } as const,
  /** Lying down: forearms fold back under the chest, thighs swing forward under the belly; the lower legs fold flat. */
  FOLD: { fore: -0.25, hind: 1.25, foreLo: -2.5, hindLo: 2.5 } as const,
  /** The lower leg's bend at the top of a swing: the fore knee flexes back, the hind hock closes. */
  STEP: { fore: -1.1, hind: 0.8 } as const,
  /** How far an ear twitches out to the side in a flick (rad). */
  EAR_FLICK: 0.5,
};
