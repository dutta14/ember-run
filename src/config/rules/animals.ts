/** Animal and refuge tuning: the follower line, refuges and the owlet scheduler. */

export const FOLLOWER = {
  MAX_LINE: 6,
  RECRUIT_RADIUS: 3,
  CRUMB_SECONDS: 6,
  DELAY_PER_SLOT: 0.32,
  /** M4.9: 14 → 16 (= MOVE.MAX_SPEED), scaled with the faster fox so a line can always keep pace with it. */
  MAX_SPEED: 16,
  SCARE_INTENSITY: 0.55,
  SCARE_EXPOSURE: 0.9,
  SCARE_RADIUS: 4,
  SCARE_TIME: 0.6,
  /** D6, D17: after a refuge banks, its animals huddle this long, then escape: drawn climbing out and walking off over the burnt ground (M9.99), removed `ESCAPE_S` later. */
  ESCAPE_DELAY: 0.8,
  ESCAPE_S: 3.5,
} as const;

export const REFUGE = {
  SAFE_RADIUS: 10,
  /** Exposure is sampled this far into the water from the near bank, where rabbits huddle. */
  EXPOSURE_INSET: 1,
  FAIL_EXPOSURE: 0.22,
  FAIL_TIME: 0.6,
  APPROACH: 40,
  CLEAR_TIME: 1.0,
  SAFETY_VALVE: 90,
  PROTECT_RANGE: 30,
} as const;

/** M4 per-kind refuge tuning (docs/design/refuges.md §3.5.1, architecture A5–A9). Rules live in `sim/refugeKinds.ts`. */
export const REFUGE_KINDS = {
  /** Streams take any number of animals (M3 behaviour). */
  stream: { CAPACITY: Infinity, SCORE_MULT: 1 },
  rock: {
    /** M9.98 decision 4: a crack holds a family; the limit now comes from timing (the crawl window). */
    CAPACITY: Infinity,
    SCORE_MULT: 1,
    /** Rocks may replace streams from this x on, never twice in a row (how often: the biome's `refuges.ROCK_CHANCE`). */
    FROM_X: 600,
    /** The outcrop's extent along the trail (whole metres, kind RNG). */
    SPAN_MIN: 20,
    SPAN_MAX: 30,
    /** The crack's mouth: this wide, with at least `MOUTH_INSET` of rock on either side. */
    MOUTH_W: 4,
    MOUTH_INSET: 6,
    /** Thin apron fuel this far either side of the outcrop. */
    APRON_M: 8,
    /** No trees (so no canopy) within this many metres of either outcrop edge, apron included. */
    CLEAR_M: 18,
    /** Span ground fuel: MIN + (MAX − MIN)·h, h a per-column hash (decision 9: no sim bare holes). */
    SPAN_GROUND_MIN: 0.22,
    SPAN_GROUND_MAX: 0.34,
    APRON_GROUND_MIN: 0.25,
    APRON_GROUND_MAX: 0.4,
    /** Drawn mass (render only; the sim never reads it). */
    MASS_HEIGHT_MIN: 4,
    MASS_HEIGHT_MAX: 8,
    MASS_DEPTH_MIN: 6,
    MASS_DEPTH_MAX: 12,
    /** Render only: span and apron columns whose hash is below this are drawn bare (granite, gravel, lichen). */
    BARE_DRAW_BELOW: 0.3,
    /** Radiant heat is sampled at the mouth centre over this radius. */
    EXPOSURE_RADIUS: 15,
    /** Inside the crack the line takes this share of the open exposure… */
    SHELTER_MULT: 0.25,
    /** …except for this long after the latest animal crawled in (each arrival restarts it). */
    CRAWL_S: 1.75,
    CLOSE_CALL_PEAK: 0.18,
    CLOSE_CALL_POINTS: 50,
  },
  meadow: {
    CAPACITY: 6,
    SCORE_MULT: 1.2,
    MIN_W: 14,
    BACKBURN_SHARE: 0.6,
    /** Span must lie within this many metres of the fox to qualify. */
    FOX_RANGE: 40,
    DETECT_EVERY: 0.25,
    /** A7: grounded and braking (vx below this; the fox auto-runs) for COMMIT_HOLD seconds. */
    STILL_VX: 0.5,
    COMMIT_HOLD: 0.3,
    /** A8 smoulder floor: SMOULDER · (1 − age / SMOULDER_S). */
    SMOULDER: 0.05,
    SMOULDER_S: 20,
    VALVE: 45,
    /** PM AC33: an idle meadow retires when the fox is this far right of x1. */
    RETIRE_BEHIND_FOX: 60,
  },
} as const;

/** M4 (T1): owlet scheduler and parent swoop (A2). */
export const OWLET = {
  FROM_M: 250,
  EVERY_MIN_S: 45,
  EVERY_MAX_S: 75,
  /** Candidate trees lie this far ahead of the fire front… */
  AHEAD_OF_FRONT_MIN: 8,
  AHEAD_OF_FRONT_MAX: 30,
  /** …and at least this far behind the fox. */
  BEHIND_FOX_MIN: 6,
  /** An idle owlet this far behind the fox is fetched by its parent (the fire may never reach it). */
  FORGET_BEHIND: 150,
  /** Parent swoop length (s); render timing only, the sim resolves instantly. */
  SWOOP_S: 1.2,
  /** A new call is announced only when the owlet is this close behind the fox (PM §7). */
  ANNOUNCE_WITHIN: 40,
  /** The calling chirp repeats this often (s) while an owlet waits within CALL_HEAR_M of the fox. */
  CALL_EVERY_S: 2.4,
  CALL_HEAR_M: 60,
} as const;

/** From `sim/followers.ts` (M9.97). */
export const FOLLOWER_SPAWN = {
  SPAWN_AHEAD: 120,
};

/** Per-species rules: score weight, scare, line cap, load, wading and trample. */
export const SPECIES_RULES = {
  rabbit: {
    scoreWeight: 1,
    water: 0.4,
  },
  deer: {
    scoreWeight: 2,
    scareIntensity: 0.8,
    max: 2,
    water: 0.55,
    trample: 0.35,
    scareTimeBy: 2.5,
  },
  owlet: {
    scoreWeight: 2.5,
    max: 2,
    load: {
      speed: 0.07,
      jump: 0.06,
    },
    water: 0.4,
  },
};
