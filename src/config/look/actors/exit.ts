/**
 * M9.99 (D17): saved animals leave over the burnt ground. Render only: the sim still removes an escaping animal after
 * `FOLLOWER.ESCAPE_S`; the renderer's leavers carry on with their own clock. Distances are metres × the actor scale `S`.
 */
export const EXIT_3D = {
  /** Climb out of the refuge onto the ground (s), after the animal's start delay; it eases up to pace and down over `CLIMB_EASE` of it each end. */
  CLIMB_S: 0.8,
  CLIMB_EASE: 0.15,
  /** A longer climb (a wide stream, a back row) is slowed to this mean pace (m/s), its start delay given up first, so it is out by `CLIMB_MAX_S` (s) from escape start. */
  CLIMB_V: 6,
  CLIMB_MAX_S: 1,
  /** Start delay per animal in a refuge (s), over `DELAY_LANES` lanes, so a group never moves as one block. */
  DELAY_S: 0.1,
  DELAY_LANES: 3,
  /** Walk off across the burnt ground (s) and how far (m × S); it eases up to pace over `ACCEL_S`. */
  WALK_S: 3,
  WALK_M: 2.5,
  ACCEL_S: 0.4,
  /** A walk-off, its group's hold included, lasts at most `WALK_MAX_S` (s; criterion 20). */
  WALK_MAX_S: 4,
  /**
   * The rock (decision 36): after the face and its end, how far (m × S) it walks away behind the outcrop before the fade;
   * the face leg is exempt from criterion 20's walk bound, so its walk-off may run up to `ROCK_WALK_MAX_S` (s) at up to
   * `WALK_V_MAX` (m/s), still gone by 8 s from escape start. Past W1 it rounds the end onto its heading on an arc of
   * radius `TURN_M` (m × S): a turn on the spot would slip its planted feet (criterion 12).
   */
  AWAY_M: 2.8,
  ROCK_WALK_MAX_S: 6.3,
  WALK_V_MAX: 4.6,
  TURN_M: 1.2,
  /** The body faces the meandering path's own heading, its slope read over ± this (m): feet slip sideways if it doesn't. */
  SLOPE_DZ: 0.05,
  /**
   * Decision 37: one refuge's leavers leave as a loose group. Each waits on its spot until the last is out and shaken,
   * `GROUP_S` (s) at most, then the group starts front first, `STAGGER_S` (s) × (lanes − 1) shared out across it
   * (decision 56); at the rock each end's file goes nearest-the-end first, `FILE_S` (s) apart.
   */
  GROUP_S: 1.5,
  STAGGER_S: 0.18,
  FILE_S: 0.25,
  /** Criterion 19 (decision 56): two walking leavers' roots stay `GAP` × the larger body's length apart, checked `GAP_HZ` times a second when a group is laid out. */
  GAP: 0.52,
  GAP_HZ: 30,
  /** The walk's heading: `HEADING` (°) from −z away from the water (toward −x at a near bank), fanned over `SPREAD` (°) across a group, ± `JITTER` (°) per animal, never past `MAX_HEADING` (°). */
  HEADING: 20,
  SPREAD: 25,
  JITTER: 6,
  MAX_HEADING: 30,
  /** Decision 56: across a stream or meadow group the fan steps evenly, each id's jitter held to `FAN_JITTER` × the step (under half, so no two walks close in). */
  FAN_JITTER: 0.45,
  /** Fade while still walking (s); a replaced or blocked leaver fades over `FAST_FADE_S`. */
  FADE_S: 0.6,
  FAST_FADE_S: 0.25,
  /** The walk keeps this far inside its run of burnt ground's dry ends (m × S). */
  EDGE_M: 0.05,
  /** How far from the chosen bank the walk looks for burnt ground (m × S). */
  REACH_M: 3,
  /** Leavers drawn at once, per tier. */
  CAP: { high: 8, medium: 8, low: 6 },
  /** Stream: the bank spot sits this far past the bank's top (m × S) at `BANK_Z` (m × S); a group stands in `BANK_ROWS` rows `ROW_M` (m × S) apart, back from the trail, then columns `COL_M` (m × S) further from the water. */
  BANK_M: 0.45,
  BANK_Z: -0.5,
  BANK_ROWS: 4,
  ROW_M: 0.5,
  COL_M: 0.55,
  /** The climb's first share eases the body down from its swimming height onto the bed. */
  SETTLE: 0.3,
  /** The climb turns onto the walk's first heading over its share from `CLIMB_TURN` to the end, so the leaver never turns on planted feet (criterion 12). */
  CLIMB_TURN: 0.4,
  /** Rock: the walk keeps this far in front of the face (m × S) until `END_M` (m × S) past the outcrop's end. */
  FACE_M: 0.5,
  END_M: 1,
  /** Meadow: the stand-up's step forward (m × S). */
  STAND_M: 0.3,
  /**
   * Glances back (design §1.6): leavers with `h01(id)` under `SHARE` look toward the fox, at most `MAX` per refuge. The
   * head turns `YAW` (°, clamped) toward the fox's drawn place `FROM`–`TO` s into the walk: `IN` s in, `HOLD` s, `OUT` s
   * back. A deer also halts for it (over `EASE` s each way) and lifts its head `UP` (°). Under reduced motion one slower
   * glance: `RM_IN`, `RM_HOLD`, `RM_OUT` (s).
   */
  glance: {
    SHARE: 0.5,
    MAX: 2,
    YAW: 50,
    FROM: 1,
    TO: 1.4,
    IN: 0.25,
    HOLD: 0.4,
    OUT: 0.3,
    RM_IN: 0.5,
    RM_HOLD: 0.6,
    RM_OUT: 0.5,
    deer: { EASE: 0.3, LOOK: 0.8, UP: 10 },
  },
  /** Ash puffs at footfalls (design §1.9): `W` (m) wide, rising `RISE` (m) over `LIFE` (s), at most `MAX` live per animal; a deer every other step. Off on Low and under reduced motion. */
  puff: { W: 0.25, RISE: 0.15, LIFE: 0.4, MAX: 2, ALPHA: 0.55 },
  /** An owlet waddles off (design §1.6): its body rolls `ROLL` (°) side to side with each hop and its wing stubs stand out `STUB` (°). */
  owlet: { ROLL: 7, STUB: 18 },
};
