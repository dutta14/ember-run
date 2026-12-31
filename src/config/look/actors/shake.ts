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
  /** Wet fur (§2.4, pm-spec criterion 38): soaked through the climb, `DAMP` left after the shake, dry over `DRY_S` of the walk. */
  wet: {
    DAMP: 0.3,
    DRY_S: 2.5,
  },
};
