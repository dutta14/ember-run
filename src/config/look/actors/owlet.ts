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
  /**
   * M9.985 P12: the owls' face plate, height and width as fractions of `OWLET_LOOK.discR` (the pinned M96-10 radii,
   * set while the axes were swapped; decision 20), and its depth (× head scale).
   */
  FACE_PLATE: [0.625, 0.833] as const,
  FACE_DEPTH: 0.026,
  /** Where a wing stub hangs from (its shoulder) and a leg from (its hip) on the bird skeleton, near side (+z); the far side mirrors z. */
  SHOULDER: [-0.005, 0.15, 0.072] as const,
  HIP: [0.02, 0.05, 0.032] as const,
};

/** Owlet plumage colours (3D), linearised at load by `procedural/owl/head.ts`. */
export const OWLET_COLORS_3D = {
  belly: 0x9a8a76,
  buff: 0x7a6a58,
  crown: 0x5e5042,
  bar: 0x4a3c30,
  rim: 0x2e221a,
  pupil: 0x120c08,
  glint: 0xfff8ec,
  beak: 0x4a423c,
  beakLo: 0x5c544c,
  feet: 0x7a7068,
  backBar: 0x4a3a2c,
  under: 0xd8ccb8,
};

/** Owlet riding on the fox (3D): seats, and how much of the fox's motion it cancels. */
export const OWLET_RIDE_3D = {
  seats: {
    front: {
      x: 0.06,
      y: 0.555,
      z: 0,
      yawDeg: -42,
    },
    back: {
      x: -0.11,
      y: 0.55,
      z: 0.03,
      scaleBy: 0.92,
      yawDeg: -55,
    },
  },
  steady: {
    head: 0.9,
    body: 0.55,
    bob: 0.7,
    leanDeg: 6,
  },
  /**
   * P21 (M9.99 WP-4): the seat follows `socket_back`'s height through a damped spring (k = ω², ζ), so a rider lags the
   * stride a little and dips on take-off and landing. Offsets and kicks are metres × the fox's scale.
   */
  spring: {
    K: 1400,
    ZETA: 0.7,
    MAX: 0.012,
    TAKEOFF_V: 0.3,
    LAND_V: 0.6,
    LAND_REF: 8,
    /** The rider's body lags the back's pitch by at most this (°), pivoting on its feet. */
    PITCH_MAX: 8,
    /** And its seat slides along the back, after the socket's fore-aft sway, by at most this (m × S). */
    FORE_MAX: 0.005,
    /** Wing stubs open by this (°) in the air and, at full weight, in the fox's shake (design §3, §5). */
    STUB_AIR: 20,
    STUB_SHAKE: 30,
    /** The stubs ease toward their opening with this time constant (s). */
    STUB_S: 0.08,
  },
};

/** Owlet and parent-owl pose (3D): beak and wing fold. */
export const OWLET_POSE_3D = {
  headLimb: {
    lower: {
      pose: {
        setZ: -25,
      },
    },
  },
  wings: {
    lower: {
      pose: {
        setX: 0.55,
      },
    },
  },
  /** M9.985 WP-4: the owlet on the bird skeleton. Perching: legs folded (°), wing stubs drawn in (°), body sunk (owlet units). */
  perch: { legFold: 55, wingIn: 6, sink: 0.012 },
  /** Carried in the parent's talons, the stubs flutter at this fraction of the parent's stroke. */
  carryFlap: 0.4,
  /** Riding the fox, the stubs are held this far open for balance (°). */
  rideWing: 8,
};
