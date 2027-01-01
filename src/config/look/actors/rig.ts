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

/**
 * M9.985 WP-3: the followers' planted-feet gaits (design spec §2). Legs in [RF, LF, RH, LH] order; `u` is the gait
 * cycle 0..1. Cycle rate = `hz0` + `perV` × ground speed in the animal's own units per second, so a stride is never
 * longer than 1 / `perV` units. Below `switchV` (world m/s, ± `hysteresis`) the animal takes its `slow` gait; above it,
 * the `fast` keys at `switchV` blending to the `top` keys at `topV`. Distances are in the model's units, angles in rad.
 */
export const FOLLOWER_GAIT_3D = {
  rabbit: {
    hz0: 1.4,
    perV: 1.05,
    switchV: 2,
    hysteresis: 0.3,
    topV: 10,
    blendS: 0.25,
    beats: 1,
    lift: { fore: 0.3, hind: 0.25 },
    head: { gain: 0.85, clamp: 0.44, nod: 0, nodU: 0 },
    wade: { sink: 0.12, cadence: 0.6 },
    // The slow hop: the forepaws step one after the other, the hind feet land together just behind them.
    slow: { touch: [0.45, 0.6, 0, 0] as const, duty: [0.45, 0.45, 0.35, 0.35] as const, bob: 0.008, bobU: 0.4, pitch: 0.05, pitchU: 0.25, spine: 0.09, spineU: 0.05, spineMid: 0.08 },
    // The half-bound at its slow end: fore-1 lands at 0.32, fore-2 a tenth later, the hinds together at 0.62.
    fast: { touch: [0.32, 0.42, 0.62, 0.62] as const, duty: [0.23, 0.23, 0.38, 0.38] as const, bob: 0.012, bobU: 0.16, pitch: 0.16, pitchU: 0.02, spine: 0.18, spineU: 0.66, spineMid: 0.07 },
    // The half-bound flat out: a long extended flight, a gathered flight, the hinds landing ahead of the fore prints.
    top: { touch: [0.38, 0.48, 0.78, 0.78] as const, duty: [0.17, 0.17, 0.22, 0.22] as const, bob: 0.015, bobU: 0.18, pitch: 0.22, pitchU: 0.02, spine: 0.2, spineU: 0.7, spineMid: 0.06 },
  },
  deer: {
    hz0: 0.9,
    perV: 0.55,
    switchV: 2,
    hysteresis: 0.3,
    topV: 10,
    blendS: 0.3,
    beats: 2,
    lift: { fore: 0.14, hind: 0.12 },
    head: { gain: 0.85, clamp: 0.26, nod: -0.087, nodU: 0.06 },
    wade: { sink: 0.1, cadence: 0.5 },
    // Lateral-sequence walk: LH, LF, RH, RF a quarter cycle apart; at least two hooves down at every frame.
    slow: { touch: [0.75, 0.25, 0.5, 0] as const, duty: [0.62, 0.62, 0.62, 0.62] as const, bob: 0.008, bobU: 0.1, pitch: 0.026, pitchU: 0.2, spine: 0.035, spineU: 0.25, spineMid: 0 },
    // The working trot: diagonal pairs (LF with RH, RF with LH) half a cycle apart.
    fast: { touch: [0.5, 0, 0, 0.5] as const, duty: [0.45, 0.45, 0.45, 0.45] as const, bob: 0.012, bobU: 0.48, pitch: 0.035, pitchU: 0.1, spine: 0.05, spineU: 0.25, spineMid: 0 },
    // The extended trot: a long suspension between the pairs.
    top: { touch: [0.5, 0, 0, 0.5] as const, duty: [0.25, 0.25, 0.25, 0.25] as const, bob: 0.02, bobU: 0.38, pitch: 0.035, pitchU: 0.1, spine: 0.05, spineU: 0.25, spineMid: 0 },
  },
};

/**
 * M9.985 WP-3 (decision 18): the leg solver's own numerics, not looks: the bind bend (rad) below which a leg counts as
 * straight, the vertex tie tolerance (model units) when finding a sole, the fraction of full extension the IK stops
 * at, how many points per stance the crouch is sized from, and the deepest crouch as a share of the mean leg length
 * (a blend between gaits can ask for more; the feet then slip a little rather than the body touching the ground).
 */
export const LEG_SOLVE_3D = { straight: 0.15, soleTie: 0.002, reach: 0.995, samples: 9, crouchMax: 0.3, plantEase: 0.5 };
