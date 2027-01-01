/**
 * M9.99 (D17, design-spec §2): a stream leaver shakes itself dry on the bank, standing, feet planted. Bone rolls only
 * (body, hind, head, tail, ears); legs stay planted. Under reduced motion a still pause of the same length replaces it.
 * Angles in degrees, times in seconds from the start of the shake.
 */
export const SHAKE_3D = {
  /** Toggling reduced motion mid-shake eases the rolls in or out over this (s), so no bone snaps (criterion 42). */
  BLEND_S: 0.1,
  /** Rabbit (§2.1): one whole-body shiver at `HZ`, then an ear flick, then a sniff. */
  rabbit: {
    S: 0.7,
    /** The shiver runs `ON` → `OFF` (s), its envelope rising over `RISE_S` and decaying over `DECAY_S`. */
    ON: 0.08,
    OFF: 0.44,
    RISE_S: 0.06,
    DECAY_S: 0.1,
    HZ: 9,
    /** Peak roll (°): body, hind (lagging `HIND_LAG` of a cycle) and head (counter-phase). */
    BODY: 14,
    HIND: 10,
    HIND_LAG: 0.15,
    HEAD: 8,
    /** The ear flick: out `EAR` (°) and back over `EAR_S` from `OFF`, the near ear `EAR_LEAD_S` first; ears back `EARS_BACK` (°) through the set. */
    EAR: 35,
    EAR_S: 0.12,
    EAR_LEAD_S: 0.03,
    EARS_BACK: 10,
    /** The settle's sniff: head pitch down (°) and back after the flick. */
    SNIFF: 6,
    /** The set's crouch: the body drops this share of its leg length over `ON`, back up through the shiver's decay. */
    CROUCH: 0.06,
  },
  /** Deer (§2.2): a slower ripple that travels head → body → hind → tail, each bone `LAG_S` after the one in front. */
  deer: {
    S: 1.3,
    ON: 0.15,
    OFF: 1.05,
    RISE_S: 0.12,
    DECAY_S: 0.2,
    HZ: 3.2,
    HEAD: 14,
    BODY: 9,
    HIND: 7,
    TAIL: 30,
    LAG_S: 0.07,
    /** The head lowers (°) through the set; the ears lag the wave by `EAR_LAG_S` at up to `EAR` (°); a tail flag `FLAG` (°) to finish. */
    HEAD_DOWN: 10,
    EAR: 25,
    EAR_LAG_S: 0.1,
    FLAG: 25,
  },
  /**
   * The fox (§3, pm-spec 44–50): an overlay on its drawn bones after the gait pose, off the sim's `inWater` and `soakT`.
   * Standing: once out of the water and still wet, at or below `STAND_SPEED` (m/s) and grounded for `STAND_HOLD` s, one
   * head-to-tail shake of `S` s; any move or jump fades it out over `CANCEL_S`.
   */
  fox: {
    STAND_SPEED: 0.3,
    STAND_HOLD: 0.25,
    S: 0.95,
    /** The wave runs `ON` → `OFF` (s), rising over `RISE_S` and dying over `DECAY_S`; each region `LAG_S` behind the one in front. */
    ON: 0.1,
    OFF: 0.8,
    RISE_S: 0.1,
    DECAY_S: 0.15,
    HZ: 4.5,
    LAG_S: 0.05,
    /** Peak rolls (°) about the long axis: head, body (the spine root) and hind; the tail's lateral swing, shared down its bones, each `TAIL_STEP_S` later. */
    HEAD: 28,
    BODY: 16,
    HIND: 12,
    TAIL: 35,
    TAIL_STEP_S: 0.015,
    /** Through the set the head lowers and the ears go back (°); the ears flap `EAR` (°) with the wave; the tail flicks up `FLAG` (°) at the end. */
    HEAD_DOWN: 8,
    EARS_BACK: 15,
    EAR: 20,
    FLAG: 20,
    CANCEL_S: 0.1,
    /** The drawn soak is cut by this share over the wave (a render-side multiplier; the sim's `soakT` is untouched). */
    DRY: 0.7,
    /** Running out of the water (§3.2): one shiver `DELAY_S` after the exit (once grounded), body and tail only. */
    run: {
      DELAY_S: 0.25,
      S: 0.4,
      HZ: 7,
      BODY: 6,
      TAIL: 12,
      EAR: 15,
      DRY: 0.35,
    },
  },
  /**
   * Droplets flung off in a shake (design §2, §3, §8), from the shared fx pool (none when it is full, none under reduced
   * motion): `N` of them spread evenly over `FROM`–`TO` s of the shake, sideways off the body at `V0`–`V1` m/s and up at
   * `UP` m/s, each living `LIFE` s. A deer's run head to rump with its wave.
   */
  drops: {
    rabbit: { N: 6, FROM: 0.15, TO: 0.4, V0: 1.5, V1: 2.2, UP: 1.5, LIFE: 0.45 },
    deer: { N: 8, FROM: 0.15, TO: 1.05, V0: 1.2, V1: 1.8, UP: 1.5, LIFE: 0.55 },
    fox: { N: 10, FROM: 0.1, TO: 0.8, V0: 1.8, V1: 2.6, UP: 1.5, LIFE: 0.5 },
    foxRun: { N: 4, FROM: 0.05, TO: 0.3, V0: 1.5, V1: 2.2, UP: 1.5, LIFE: 0.4 },
  },
  /** Wet fur (§2.4, pm-spec criterion 38): soaked through the climb, `DAMP` left after the shake, dry over `DRY_S` of the walk. */
  wet: {
    DAMP: 0.3,
    DRY_S: 2.5,
  },
};
