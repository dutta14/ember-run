// M4.5 A2: type-only, so config stays import-free at runtime.
import type { Species } from './sim/model';
/**
 * Every tunable number in Ember Run lives here. `sim/` reads only this file
 * (plus other `sim/` modules), so tuning never touches logic.
 */

export const SIM = {
  /** Fixed simulation step (s). */
  DT: 1 / 60,
  /** Max sim steps per rendered frame; slow frames slow the game rather than skipping physics. */
  MAX_STEPS_PER_FRAME: 5,
  /**
   * `?debug=1&catchup=1` only (E2E on CI's software WebGL): let the sim keep real time by stepping
   * up to this many times per frame, over up to CATCHUP_MAX_FRAME_S of elapsed time. Measured on
   * GitHub-hosted runners: High at 1280×720 draws under 1 fps (2–3 s frames), so the window is 4 s.
   */
  CATCHUP_MAX_STEPS_PER_FRAME: 240,
  CATCHUP_MAX_FRAME_S: 4,
} as const;

export const LAYER = { GROUND: 0, SHRUB: 1, CANOPY: 2 } as const;
export type Layer = (typeof LAYER)[keyof typeof LAYER];
export const LAYERS = 3;

export const WORLD = {
  /** Leftmost generated column (m). The starting fire sits at x ∈ [-20, -5]. */
  MIN_X: -60,
  FOX_START_X: 20,
  /** Terrain is generated at least this far ahead of the fox. */
  GENERATE_AHEAD: 140,
  /** Fire is simulated from (fox.x - BEHIND) unless the front or a refuge needs more. */
  ACTIVE_BEHIND: 120,
  ACTIVE_AHEAD: 90,
  ACTIVE_FRONT_MARGIN: 30,
  ACTIVE_REFUGE_MARGIN: 40,
  START_FIRE_FROM: -20,
  START_FIRE_TO: -5,
} as const;

export const TERRAIN = {
  CHUNK: 256,
  HILL_AMP: 6,
  HILL_WAVELENGTH: 80,
  HILL_OCTAVES: 3,
  BUMP_AMP: 0.6,
  BUMP_WAVELENGTH: 7,
  /** x ∈ [MIN_X, FLAT_END] is flat; heights blend in over FLAT_BLEND metres after it. */
  FLAT_END: 40,
  FLAT_BLEND: 40,
  FIRST_STREAM_X: 180,
  STREAM_GAP_MIN: 220,
  STREAM_GAP_MAX: 380,
  STREAM_W_MIN: 5,
  STREAM_W_MAX: 8,
  /** Stream bed sits this far below the lower bank. */
  STREAM_DIP: 1.2,
  /** Water surface height above the stream bed. */
  WATER_DEPTH: 0.55,
  TREE_GAP_MIN: 3,
  TREE_GAP_MAX: 9,
  BANK_ZONE: 12,
  BANK_TREE_GAP_MIN: 2,
  BANK_TREE_GAP_MAX: 4,
  TREE_H_MIN: 5,
  TREE_H_MAX: 11,
  CANOPY_MIN: 0.6,
  CANOPY_MAX: 1.0,
  SHRUB_CHANCE: 0.35,
  SHRUB_MIN: 0.2,
  SHRUB_MAX: 0.8,
  GRASS_MIN: 0.4,
  GRASS_MAX: 0.7,
  MOISTURE_MIN: 0.08,
  MOISTURE_MAX: 0.3,
  /** Columns this close to water are a little damper (riparian strip). */
  RIPARIAN_ZONE: 3,
  RIPARIAN_MOISTURE: 0.45,
  FIRST_RABBIT_X: 70,
  RABBIT_GAP_MIN: 120,
  RABBIT_GAP_MAX: 200,
  /** Dense stand behind the start so the opening fire is a proper crown fire. */
  START_STAND_TO: 0,
} as const;

export const FIRE = {
  /** Fuel consumed per second, per layer (fuel is 0..1). */
  BURN_RATE: [0.26, 0.2, 0.16] as readonly number[],
  /** Heat emitted per second per unit of (spread weight × initial fuel). */
  EMIT: 5.2,
  /** Per-layer spread weight (canopy hottest). */
  SPREAD_WEIGHT: [1.0, 1.15, 1.45] as readonly number[],
  /** Per-layer exposure weight used for heat on actors and refuges. */
  INTENSITY_WEIGHT: [0.5, 0.8, 1.2] as readonly number[],
  /** Lateral falloff for neighbours 1, 2 and 3 columns away (gap of 3 stops spread). */
  FALLOFF: [1.0, 0.42, 0.16] as readonly number[],
  UP_ONE: 1.6,
  /** Grass → canopy directly. Low (M4.9 crown ladder): a tree needs shrub ladder fuel to torch from grass. */
  UP_TWO: 0.35,
  DOWN: 0.2,
  IGNITION_HEAT: 1.0,
  /** Heat decays by this rate per second (exponential). */
  HEAT_DECAY: 1.6,
  /** Crown spotting: chance per second per burning canopy cell = SPOT_RATE × intensity × wind/2.5. 0.05 → 0.09 in M4.9 so spot count holds with fewer crown fires. */
  SPOT_RATE: 0.09,
  SPOT_MIN: 15,
  SPOT_MAX: 45,
  /** Spot fires land at least this far behind the fox: pressure from behind, never an unpassable wall ahead. */
  SPOT_BEHIND_FOX: 12,
  /** Backburns (ember-lit fire and anything they ignite) are lower intensity and never spot. Spread: FIRE_BEHAVIOUR. */
  BACKBURN_INTENSITY: 0.2,
  /** Flames lean downwind: sources upwind of a point radiate more onto it. */
  EXPOSURE_LEAN: 0.35,
} as const;

/**
 * Fire-behaviour rules table (M4.9 Track F), read only by the pure `sim/fireBehaviour.ts`. Spread-rate shape:
 * wind, slope, backing and backburn multipliers on top of the FIRE heat model.
 */
export const FIRE_BEHAVIOUR = {
  WIND: {
    /**
     * Head emission multiplier vs |wind|, piecewise linear and flat past the end. Calibrated on the flat-grass probe
     * (`fireBehaviour.test.ts`, 5 m ignition line) to head ROS ≈ 1.05 (calm), 2.5 (lull 0.75), 3.35 (1), 8.55 (2.5: cruise
     * 8.5 after the M4.9 owner speed-up), 10 (4), 13.3 (6), 13.85 m/s (≥ 9 = max wind × gust). Sublinear, capped below the fox.
     */
    HEAD: [[0, 0.62], [0.75, 0.85], [1, 1.0], [2.5, 2.12], [4, 2.6], [6, 3.25], [9, 3.35]] as readonly (readonly [number, number])[],
    /** Upwind emission: equal to the head in calm air, sub-threshold once there is wind (backing is the creep). */
    UPWIND: [[0, 0.62], [0.5, 0.45]] as readonly (readonly [number, number])[],
  },
  /** Ceiling on wind × slope emission (≈ 13.85 m/s head ROS). */
  SPREAD_CAP: 3.35,
  /**
   * Hard ceiling on spread rate (m/s), any fuel, wind or slope: a cell can't ignite sooner than 1 m ÷ ROS_CAP after the
   * fire reached a neighbour (`capArrival`). Must stay < MOVE.MAX_SPEED − 1.5 (asserted across the fuel range).
   */
  ROS_CAP: 14,
  /** slope s = rise/run: exp(K_UP·s) uphill (≈ 2× ROS at 10°), exp(K_DN·s) downhill, clamped to [MIN, MAX]. */
  SLOPE: { K_UP: 3.0, K_DN: 2.5, MIN: 0.3, MAX: 3 },
  /**
   * Backing creep (ground layer): each ignited cell lights its upwind neighbour after 1 m ÷ ROS, ROS =
   * clamp(ROS_MAX − PER_WIND·|w|, ROS_MIN, ROS_MAX) × moisture damping (1 at MOISTURE_REF, 0 at MOISTURE_EXT).
   */
  BACKING: { ROS_MAX: 0.6, PER_WIND: 0.08, ROS_MIN: 0.15, MOISTURE_REF: 0.19, MOISTURE_EXT: 0.45, DAMP_MAX: 1.3 },
  /** Backburn emission multiplier: ≈ 0.5 × wildfire head ROS at base wind (`ROS_RATIO`, the calibration target). */
  BACKBURN: { EMIT: 0.57, ROS_RATIO: 0.5 },
} as const;

export const FOX = {
  /** M4.9 owner change ("it's a fox after all"): cruise 7.5 → 8.5; push stays +2 (held 10.5); dash peak 13.5. */
  RUN_SPEED: 8.5,
  PUSH: 2,
  WALK_BACK: -3,
  /** M4.9: 10 → 11.3 with the faster cruise, so 95% of cruise still takes about 0.71 s. */
  ACCEL: 11.3,
  /** M4.9: 16 → 12 (about 1.2 g; a stop from the 8.5 cruise in about 0.71 s and 3.0 m, a slight skid of weight). */
  BRAKE: 12,
  AIR_CONTROL: 0.35,
  UPHILL_SLOW: 0.35,
  MAX_SLOPE: 0.5,
  JUMP_VY: 9,
  GRAVITY: 30,
  /** M4.9: 0.25 → 0.15, so a full hold peaks at about 2.0 m (2.47 before; 0.2 measured 2.29). */
  JUMP_HOLD_MAX: 0.15,
  JUMP_HOLD_GRAVITY: 0.4,
  COYOTE: 0.1,
  JUMP_BUFFER: 0.1,
  DASH_TIME: 0.35,
  DASH_COST: 0.3,
  STAMINA_REGEN: 0.15,
  SMOKE_REGEN_MULT: 0.3,
  HEAT_RADIUS: 6,
  HEAT_GAIN: 0.32,
  /** Extra heat per second per unit of column intensity when standing in flames. */
  IN_FIRE_HEAT: 0.45,
  /**
   * M4.9 Track F: heat per second for standing (grounded) in a burning column, by the hottest burning kind there, on top
   * of the intensity terms. Inside even a thin wildfire grass front this is lethal in about 1–1.5 s (stop-and-wait:
   * 40/40 seeds), so waiting out the front is never a strategy. Running head-on through a full grass front at cruise
   * costs about 0.96. A fox in the air (any jump, even a tap) takes none; your own low backburn adds none (its
   * intensity terms still apply, about 0.05/s).
   */
  IN_FIRE_BASE: { WILD: 0.4, BACKBURN: 0 },
  HEAT_COOL: 0.12,
  COOL_EXPOSURE: 0.12,
  SOAK_TIME: 3,
  CLOSE_CALL_HIGH: 0.85,
  CLOSE_CALL_LOW: 0.5,
  HEAT_WARN: 0.75,
  /** Water surface tolerance for "in the water". */
  WADE_TOLERANCE: 0.15,
  /** M4.9 wading (physics audit §2.4): target speed, acceleration and jump launch multipliers in a stream. */
  WATER_SPEED_MULT: 0.45,
  WATER_ACCEL_MULT: 0.6,
  WATER_JUMP_MULT: 0.7,
  /** Deceleration (m/s²) while wading faster than the wading target: the splash that checks a running entry. */
  WATER_DRAG: 20,
} as const;

/** Movement tuning that changed in M3 (design spec A.3). `?feel=0` swaps in `MOVE_M2`. */
export interface MoveTuning {
  DOWNHILL_FAST: number;
  DASH_BOOST: number;
  /** Multiplier on vy when the jump button is released while still rising (1 = no cut). */
  JUMP_CUT: number;
  /** Below this |vy| while airborne, gravity × APEX_HANG_GRAVITY. */
  APEX_HANG_VY: number;
  APEX_HANG_GRAVITY: number;
  /** Gravity multiplier while falling (vy < 0). */
  FALL_GRAVITY: number;
  MAX_FALL: number;
  /** Grounded, not braking, faster than the target: slow down at this rate. */
  COAST_DECEL: number;
  /** Impact speed (m/s, along the ground normal) where the landing dip starts. */
  LAND_HARD: number;
  LAND_DIP_MAX: number;
  /** Clean landing onto a downslope (slope ≤ −0.1, impact < 6): +vx. */
  LAND_SLOPE_BOOST: number;
  MAX_SPEED: number;
}

export const MOVE: MoveTuning = {
  DOWNHILL_FAST: 0.4,
  DASH_BOOST: 5,
  JUMP_CUT: 0.6,
  APEX_HANG_VY: 1.5,
  APEX_HANG_GRAVITY: 0.7,
  FALL_GRAVITY: 1.25,
  MAX_FALL: 20,
  COAST_DECEL: 4,
  LAND_HARD: 12,
  LAND_DIP_MAX: 1.5,
  LAND_SLOPE_BOOST: 1,
  /** Kept at 16 in M4.9 (owner; audit asked 14): guard rail 2 needs max-gust fire ROS < MAX_SPEED − 1.5, and the ROS cap is 14. */
  MAX_SPEED: 16,
};

/** M2 movement (the `?feel=0` A/B arm): identical to the pre-M3 `moveFox`. */
export const MOVE_M2: MoveTuning = {
  DOWNHILL_FAST: 0.3,
  DASH_BOOST: 6,
  JUMP_CUT: 1,
  APEX_HANG_VY: 0,
  APEX_HANG_GRAVITY: 1,
  FALL_GRAVITY: 1,
  MAX_FALL: Infinity,
  COAST_DECEL: 10,
  LAND_HARD: Infinity,
  LAND_DIP_MAX: 0,
  LAND_SLOPE_BOOST: 0,
  MAX_SPEED: Infinity,
};

/** Landing classification shared by the sim (clean landing) and feel cues. */
export const LANDING = {
  CLEAN_SLOPE: -0.1,
  CLEAN_MAX_IMPACT: 6,
  DIP_MIN_SLOPE: -0.08,
  DIP_RANGE: 4,
} as const;

export const EMBER = {
  LIFE: 14,
  FADING_AT: 3,
  PICKUP_RADIUS: 2.5,
  DRIFT_TOUCH: 0.9,
  /** Vertical pickup reach around the fox's mouth (m). Below is generous so a jump over a landed drift takes it. */
  DRIFT_REACH_ABOVE: 1.2,
  DRIFT_REACH_BELOW: 3,
  DRIFT_FALL: 0.8,
  DRIFT_START_HEIGHT: 4.5,
  DRIFT_SMOLDER: 9,
  DRIFT_EVERY_MIN: 6,
  DRIFT_EVERY_MAX: 10,
  DRIFT_AHEAD_MIN: 25,
  DRIFT_AHEAD_MAX: 45,
  NO_EMBER_TOAST_EVERY: 2,
  /** Seconds after a drop before auto-pickup re-arms (M4.9). */
  REPICK_LOCK: 1.5,
  MAX_DRIFTS: 6,
} as const;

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
  SPAWN_HINT_RADIUS: 15,
  /** D6: after a refuge banks, its rabbits huddle this long, then swim downstream (toward the camera) and leave. */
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
    CAPACITY: 4,
    SCORE_MULT: 1,
    /** Rocks replace about 1 in 3 streams from this x on, never twice in a row. */
    FROM_X: 600,
    CHANCE: 1 / 3,
    W_MIN: 6,
    W_MAX: 9,
    /** Each boulder's top rises this far above the highest ground under it (hashed per boulder). */
    RAISE_MIN: 0.6,
    RAISE_MAX: 1.1,
    /** Largest step between neighbouring boulders (the fox stays grounded below 0.6). */
    MAX_STEP: 0.35,
    /** Spans this wide or wider get 3 boulders, narrower ones 2. */
    THREE_FROM_W: 8,
    /** No trees within this many metres of either edge. */
    CLEAR_M: 6,
    EXPOSURE_RADIUS: 15,
    EXPOSURE_MULT: 1.5,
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

export const DIRECTOR = {
  WIND_START: 2.5,
  WIND_PER_M: 0.5 / 500,
  WIND_MAX: 6,
  /** Moisture multiplier falls with distance (fuel dries out), floored. */
  DRYNESS_PER_M: 1 / 4000,
  DRYNESS_MIN: 0.4,
  SPOT_ESCALATION_PER_M: 1 / 1500,
  /** Crown spotting fades in over the first metres so the opening is fair. */
  SPOT_RAMP_M: 250,
  RUBBER_BAND_GAP: 85,
  RUBBER_BAND_BEHIND: 60,
  RUBBER_BAND_IDLE: 6,
  RUBBER_BAND_COOLDOWN: 2,
  REIGNITE_AFTER: 3,
  REIGNITE_AHEAD: 20,
  FUEL_SEARCH: 30,
} as const;

export const SCORE = {
  RABBIT_BASE: 100,
  RABBIT_PER_M: 1 / 1000,
  PROTECTED_BONUS: 250,
  CLOSE_CALL: 50,
} as const;

export type ObjectiveId = 'save3InRun' | 'backburnRefuge' | 'reach800';

export interface ObjectiveDef {
  readonly id: ObjectiveId;
  readonly kind: 'savedInRun' | 'protectedRefuges' | 'distance';
  readonly target: number;
}

export const LEVEL_1_OBJECTIVES: readonly ObjectiveDef[] = [
  { id: 'save3InRun', kind: 'savedInRun', target: 3 },
  { id: 'backburnRefuge', kind: 'protectedRefuges', target: 1 },
  { id: 'reach800', kind: 'distance', target: 800 },
];

export const RENDER = {
  /** Largest animation step a renderer takes per frame, so a hitch doesn't jump animations (the loop applies it; lifted with `?catchup=1`). */
  MAX_ANIM_DT: 0.1,
  BASE_PX_PER_M: 24,
  BASE_VIEW_H: 720,
  SCALE_MIN: 0.6,
  SCALE_MAX: 1.5,
  ACTOR_SCALE: 1.6,
  ACTOR_SCALE_SMALL: 1.9,
  SMALL_VIEW_H: 480,
  GROUND_BASELINE: 0.72,
  FOX_ANCHOR: 0.35,
  FOX_ANCHOR_NARROW: 0.3,
  NARROW_ASPECT: 1.4,
  NEARNESS_RANGE: 90,
  NEARNESS_TAU: 0.6,
  MAX_DPR: 2,
  /** Rabbits are drawn this much larger than `ACTOR_SCALE` so ears and tail read. */
  RABBIT_SCALE: 1.3,
} as const;

/** Dynamic camera framing (M1.5). Zoom multiplies `RENDER.BASE_PX_PER_M × uiScale`. */
export const FRAMING = {
  /** Calm running: close enough that the fox is ≥ 40 px tall at 720 p. */
  ZOOM_CALM: 1.65,
  ZOOM_CALM_SMALL: 1.25,
  /**
   * M4.5 review-2: portrait (aspect < 1) zoom multiplier on the 3D rig's calm AND minimum zoom. 1 = off.
   * At 390 px the fire framing holds ZOOM_MIN whenever the front is within ~33 m, so the fox is ~13% wide;
   * 1.4 makes it ~18% but shows ~9 m behind the fox instead of ~12 m. Owner call (decisions U-15).
   */
  ZOOM_PORTRAIT: 1,
  /** Never pull back further than this. */
  ZOOM_MIN: 0.62,
  /** Fox anchor (fraction of width) when the fire is framed behind it. */
  ANCHOR_WIDE: 0.55,
  /** Start framing the fire front when it is this close behind the fox (m)… */
  FIRE_FRAME_DIST: 45,
  /** …fully framed by this distance. */
  FIRE_FRAME_FULL: 33,
  /** Metres of burning forest kept in view behind the front. */
  FIRE_MARGIN: 7,
  /** A spot fire landing this close behind the fox pulls the camera back. */
  SPOT_DIST: 40,
  SPOT_HOLD_S: 3,
  SPOT_MARGIN: 5,
  /** Rabbits hopping into a refuge hold a gentle pull-back so the moment is seen. */
  SHELTER_HOLD_S: 2.2,
  SHELTER_MARGIN: 4,
  /** Critically damped spring smooth time (s) for zoom and anchor. */
  SMOOTH_S: 0.7,
  SMOOTH_S_REDUCED: 1.1,
  /** Ground baseline moves down when zoomed out so the smoke column has sky. */
  BASELINE_CALM: 0.72,
  BASELINE_WIDE: 0.78,
} as const;

/** Picture-in-picture view of an off-screen refuge (M1.5). */
export const INSET = {
  /** Width as a fraction of the viewport, clamped to [MIN_W, MAX_W] px. */
  WIDTH_FRAC: 0.3,
  MIN_W: 168,
  MAX_W: 400,
  ASPECT: 16 / 9,
  MARGIN: 16,
  /** Extra left offset when touch controls are shown (clears the Brake button). */
  TOUCH_CLEAR: 104,
  /** Hide when the viewport is shorter than this (it would cover the action). */
  MIN_VIEW_H: 300,
  /** Keep the inset's right edge this far left of the fox. */
  FOX_CLEAR: 36,
  /** World metres shown left / right of the refuge. */
  VIEW_BEHIND: 17,
  VIEW_AHEAD: 5,
  /** Actors are drawn larger in the inset so the huddle reads at small size. */
  ACTOR_BOOST: 2,
  /** Seconds the inset lingers after the refuge resolves. */
  LINGER_S: 2.5,
  FADE_S: 0.25,
  /** 3D: scene columns built around an inset refuge (left of x0 / right of the water). */
  CONTENT_BEHIND: 70,
  CONTENT_AHEAD: 12,
  /** 3D: least ground left of x0 worth showing; with less room the inset hides instead of showing sky. */
  CONTENT_MIN_BEHIND: 24,
} as const;

/** Fire spectacle budget and look (M1.5). Particle caps are per view (main / inset). */
export const FIRE_FX = {
  FLAME_CAP: 520,
  WALL_CAP: 240,
  SPARK_CAP: 220,
  SMOKE_CAP: 170,
  INSET_SCALE: 0.35,
  /** Towering plume: puffs cycling up a wind-bent column above the main fire. */
  PLUME_PUFFS: 18,
  PLUME_HEIGHT: 70,
  PLUME_RISE: 5,
  /** Burnt trees' glowing cracks cool over this many seconds (M4.9 Track P: 14 → 30, audit §3.5: trunks smoulder 15–40 s). */
  CRACK_COOL_S: 30,
  /** Heat shimmer strength (px at 720 p) and reach ahead of / behind the front (m). M96-2: 8 / 16 → 4 / 4. */
  SHIMMER_PX: 9,
  SHIMMER_AHEAD: 4,
  SHIMMER_BEHIND: 4,
  /** M96-2: flame-top height above the ground used to project the band (m), UV amplitude at full strength, spatial frequency ×. */
  SHIMMER_TOP_M: 4,
  SHIMMER_AMP: 0.0006,
  SHIMMER_FREQ: 3,
  /** M96-2: vertical band around the projected flame tops (screen UV, below / above), feather (UV), luminance gate [lo, hi]. */
  SHIMMER_BAND: [-0.03, 0.05] as readonly [number, number],
  SHIMMER_FEATHER: 0.015,
  SHIMMER_LUMA: [0.5, 1.0] as readonly [number, number],
  /** M96-3: sheet-card base erosion (bottom `band` of the card ± `erode`, noise freq across x) and stable per-card jitter (± m). */
  SHEET_BASE: { band: 0.18, erode: 0.1, noiseFreq: 5, jitterY: 0.15, jitterZ: 0.3 },
  /** M96-3: steady additive ember strip under odd burning ground columns (in the glows batch): size, height, z, α·(aI[0] + aI[1]·I). */
  GLOW_STRIP: { col: 0xff6a2a, w: 2.8, h: 0.45, y: 0.08, z: -0.3, a: 0.3, aI: [0.6, 0.4] as readonly [number, number] },
  /** M96-3: glows batch capacity (was 80; one strip per odd burning column). */
  GLOWS_CAP: 120,
} as const;

/** 2.5D Three.js renderer (M2). 3D-only values; shared framing still comes from FRAMING/INSET. */
export const RENDER3D = {
  /** Vertical field of view and camera pitch (degrees, negative = looking down). */
  FOV: 30,
  PITCH: -8,
  NEAR: 0.5,
  FAR: 1200,
  /** 3D nearness curve: 0 beyond NEAR_FAR_M, 1 at NEAR_FULL_M, shaped by NEAR_POW. */
  NEAR_FAR_M: 45,
  NEAR_FULL_M: 3,
  NEAR_POW: 1.8,
  /** Small viewports (h < RENDER.SMALL_VIEW_H): calm framing shows this many metres; never wider than MAX_W_SMALL. */
  CALM_W_SMALL: 32,
  MAX_W_SMALL: 72,
  /** Ground line under the fox, fraction of the height from the top: [calm, wide]. */
  GROUND_LINE: [0.7, 0.76] as readonly number[],
  GROUND_LINE_SMALL: [0.62, 0.7] as readonly number[],
  /** Phones: calm fox anchor while the refuge inset is live, so the inset fits left of the fox. */
  INSET_ANCHOR_SMALL: 0.42,
  ACTOR_SCALE: 1.9,
  ACTOR_SCALE_SMALL: 2.2,
  /** Rabbits are this much larger than the fox scale. */
  RABBIT_SCALE: 1.5,
  /** Extra actor scale in the inset pass. */
  INSET_ACTOR_BOOST: 1.3,
  /** Title camera. */
  TITLE_DIST: 40,
  TITLE_PITCH: -6,
  TITLE_FOX_FRAC: 0.62,
  /** M96-13: title ground (actor lane) as a fraction of the view height, below the menu row; 0.93 at ≤ 479 px tall. */
  TITLE_GROUND_LINE: 0.86,
  TITLE_GROUND_LINE_SHORT: 0.93,
  TITLE_SHORT_MAX_H: 479,
  /** Fire point lights. */
  LIGHT_BIN_M: 4,
  LIGHT_DISTANCE: 26,
  LIGHT_Z: 1.5,
  /** Milliseconds allowed for the 3D chunk + scene build before falling back to 2D. */
  LOAD_TIMEOUT_MS: 10000,
} as const;

/**
 * M3.5 visual fidelity (art direction, docs/milestones/m3.5/design-spec.md). 3D renderer only;
 * render-side, never read by the sim. Colour triples are [calm, n = 0.5, n = 1] (§A.2).
 */
export const ART = {
  // M4.94: calm stops are a clear afternoon (blue top → cream glow over the far crest); fire entries unchanged.
  SKY: {
    top: [0x6f9cc8, 0x3b3256, 0x2a1420],
    mid: [0xa9c8d8, 0xa88a7c, 0x6e3428],
    horizon: [0xf2e5c6, 0xf6b070, 0xff7a2e],
    sunDisc: [0xfff6e0, 0xffc89a, 0xff8a5a],
    sunDiscA: [0.95, 0.45, 0.35],
    /** M4.94: sun disc radius. Calm entry: fraction of min(width, height); n 0.5 and 1: fraction of height (as before). */
    sunR: [0.028, 0.045, 0.045],
    haloCol: [0xffe9c2, 0xffb070, 0xff6a3a],
    haloA: [0.12, 0.18, 0.24],
    cloudLit: [0xfbf3e4, 0xf6c49a, 0xc8704a],
    cloudShade: [0xa7b3c2, 0x8a6a70, 0x4a2a2a],
    cloudA: [0.8, 0.45, 0.2],
  },
  LIGHT: {
    sun: [0xffe2b8, 0xffb070, 0xff7848],
    sunI: [2.0, 1.25, 0.6], // M4.94 calm 1.8 → 2.0 (side light)
    hemiSky: [0xcfe0e4, 0xd6b0a0, 0x9a6a70],
    hemiGround: [0x34442f, 0x4a3226, 0x3a1c16],
    hemiI: [1.0, 0.75, 0.5],
    exposure: [1.04, 0.96, 0.9],
    /** M4.94: side light from the upper right (≈30° up, ≈61° right of the camera axis); was (0.55, 0.42, 0.72). */
    dir: [0.76, 0.5, 0.42] as readonly [number, number, number],
    /** Tree sun response divisor: held at the pre-M4.94 calm sunI so crown values don't shift. */
    treeSunRef: 1.8,
  },
  FOG: {
    color: [0x9fabb4, 0xc4c0b0, 0x7a5448], // M4.5 T-fix3 P0-1: calm fog blue-grey (was cream 0xdcdfcc)
    k: [0.009, 0.012, 0.017],
    max: [0.58, 0.76, 0.82], // M4.5 T-fix3 P0-1: calm 0.72 → 0.58
    /** Height-fog scale H0 (m) and sun in-scatter strength (§C.4). */
    h0: [14, 22, 40],
    inscatter: [0.3, 0.22, 0.1],
    /** Fog browns over the burning section (§C.4). */
    smoke: 0x5a3a34,
  },
  VIGNETTE: { calm: 0x0d1a1e, fire: 0x1a0806, a: [0.1, 0.22, 0.4] },
  /** §B.3 crown ramps and §B.7 scorch per species: pine, fir, aspen. */
  TREE: {
    pine: { base: 0x1e4a2c, inner: 0x10281a, tip: 0x2f5f35, sunlit: 0xb4bc5a, nearBase: 0x1e1a16, nearTip: 0x3a2a20, scorch0: 0x4a3c24, scorch1: 0x5e3a20, groove: 0x2a1c14, plate: 0x4a3326, litPlate: 0x6a4a36, sway: 0.03, freq: 0.32 },
    fir: { base: 0x1f3a2a, inner: 0x0f2219, tip: 0x2c4a30, sunlit: 0x9bb04a, nearBase: 0x191716, nearTip: 0x302622, scorch0: 0x423624, scorch1: 0x56341e, groove: 0x22191a, plate: 0x3a302c, litPlate: 0x56463e, sway: 0.022, freq: 0.38 },
    aspen: { base: 0x4f7f3a, inner: 0x34582a, tip: 0x6f9a4a, sunlit: 0xc8c870, nearBase: 0x2a2418, nearTip: 0x4a3a26, scorch0: 0x5e4a24, scorch1: 0x6a3e1e, groove: 0x2a2420, plate: 0xcfc8b8, litPlate: 0xe6e0d2, sway: 0.04, freq: 0.45 },
    /** Species shares [pine, fir, aspen] for the gameplay row, B1, B2, B3 (§B.1). */
    shares: [
      [0.55, 0.3, 0.15],
      [0.5, 0.35, 0.15],
      [0.45, 0.45, 0.1],
      [0.4, 0.6, 0],
    ],
    /** Aspen never within this many m of a refuge span (gameplay row). */
    aspenRefugeM: 8,
    /** Scorch eases up with this time constant (s) and never decreases (§B.7). */
    scorchTau: 1.5,
    char: 0x1b1716,
  },
  /** §C.1–C.3 ridge layers, far → near. */
  RIDGES: [
    { z: -420, hMin: 60, hMax: 230, lambda: 340, oct: 4, gain: 0.5, lac: 2.1, dx: 10, kind: 'ridged', flat: 0x6a7e8c, rock: 0x7a8690, crest: 0x8494a0, shade: 0.78, desat: [0.2, 0.8], tint: [0.72, 0.9] },
    { z: -320, hMin: 40, hMax: 150, lambda: 260, oct: 4, gain: 0.48, lac: 2, dx: 8, kind: 'mixed', flat: 0x4e6670, rock: 0x5e6a72, crest: 0x667a80, shade: 0.74, desat: [0.2, 0.7], tint: [0.55, 0.78] },
    { z: -200, hMin: 40, hMax: 80, lambda: 160, oct: 4, gain: 0.45, lac: 2, dx: 6, kind: 'warped', flat: 0x34503e, rock: 0x4e5a5c, crest: 0x4a6448, shade: 0.7, desat: [0.2, 0.6], tint: [0.38, 0.65] },
    { z: -110, hMin: 18, hMax: 40, lambda: 90, oct: 3, gain: 0.45, lac: 2, dx: 4, kind: 'rolling', flat: 0x2a4432, rock: 0x4a4e4a, crest: 0x52683e, shade: 0.66, desat: [0.15, 0.5], tint: [0.22, 0.5] },
  ],
  /** Ridges and slopes brown toward this near the fire (§C.2). */
  RIDGE_NEAR: 0x3a2a22,
  /** §C.6 ground litter [calm, n = 1]. */
  GROUND: { meadow: 0x6e6030, patch: 0x3c5a2c, grass: [0x3e5636, 0x3a2a22], litter: [0x4a3a26, 0x3e2a1e], soil: [0x2e241c, 0x241a14], body: 0x2a3c2c, ash: 0xc4beb4, ashDark: 0xa8a198, ashEdge: 0xe6e0d6 },
  /** §D.1 flame ramps (T = 1 → 0) and alphas. */
  FLAME: {
    wild: [0xffe68a, 0xffd668, 0xffb846, 0xff9a32, 0xff7a24, 0xe2462a, 0x9a2a1c, 0x3a2a28],
    wildT: [1, 0.85, 0.7, 0.55, 0.4, 0.25, 0.12, 0],
    wildA: [1, 1, 0.95, 0.9, 0.85, 0.7, 0.4, 0],
    back: [0xffd890, 0xffb560, 0xf08a3a, 0xc25a26, 0x7a3a20, 0xb8b0a4],
    backT: [1, 0.8, 0.6, 0.4, 0.2, 0],
    backA: [0.85, 0.85, 0.8, 0.65, 0.35, 0],
    blueRoot: 0x7fb8d8,
    /** Backburn card height factor (§D.1 "× 0.45") and wildfire height boost. */
    backH: 0.45,
    wildH: 1.1,
    /**
     * Owner feedback (choppy fire): the front creeps through each 1 m cell instead of popping.
     * `creepMin/Max` (s) bound the sub-cell creep, tied to the time between neighbour ignitions;
     * `growMin` is the floor of the 0.4–0.8 s height ramp; `fadeOut` (s) the burn-out release;
     * `tailFuel` the fuel fraction below which flames shrink; `preheat` the heat ratio that starts the pre-glow;
     * `maxDelay` (s) caps how far the creeping edge may trail the sim (readability beats smoothness).
     */
    front: { creepMin: 0.15, creepMax: 0.8, growMin: 0.4, fadeOut: 0.4, tailFuel: 0.3, preheat: 0.3, maxDelay: 0.5 },
  },
  /** §D.4 two-tone smoke [calm, n = 1]. */
  SMOKE: { top: [0xb8b4ae, 0x6a5452], shade: [0x5a5250, 0x2b2224], back: 0xc8c0b4 },
  /** §D.5 firelight. */
  FIRELIGHT: { distance: 32, intensityK: 1.15, back: 0xffb060 },
  /** §E.3 grade LUTs. */
  GRADE: {
    size: 32,
    calm: { shadow: 0x2a4a5a, sStr: 0.35, mid: 0xf6efe4, mStr: 0.15, hi: 0xffe6c0, hStr: 0.25, lift: 0.03, contrast: 1.06, sat: 0.92 },
    fire: { shadow: 0x3a1a2a, sStr: 0.45, mid: 0xffcfa8, mStr: 0.3, hi: 0xffc890, hStr: 0.35, lift: 0.04, contrast: 1.12, sat: 1.04 },
    hueProtect: 0.7,
  },
  /** §E.2 shadows. */
  SHADOW: { mapSize: 1024, halfX: 32, top: 24, strength: [0.55, 0.3] },
  /**
   * §G fox/rabbit outlines and the refuge ring backing. M3.6 owner bug: the dark line is thin and soft in calm
   * (≈1 px at 1×, colour `*Soft`) and thickens to the full width and ink colour only as the fire nears (`fox`/`rabbit`
   * are [calm, fire] widths in local units). Parts smaller than `minPart` (eyes, nose) get no hull of their own.
   */
  OUTLINE: { fox: [0.01, 0.03], rabbit: [0.01, 0.028], minPart: 0.03 },
  /**
   * Dual outline (fire-scene contrast): warm-white outer halo beyond the dark line, ≈2 px at 1× when full.
   * M3.6 owner bug: fully off in calm; ramps in from `rampM[0]` metres of fire gap to full at `rampM[1]`.
   */
  HALO: { color: 0xfff1dc, fox: 0.065, rabbit: 0.06, rampM: [30, 15] },
  // ── M4.5 A1: actor look (actor-fidelity-spec §2, R1–R5) ──
  /**
   * The actor look that replaces the halo. Rows are [calm n<0.15, approaching n≈0.45, crown n≥0.8], blended
   * with grade.ts smoothstep; `smoke` and `soak` rows override by s and soak. Colours sRGB hex.
   */
  LOOK: {
    /** k [calm, fire]: the contour darkens toward 0.30 × coat in fire (art review §3.6). */
    contour: { px: [1.0, 1.25], pxSmall: [0.85, 1.1], k: [0.22, 0.3], maxL: 0.03, alpha: [0.85, 1] },
    /** Spec §2.2 table, tuned by the A1 probe and the art review §3.2 (warm rim wider and stronger in fire). */
    warm: { col: [0xffcf9a, 0xffb36b, 0xffa04d], pow: [2.4, 2.0, 1.8], i: [0.4, 1.2, 1.6] },
    cool: { col: [0xbcd6f2, 0xb0c4dc, 0x9fb2c8], pow: [2.0, 2.4, 3.0], i: [0.65, 0.35, 0.14] },
    smoke: { warm: 0xff9a5a, warmPow: 2.6, warmI: 0.55, cool: 0xc8b8a8, coolPow: 3.0, coolI: 0.12, s: [0.35, 0.6] },
    /** Cool rim on the lower legs, ramped in by fire nearness so legs separate from orange ground (A1-16).
     *  `h`: the band fades out between h[0] and h[1] × body length above the feet. */
    leg: { col: 0xa8c6e4, pow: 1.8, i: [0, 0.6], h: [0.2, 0.36] },
    /** Soak: cool-rim blend (coolPow/coolI) plus an always-on wet sheen (`sheenPow`/`sheenI`, not gated by facing). */
    soak: { warmK: 0.6, cool: 0x8fd3dc, coolPow: 3.0, coolI: 0.45, sheenPow: 3.0, sheenI: 0.45 },
    /** Carried-ember glow on the fox body: radius (m) and peak intensity. */
    ember: { r: 0.6, i: 0.9 },
    /** Albedo lift [calm, fire] for a family with no row in `liftBy`, capped at liftMax. */
    lift: [0.2, 0.25],
    /** Per-species body lift (art review §3.3): mid-brown coats sit at the ground value, so they lift more. */
    /** A [calm, fire] pair blends with fire nearness (art review 2 §2: fox 0.20 → 0.24 in fire). */
    // M4.5 A2 code review: keyed by actor family (no `as Record<string, …>`), so a missing species fails tsc.
    liftBy: { fox: [0.2, 0.24], rabbit: 0.28, deer: 0.28, owlet: 0.3 } as const satisfies Record<Species | 'fox', number | readonly [number, number]>,
    /** Parent owl (decorative, no follower row): mid-coat for its look. */
    parentCoat: 0x6e5440,
    liftMax: 0.3,
    /** R5a: backlit edge colour, ramp bgL 0.12 → 0.30 to intensity 0 → max, 250 ms fade. */
    backlit: { col: 0xffe2bf, bgL: [0.12, 0.3], max: 1.6, fadeS: 0.25 },
    /** R5b: local backdrop in every mood (art review §3.4): on below `on`, off above `off`, α [calm, fire/smoke] (art review 2: fire 0.6). */
    backdrop: { col: 0x0d0a08, on: 3.5, off: 3.9, a: [0.3, 0.6], inS: 0.3, outS: 0.6, size: 1.8, push: 0.6 },
    /** R4: contact shadow peak α [calm, fire], size × body length, colour. */
    shadow: { a: [0.55, 0.4], w: 1.15, h: 0.45, col: 0x0b0806 },
    /** Contact-zone stage: a wide feathered ellipse that darkens the ground under each actor by α (≈ 15% L). */
    stage: { a: 0.15, w: 3.0, h: 1.5 },
    /** CPU body-luminance light factor [calm, fire] and the no-sensor background curve [calm, fire, smoke]. */
    bodyLight: [0.9, 0.7],
    fireBgL: [0.06, 0.16, 0.12],
    /** Contrast sensor: async framebuffer readback every `every` frames, ≤ `cap` device px per side per actor. */
    sensor: { every: 10, cap: 96, timeout: 8 },
  },
  /** Foreground trunks (owner bug): pine bark, haze toward fog (soft focus), fire rim strength × n. */
  FG: { plate: 0x4a3326, litPlate: 0x6a4a36, groove: 0x2a1c14, haze: 0.1, rim: 0xff7a2a, rimK: 0.9 },
  /** §F.1 per-tier art features. */
  TIER: {
    high: { lod: [0, 1, 2], density: 1, swayZ: true, gusts: true, flutter: true, bark: 2, translucency: 2, ridges: 4, mist: true, clouds: 2, litter: 2, props: 1, flameOct: 3, tear: true, streaks: true, twinkle: true, shadows: 'map', godRays: true, lut: true },
    medium: { lod: [0, 1, 2], density: 0.85, swayZ: false, gusts: true, flutter: true, bark: 1, translucency: 1, ridges: 4, mist: true, clouds: 2, litter: 1, props: 0.7, flameOct: 2, tear: false, streaks: true, twinkle: false, shadows: 'blob', godRays: false, lut: true },
    low: { lod: [1, 2, 2], density: 0.6, swayZ: false, gusts: false, flutter: false, bark: 0, translucency: 0, ridges: 3, mist: false, clouds: 1, litter: 0, props: 0.4, flameOct: 1, tear: false, streaks: false, twinkle: false, shadows: 'actors', godRays: false, lut: false },
  },
  // ── M3.7 Engineer B: world detail (props, smoke volumes, spot-fire ramp, ground glow) ──
  /** §C.7 props (props.ts): deterministic per `chunkM` chunk, never inside `runBand` (z, m). */
  PROPS: {
    chunkM: 64,
    cap: 160,
    runBand: [-1.5, 3.0] as readonly [number, number],
    refugeM: 6,
    logWaterM: 10,
    floorZFar: -20,
    boulder: { stripZ: [-2.6, -1.6], floorZ: [-20, -3], stripStep: [9, 16], floorStep: [6, 10], clusterStep: [30, 50], stripSize: [0.3, 0.9], floorSize: [0.6, 1.8] },
    log: { stripZ: [-3.0, -2.4], stripStep: [35, 60], floorStep: [20, 35], len: [2.2, 4.5], r: [0.18, 0.3], yawMax: (25 * Math.PI) / 180 },
    stump: { step: [25, 40], h: [0.3, 0.6], r: [0.15, 0.25] },
    colors: { top: 0x9a968c, side: 0x6a6862, base: 0x3a3834, moss: 0x4a5a3a, bark: 0x4a3326, ring: 0x6a4a36, stumpTop: 0x8a6a48, char: 0x2a1c14, fireTint: 0x9a8a80 },
  },
  /** §D.4 smoke volumes: column life/growth/rise/shear and per-puff roll (rad/s); fire underlight colour [calm, n = 1]. */
  SMOKE2: { fire: [0xff8a3d, 0xff7a2a], roll: 0.1, growth: 2.2, riseK: 45, shear: 25, wisp: 0x8a837c },
  /** Spot fires grow in (visual only): a small flare to `flare` over `flareS`, then a `rampS` smoothstep ramp to full. */
  SPOT: { flare: 0.42, flareS: 0.18, dipS: 0.22, dip: 0.28, rampS: 1.4 },
  // ── M4.5 track W: ground and water (fidelity audit W1, W6–W8, W10, W13, #8) ──
  /**
   * W1 streams: water colour by distance from the bank (`shallow` at the edge → `deep` at `deepM`),
   * Fresnel sky [calm] and fire reflection, two flow-normal octaves (m/s), the wet mud band on the bank.
   */
  WATER: {
    shallow: 0x5a7f72,
    deep: 0x1f4a4a,
    deepM: 0.8,
    reflCalm: 0xa8c0d0,
    reflFire: 0xff8a4a,
    foam: 0xdfe8e4,
    flow: [0.6, 0.25] as readonly [number, number],
    mud: 0x2a2018,
    /** Wet band height above the waterline (m) and its darkening at the waterline. */
    mudM: 0.4,
    mudDark: 0.2,
    /** Bank slope extension (m): the water plane reaches this far past the span so it meets the sloped bank. */
    bankM: 0.7,
    /** W1: render-only easing of the bank toward the water (0 = sim cliff, 1 = flat), so banks slope. */
    bankEase: 0.7,
    /** W1 fix: the ease fades out over this many m outward from the bank top. */
    bankEaseM: 2.5, // gate 3 P1: 1.5 → 2.5 with a smoothstep fall-off, so the ash slopes into the bank (no ledge)
    /** W1 fix: no easing on the run lane (|z| ≤ [0]), full beyond [1], so actors never float over the drawn bank. */
    bankLaneZ: [3, 5.5] as readonly [number, number],
    /** W1 fix (gate): Fresnel cap, fire-light additive cap, failed refuge = desaturate + darken (never grey). */
    fresMax: 0.35,
    fireMax: 0.35,
    failDesat: 0.3,
    failDim: 0.1,
    /** W fix2/3: in fire the sky reflection keeps this much saturation; the unlit body follows the smoke dimming by `lightFollow`. */
    fireSkySat: 0.25,
    lightFollow: 0.5,
    /** W fix3 fire glints: gain, fbm threshold lo/hi, noise scale [x, z] (1/m), final additive factor. */
    glint: { k: 1.1, lo: 0.5, hi: 0.8, scale: [1.6, 0.3] as readonly [number, number], fireK: 0.45 },
    /** Gate 3 P1: off the run lane the bank top tints toward dry bank dirt over `bankEaseM` m (max blend), so ash never ends in a pale ledge. */
    bankTint: 0.7,
  },
  /** W8 ash: neutral grey (sat ≤ 0.12), mottling at two scales (m), charcoal stubble and white flecks. */
  // M96-1: charcoal ash (base L* 25, was #9c9893 L* 63) with sparse mid-grey patches; flecks never lighter than a patch, ~70%
  // fewer (fleckK 0.55 → 0.15, threshold 0.82/0.93 → 0.90/0.97); low dark stubble; ember warmth within warmFar m of burning cells;
  // self-light fades with the fire grade (0 at n = 1).
  ASH: {
    base: 0x3f3c39,
    floor: 0x37342f,
    dark: 0x2c2a28,
    patch: 0x6e6a65,
    fleck: 0x6e6a65,
    char: 0x1d1b1a,
    ember: 0x6a2a14,
    mottle: [0.15, 0.6] as readonly [number, number],
    stubblePer: 3,
    fleckK: 0.15,
    fleckLo: 0.9,
    fleckHi: 0.97,
    patchFreq: 0.35,
    patchLo: 0.62,
    patchHi: 0.78,
    patchK: 0.6,
    stubble: 0x2a2725,
    stubbleH: [0.14, 0.3] as readonly [number, number],
    warmNear: 0.5,
    warmFar: 3.0,
    warmMix: 0.55,
    warmEmit: 0.1,
    /** Self-light at the front / back floor in calm; × (1 − n). */
    selfLight: [0.32, 0.12] as readonly [number, number],
  },
  /** M96-6: the back floor's aerial tint = sky horizon (calm → SKY_FIRE) × aerialK; albedo lerp toward body by bodyLerp[0] + [1]·depth. */
  FLOOR_FAR: { aerialK: 0.6, bodyLerp: [0.35, 0.45] as readonly [number, number] },
  /** M96-8: front apron rows (z, m) after +24, so the ground runs below every frame bottom. */
  GROUND_APRON_Z: [30, 40] as readonly number[],
  /** W6 grass blade clusters: base → tip (calm), blade count and height range (m). */
  GRASS: { base: 0x2a3a22, tip: 0x8aa04a, blades: [5, 9] as readonly [number, number], h: [0.15, 0.45] as readonly [number, number], rmSway: 0.3 },
  /** W13 calm haze: blue-grey aerial target; beige fog returns only once smoke > `smokeKeep`. */
  HAZE: { calm: 0x8a9aac, /* M4.5 T-fix3 P0-1 (= IMPOSTOR.aerialCalm) */ k: 0.7, smokeKeep: 0.2 },
  /** #8 god-ray mask: no shafts below the horizon − `below` (fraction of view height); ground cap (HDR). */
  RAYS: { below: 0.05, groundCap: 0 }, // M4.5 T-fix3 P1-2: no ground rays
  /** M4.5 W fix (gate): in fire, the ground under the actor lane is darkened (−k L) within |z| ≤ half m, feathered over `feather` m. */
  // W fix2: k 0.15 → 0.08, so with A1's 15% contact ellipse the darkest point is ≈ −22% L, not −28%.
  LANE: { k: 0.08, half: 0.75, feather: 0.5 },
  /** W fix2 ember bed under burning ground: dim base glow, sparse hot spots (noise threshold lo/hi), char diffuse. */
  // Shader shape: hot-patch noise scale [x, z] (1/m) and drift (m/s), patch diffuse lift, near-camera glow fade (k over z m).
  EMBER_BED: {
    base: 0.14,
    hotLo: 0.68,
    hotHi: 0.88,
    hotK: 1.25,
    char: 0.38,
    warm: 0.22,
    scale: [1.1, 1.9] as readonly [number, number],
    drift: [0.2, -0.12] as readonly [number, number],
    lift: 0.25,
    nearK: 0.45,
    nearZ: [2, 12] as readonly [number, number],
  },
  /** M4.5 W fix3 (P0-2): burnt/live boundary — depth jitter ±m, feather width m, ember glow factor on the edge. */
  // Shader breakup of the transition band: char blotch darkening and fbm threshold; edge glow floor + noise range.
  EDGE: { jitter: 1.2, feather: 1.5, emberK: 0.5, charK: 0.32, charLo: 0.4, charHi: 0.72, glowFloor: 0.25, glowRange: 0.9 },
  /** M4.5 W fix3 (P1-4): rocks near fire — heat cap and albedo blend toward a dark warm stone (fire lights then read as lit stone). */
  // M96-5: soot (#2a2522, was the salmon-prone #3a1a12), mix 0.75 → 0.85; rocks on burnt cells go to `soot`.
  ROCK_FIRE: { k: 0.3, mix: 0.85, tint: 0x2a2522, soot: 0x24211f },
  /**
   * M96-5 props in fire light: point-light diffuse gain, rim weighting smoothstep(rimLo, rimHi, N·L), lit-colour luminance cap
   * (linear, hue kept, under the 0.95 bloom threshold); log cracks: no floor, mask smoothstep(crackLo, crackHi), emissive gain.
   * shrubEm: burning shrub emissive = ember × (shrubEm[0] + shrubEm[1]·I) (was 1.2 + 2·I). The audit's salmon "hot rock" blobs
   * are burning shrubs (understorey 'crown' emissive over the whole mass), not boulders: see decisions.md.
   */
  PROP_FIRE: { lightK: 0.5, rimLo: 0.2, rimHi: 0.7, lumaCap: 0.8, shrubEm: [0.3, 0.5] as readonly [number, number], crackFloor: 0, crackLo: 0.62, crackHi: 0.8, crackGain: 1.1 },
  /** M96-7 stream foam: edge α [fire, calm], fleck α, fire tint (× uReflFire), size fade (px), grazing fade (view y), fleck distance fade (m), glints at n = 1. */
  WATER_FOAM: {
    edgeA: [0.25, 0.55] as readonly [number, number],
    fleckA: 0.22,
    fireTint: 0.55,
    sizePx: [24, 48] as readonly [number, number],
    graze: [0.08, 0.3] as readonly [number, number],
    dist: [20, 45] as readonly [number, number],
    glintFire: 0.5,
    /** M96-7 back slope: behind the strip (−z from backZ[0] to backZ[1] m) the sky Fresnel drops to backFres× and flecks fade,
     *  so a stream climbing the back slope stays a dark water line instead of a pale sky-mirror ribbon. */
    backZ: [4, 16] as readonly [number, number],
    backFres: 0.3,
    /** M96-7: body value × backDim at full backK (unlit water read ~45% brighter than the shaded slope). */
    backDim: 0.6,
    /** M96-7: fog colour × backFog on back-slope water (matches the far-floor aerial darkening of M96-6). */
    backFog: 0.6,
  },
  /** M96-9 foreground trunk: opacity 0 at cullScale → 1 at fadeTo (width scale), culled below cullScale or minPx css px wide (fades to minPx·2). */
  FG_TRUNK: { cullScale: 0.35, fadeTo: 0.65, minPx: 8 },
  /**
   * M96-4 carried ember: halo side = r·haloK (r = 0.35·S fresh, 0.2·S fading), α fresh/fading (reduced flash fading: haloARfFade),
   * drawn behind the head (z + haloZ); the core at the mouth (side × S). The face light keeps its old formula.
   */
  EMBER_CARRY: { haloK: 0.8, haloA: 0.42, haloAFade: 0.3, haloARfFade: 0.25, haloZ: -0.1, core: 0.08, coreFade: 0.06 },
  /** M96-10 owlet read at 12 px (render only): scale ×, facial disc, disc radii (y, z), rim ramp [lo, width], pupils, eye spacing, ear tufts (r, h), colour, splay (°), ride seat scale. */
  OWLET_LOOK: {
    scale: 1.3,
    disc: 0xe2d6c2,
    discR: [0.08, 0.09] as readonly [number, number],
    rim: [0.2, 0.2] as readonly [number, number],
    pupilR: 0.042,
    eyeZ: 0.041,
    tuft: [0.026, 0.07] as readonly [number, number],
    tuftCol: 0x2e2419,
    tuftSplay: 26,
    /** Tuft centre height (× head scale; was 0.105): raised so the taller, splayed tips clear the crown by ≥ 0.05·s. */
    tuftY: 0.124,
    ride: 0.8,
  },
  /** M96-10 owl swoop wings: dark leading edge, primaries and their tips, fan (° start, step), primary width, flap-0 hold either side of the pickup (s). */
  OWL_WING: { edge: 0x241a12, primary: 0x3b2e24, tip: 0x5a4a3c, fan: [-10, 16] as readonly [number, number], primaryW: 0.02, holdS: 0.15 },
  /** M96-1 follow-up: the refuge-banked burst rings were tuned for pale ash; on charcoal ash they out-shouted the fox.
   *  Peak α (reduced-flash α), ring width as a fraction of radius, and the inner mote ring's α share (was 0.85 / 0.45, 0.08, 0.6). */
  BANK_BURST: { a: 0.4, aReduced: 0.25, width: 0.05, moteK: 0.45 },
  // ── M4.5 track T: trees, sky and fire (fidelity audit W3, W4, W5, W9, W11, F1, F2) ──
  /** W3 aspen: survivor clump (burnt), sun backlight gain, leaf-edge erosion; W9 scorch saturation cap. */
  ASPEN: { burnt: 0x2a1c14, backlit: 0xd8e070, backK: 1.6, edge: 0.35, scorchSat: 0.55 },
  /** M4.95 tree cards: needle sprays and leaf clusters (design-spec §1–§11). */
  TREE_CARDS: {
    needle: {
      aspect: 0.62,             // card width ÷ length (fixed; the shader assumes it)
      rows: 11,                 // needle rows per side per card length
      angle: 48,                // degrees forward from the twig
      w: [0.060, 0.016],        // needle full width base → tip (card lengths)
      lenJit: 0.25,             // ±length jitter: the ragged edge
      drop: [0.08, 0.45],       // fraction of needles cut short, and to what length
      thin: [0.7, 1.0, 0.4],    // tip thinning: v range, max fraction dropped
      env: [0.55, 0.25, 0.55, 0.85], // envelope: root width, full-width from v, taper from v, taper depth
      twigW: [0.045, 0.014],    // twig full width root → tip
      valJit: 0.14,             // ±value per needle
      rootShade: 0.82,          // value at a needle's base (× toward 1 at its tip)
      tipLift: 0.18,            // × tipT² toward the species tip ramp
      twig: 0x2c2418, twigK: 0.65,
      under: 0.78,              // back-face value
      fallback: { a2c: [0.35, 0.75], hard: [0.25, 0.55] }, // rows/px where needles fade to envelope
      farFallback: [22, 34],    // m of view depth over which backdrop rows fade to the envelope (M4.95 review: dark silhouettes)
      // Fallback silhouette (M4.95 art review 2: a petiole-rooted lens with 3 coarse teeth read as a fern frond):
      // a root-wide tapering wedge (width at root, taper depth) with fine swept serration sized to `px` per tooth
      // (octave-blended, clamped to `n` teeth per card length), depth `amp` × envelope.
      fallbackEnv: [0.95, 0.8],
      fallbackTeeth: { px: [3, 4], n: [4, 22], amp: 0.5 },
      bold: 1.35,               // needle/twig width × on the hard-test path
      burnShrink: [0.6, 0.7],   // needle length loss: ignition, collapse
      glowBase: 0.55,           // glow × (glowBase + (1 − glowBase)·(1 − tipT))
    },
    leaf: {
      count: [3, 6],
      R: 0.15,                  // blade radius × slot size (card units)
      tip: [0.22, 12],          // pointed tip: amount, sharpness
      base: 0.08,               // flattened base
      teeth: [26, 0.035],       // sin frequency (13 teeth a side), depth × R
      teethPx: [4, 8],          // leaf radius in px where teeth fade in
      petiole: [0.010, 0.11],   // half-width, length
      stem: [0.014, 0.55],      // half-width, top v
      jitA: 12, jitS: 0.10,     // ±degrees, ±size
      valJit: [0.85, 0.30],     // × (a + b·hash)
      yellow: [0.12, 0xb8b44a, 0.45], // fraction, colour, mix
      dark: [0.10, 0.85],       // fraction, value
      petioleCol: 0x5a5a32, petioleK: 0.6,
      under: 0xa8b48a, underK: 0.35,
      hardR: 1.15,              // blade × on the hard-test path
    },
    conifer: {
      floorY: 0.065,            // soft floor for every card vertex (fox band)
      shortT: 0.75,             // crown fraction above which sprays are short
      short: { roll: 38, minLen: 0.06 }, // short sprays: upper-card roll deg + vertical pendant, min length (M4.95 review: edge-on top read as a bare spike; art review 2: 0.08 stuck out as flat whorls)
      upper: { t: 0.6, m: 5, extra: [0.74, 0.78, 0.82, 0.855, 0.885, 0.915], len: [1.0, 0.5], tierR: 0.6 }, // LOD0 upper crown (art review 2): sprays per whorl above crown fraction t, extra short-spray whorl heights, their length × R (base + rng), tier radius × above t
      tubeR: [0.008, 0.005, 0.0025],
      u: { lift: 0.03, roll: [8, 10] },               // LOD0 upper card: lift × L, roll deg base + rng
      s: { root: [0.15, 0.10, -0.02], tip: [0.80, 0.40, -0.10], w: 0.45, roll: 40, maxT: 0.5 }, // S± side shoots only on whorls t ≤ maxT (perf cut 1, art review 2)
      t: { from: 0.70, to: 1.15, drop: -0.10, roll: 15 },
      lod1: { scale: 1.2, roll: 45 },                  // one tilted spray per branch (art review 2: the vertical T pendant read as a frond)
      tuft: [0.91, 1.0],        // leader tuft card spine y (M4.95 review: spec 0.88; shorter reads as a spire)
      tuftW: 0.55,              // tuft width × the needle aspect (narrower than a spray: no arrowhead at the tip)
      // M4.95 art review 2: camera-facing crown tiers (card kind 3), one per whorl: a serrated, drooping
      // trapezoid whose union is the conical layered spruce mass (the ridge impostor spire, in 3D rows).
      crown: {
        r: [0.62, 0.9, 1.12],   // tier radius × spruceR per LOD (LOD0: inner mass behind the sprays)
        topW: 0.18,             // tier half-width at its attach point × radius
        shape: 0.7,             // half-width profile exponent (< 1 = flares fast under the attach point)
        drop: [1.7, 0.55],      // tier height: × whorl spacing, + × radius (the drooping tips)
        tiers: [9, 10, 8],      // tiers per LOD (attach y0 → top; LOD0 9: perf, the mass sits behind the sprays)
        top: [0.92, 0.95, 0.97], // highest tier attach y per LOD (the tip tier ends in a point; LOD0 under the tuft)
        rimK: [0.1, 0.6, 0.75], // tier rimK per LOD: inner → base colour, tip lift (LOD0: the dark mass behind the sprays)
        teethPx: [3, 4],        // side serration: target px per tooth (a2c, hard)
        teeth: [3, 16],         // side teeth per tier: min, max
        amp: 0.4,               // tooth depth × half-width
        fringe: [0.1, 5],       // hanging tip fringe on the lower edge: depth (tier v), pendants per side
        shade: [0.55, 0.45],    // value under the tier above (v 1) → 1 by v shade[1]
        inner: 0.72,            // value at the trunk axis (× toward 1 at the tier edge)
        rim: 0.25,              // sun rim × (silhouette mass: no pale edge)
        normalUp: 0.3,          // cone normal up-tilt (view y) before normalising
        burnShrink: [0.3, 0.6], // tier width loss: ignition, collapse
        push: 0.04,             // offset toward the camera (local units; > the trunk's flared base radius 0.034)
        id: 7,                  // whorl id: never a gap whorl (the gap stays a subtle notch in the sprays)
      },
    },
    aspen: {
      twigs: { len: [0.5, 0.2, 0.045, 0.11], yaw: [35, 20], elev: [15, 10], sag: 0.15, r: [0.0022, 0.5] },
      lod0: { clusters: 30, rc: [0.042, 0.8, 0.4], cards: [4, 7], size: [0.050, 0.85, 0.3], push: 0.55 }, // M4.95 review: rc 0.036, size 0.040 read as a sapling
      lod1: { clusters: 9, rc: 0.055, cards: 5, size: 0.068 },
      lod2: { clusters: 4, cards: 2, size: 0.13 },
      minY: 0.54,               // cluster centre floor (cards stay ≥ 0.47)
      centre: 0.72,             // crown centre y for crownOut
    },
    normal: {                   // [crown, face] conifer; [cluster, crown, face] aspen; per LOD
      conifer: [[0.70, 0.30], [0.80, 0.20], [0.85, 0.15]],
      aspen: [[0.45, 0.35, 0.20], [0.40, 0.45, 0.15], [0.20, 0.70, 0.10]],
    },
    backlight: { k: { high: 0.3, medium: 0.22, low: 0 }, backZ: -0.35, cap: 0.30 }, // colour = ART.ASPEN.backlit; k per tier
    flutter: {
      aspen: { amp: 0.04, hz: 3.2, hzJit: 0.25, up: 0.35, wind: [0.5, 0.1, 1.2] },
      conifer: { amp: 0.008, hz: 1.4, hzJit: 0.15 },
    },
    burn: { leafDrop: [0.05, 0.80], brown: 0.25, curl: 0.35, survKeep: 0.6, survShrink: 0.7, scorchK: 0.5 },
    coverage: { discard: 0.02, hard: 0.5, dilate: 0.5, shadow: 0.5 },
    rimMask: [0.35, 0.65],      // card rim × (a + b·tipT)
  },
  /** W4 charred trunks: char albedo, up-facing ash patina, crack coverage hot → cooled (fraction). */
  CHAR: { albedo: 0x1b1716, ash: 0x6a6560, crackHot: 0.15, crackCool: 0.05 },
  /** W5 far-forest impostors: aerial targets [calm, fire], value steps per row, ridge fbm ±; crest tip band (× |z|), empty-cell and 1.5× spire rates. */
  IMPOSTOR: { aerialCalm: 0x8a9aac, aerialFire: 0x5a3a40, aerialK: 0.55, valueStep: 0.08, tipBand: 0.016, tipGap: 0.2, tipSpire: 0.1 },
  /** W11 sky cloud layer: fbm coverage, drift scale, fire structure (smoke-lit undersides). */
  SKY_CLOUD: { cover: 0.55, /* M4.94 (was 0.52) */ scale: 2.2, lit: 0xf4ece0, shade: 0x8e98aa, fireLit: 0xd86a3a, fireShade: 0x3a2228 },
  /** F1/F2 flames: core → mid → tip ramp, rise speed (m/s), crown-tongue wind lean. */
  FLAME2: { core: 0xffe7a8, mid: 0xff7a2a, tip: 0xb0301a, rise: 1.2, lean: 0.25 },
  /** M4.5 T-fix W11 fire sky: 3 stops (zenith → mid → horizon), hue ≤ 345° (no magenta); cloud α in fire. */
  SKY_FIRE: { top: 0x2a0d18, mid: 0x6b1e1a, horizon: 0xc0461e, cloudA: 0.35, mix: 0.85 },
  /** M4.5 T-fix W5: calm far-forest impostor value (−25% L). */
  IMPOSTOR_CALM_L: 0.75,
  /**
   * M4.94 calm-scene fidelity (docs/milestones/m4.94/design-spec.md §10): the sky gradient is anchored to the
   * projected crest of the farthest drawn ridge (+ `glowBelow`, clamped to the band), ridge/impostor haze and the
   * calm fog take the sky's colour, a soft 2:1 cloud field, the sun placed in the visible band, a sun-side rim on
   * near trees. All fractions are of the frame height unless noted.
   */
  SKY_ANCHOR: {
    glowBelow: 0.015,
    bandMin: 0.06,
    bandMax: 0.6,
    /** Inset fallback when the far ridge is outside the inset frame. */
    insetFallback: 0.35,
    aerialT: 0.62,
    horizonBias: 0.2,
    fogToHorizon: 0.4,
    sunBandY: 0.45,
    sunYMax: 0.22,
    /**
     * Sun x [landscape, portrait (aspect < 1)]. Portrait: under the right-docked distance chip, between the meters
     * plate (≤ 0.5 W) and the stats column (≥ 0.73 W), with the disc top at least `sunTopPx` css px down.
     */
    sunX: [0.74, 0.62] as readonly [number, number],
    sunTopPx: 56,
    /** Calm haze holds below n `hazeN[0]` and joins the old fire path (factor n) by `hazeN[1]`. */
    hazeN: [0.2, 0.5] as readonly [number, number],
    /** Low (no far range, mist, bloom or LUT): calm ridge tint + [0] (capped at [1]) on top of the shifted ladder. */
    lowTint: [0.12, 0.8] as readonly [number, number],
    /** The disc stays while the mean crest covers ≤ `sunCover` of its diameter, then fades out over `sunFadeW` (H). */
    sunCover: 0.4,
    sunFadeW: 0.02,
    cloud: { freq: 6.0, aspect: 2.0, warp: 0.35, soft: 0.2, fade: [0.15, 0.62, 0.9] as readonly [number, number, number], drift: 0.0025, oct: { high: 5, medium: 4, low: 3 } },
    rim: { col: 0xffd9a0, k: { high: 0.28, medium: 0.18, low: 0 }, pow: 3.0, cap: 0.15, capVsSun: 0.6 },
  },
  /**
   * M4.94 W16 backdrop rows B3, B2, B1 (far → near, as `backdrop.ts` ROWS): clump-field wavelength (m), clearing
   * threshold of the field (thinner stands just above it), clearing width range (m) and the chance a clearing
   * cell holds one, spacing jitter (± fraction), tall-tree rate and height (× hMax).
   */
  BACKDROP: [
    { wave: 60, clear: 0.34, clearW: [10, 24] as readonly [number, number], clearP: 0.53, jitter: 0.35, tall: 1 / 12, tallH: 1.35 },
    { wave: 40, clear: 0.32, clearW: [6, 16] as readonly [number, number], clearP: 0.44, jitter: 0.35, tall: 1 / 12, tallH: 1.35 },
    { wave: 28, clear: 0.3, clearW: [4, 10] as readonly [number, number], clearP: 0.32, jitter: 0.35, tall: 1 / 16, tallH: 1.25 },
  ],
  /**
   * M4.5 T-cr F2 crown flame body (fractions of tree height H unless noted): main/side tongue width,
   * height and base; side offset; height cap; presence → size/α gains; shader lick freq (rad/m-ish),
   * lick notch depth and side taper exponent.
   */
  CROWN_TONGUE: {
    mainW: 0.52, sideW: 0.4, mainH: 0.78, sideH: 0.6, mainBase: 0.3, sideBase: 0.44, sideOffset: 0.09, cap: 0.85,
    presenceK: 1.6, alphaK: 2.2, lickFreq: 7.5, notch: 0.3, taper: 0.95,
  },
  /** M4.5 T-cr sparks: streak length clamp (× size), lightning-arc segments, widths (m) and chord overlap. */
  SPARK_STREAK: { lenMin: 3, lenMax: 5, arcSegJump: 14, arcSegHop: 4, arcWJump: 0.34, arcWHop: 0.16, arcOverlap: 1.35 },
  /** M4.5 T-cr god-ray air mask: warm-ground rejection (sat/L smoothstep edges), horizon feather, source drop, fallback horizon (uv y). */
  RAY_AIR: { satLo: 0.25, satHi: 0.45, lLo: 0.22, lHi: 0.4, feather: 0.06, srcDrop: 0.04, horizonFallback: 0.55 },
  /** M4.9 Track P (physics audit §8): gait and landing, driven by the actual ground speed (m/s), never by MOVE constants. */
  MOTION: {
    /**
     * Fox gallop. Cadence (Hz) = hz0 + perV·v, soft-capped at hzMax (knee width hzKnee): above the trot→gallop
     * transition, stride length carries the speed (Heglund 1974, ≈ 3.5 Hz for a 6 kg fox). Duty factor falls
     * walk → trot → fast gallop over dutyV. `suspension` is the gallop's centre-of-mass lift (fox-local units),
     * blended in over gallopV; `swingLift` the swing paw's lift (× leg reach); `crouchMax` caps the run crouch
     * that keeps every stance paw on the ground.
     */
    fox: {
      hz0: 1.1, perV: 0.3, hzMax: 3.8, hzKnee: 0.5,
      duty: [0.62, 0.32, 0.2] as readonly [number, number, number], dutyV: [0, 4, 12] as readonly [number, number, number],
      suspension: 0.022, suspensionU: 0.875, trotBob: 0.0125, gallopV: [6, 10] as readonly [number, number], swingLift: 0.3, crouchMax: 0.075,
      /** Body-bob shape: trot low point (cycle phase) and the gallop's 2nd/1st harmonic weights. */
      trotLowU: 0.05, galH2: 0.6, galH1: 0.4,
      /** Body pitch nod and haunch (spine) flex amplitudes (rad) and their cycle phases; trot bob gain per carried animal. */
      nod: (3 * Math.PI) / 180, nodU: 0.2, flex: (6 * Math.PI) / 180, flexU: 0.82, trotLoadK: 0.2,
      /** Swing fraction over which a fore leg's elbow flips to fold the carpus back. */
      kneeFlip: 0.25,
    },
    /** Landing squash = base + perImpact·clamp((impact − i0) / range) (audit §8.3), held then eased back (s). */
    land: { base: 0.06, perImpact: 0.12, i0: 6, range: 10, holdS: 0.09, recoverS: 0.14, loadK: 0.12 },
    /**
     * Follower leg-cycle cadence (Hz, one 2π gait phase; hoppers bounce twice per cycle) = hz0 + perV·v ≤ max.
     * Rabbits hop at 2× this (≈ 4.1 Hz at 7.5 m/s); deer stride ≈ 2.7 Hz. `strideMax` caps the leg swing
     * scale a jointed follower may take to keep its hooves planted; hoppers ramp to full swing by `hopRampV` m/s.
     */
    cadence: {
      rabbit: { hz0: 1.5, perV: 0.075, max: 2.6 },
      deer: { hz0: 1.6, perV: 0.15, max: 3.4 },
      owlet: { hz0: 1, perV: 0.17, max: 3 },
    },
    strideMax: 2.4,
    hopRampV: 2.5,
    /**
     * Gate P1-2 (stream bank exit): within `margin` m of the water the fox's slope/air body pitch is clamped to
     * ±pitchMax rad (23°), eased in and out over easeS s, so climbing a bank reads as stepping out, not sitting up.
     */
    wade: { pitchMax: 0.4, margin: 1, easeS: 0.15 },
    /**
     * Owner bug (M4.9): an airborne pose instead of the gait clock. `jump` phase 0 take-off … 0.5 apex … 1 landing is
     * read from the vertical speed (0.5 − 0.5·vy / vRef); the gait phase holds in the air and the pose blends in/out
     * over blendS. Animals count as airborne `airH` m above the ground. Keys are [take-off, apex, landing] angles
     * (rad, bone-local, + swings forward / nose up); `legs` only where the rig has jointed legs. Landing: the body
     * dips landDip × its height (and squashes, if it squashes) by the impact speed, over MOTION.land's hold/recover.
     */
    air: {
      blendS: 0.1, airH: 0.12, vRef: 6, jumpTau: 0.04, earBack: -0.35, landDip: 0.06,
      fox: {
        pitch: [0, 0, 0] as Key3,
        legs: { foreUp: [0.75, 0.6, 0.62] as Key3, foreLo: [-1.5, -1.7, -0.15] as Key3, hindUp: [-1, -0.85, -0.12] as Key3, hindLo: [0.2, 0.32, 0.95] as Key3 },
      },
      deer: {
        pitch: [0.18, 0, -0.14] as Key3,
        legs: { foreUp: [0.9, 0.75, 0.75] as Key3, foreLo: [-1.9, -2.3, 0.05] as Key3, hindUp: [-0.8, -1, 0.4] as Key3, hindLo: [0.15, 0.08, 0.7] as Key3 },
      },
      rabbit: { pitch: [0.3, 0.05, -0.25] as Key3 },
      owlet: { pitch: [0.15, 0, -0.1] as Key3 },
    },
  },
  /**
   * M4.9 Track P (audit §7): the smoke column as advected parcels. Each puff integrates a wind history (histStep s ×
   * histN slots, longer than the longest puff life), low-passed with `tau` s, at a drift speed of
   * (calm + k·wMax·tanh(w / wMax))·max(floor, (h / hRef)^shearExp): buoyant and upright near the source, bending with
   * height, lagging gusts aloft. `steps` integration samples per puff. Short-lived puffs (crowns, wisps) bend as
   * age^bendExp instead.
   */
  PLUME: {
    histStep: 0.25, histN: 96, tau: 1.5, calm: 0.6, k: 1.7, wMax: 5, hRef: 30, shearExp: 0.3, floor: 0.25, steps: 10, bendExp: 1.6,
    /** Column puff life (s) ± variance, its decelerating rise rate, the trunk's rise speed (m/s) and the wisp lean per unit wind. */
    life: 16, lifeVar: 6, riseK: 2.4, trunkRise: 20, wispLean: 2.4,
  },
  /** M4.9 Track P: sparks and embers relax toward the wind (×k) at `rate` (1/s), the way light embers are carried; ground dust toward the slower near-ground wind (×dustK). */
  EMBER_DRIFT: { k: 0.9, rate: 1.6, dustK: 0.35, dustRate: 3 },
  /** M4.9 Track P (audit §3.5): afterglow. Burnt crowns smoulder for `crownS` s (glow `crownK`, eased out); trunk cracks cool over FIRE_FX.CRACK_COOL_S. */
  AFTERGLOW: { crownS: 10, crownK: 0.8 },
} as const;

/** Airborne-pose keyframes [take-off, apex, landing]. */
type Key3 = readonly [number, number, number];

/** Per-tier budgets for the 3D renderer (design spec §9). */
export const QUALITY = {
  high: { lights: 6, dprDesktop: 1.5, dprPhone: 1.5, flames: 700, sparks: 400, smoke: 160, misc: 80, bloom: 0.5, bloomThreshold: 0.95, bloomRadius: 0.45, shimmer: true, msaa: 4, cardsPerCell: [3, 3, 6], wallStep: 1.5, tufts: 4 },
  medium: { lights: 4, dprDesktop: 1.25, dprPhone: 1.25, flames: 480, sparks: 260, smoke: 110, misc: 60, bloom: 0.4, bloomThreshold: 0.95, bloomRadius: 0.4, shimmer: false, msaa: 2, cardsPerCell: [2, 2, 4], wallStep: 2, tufts: 3 },
  low: { lights: 2, dprDesktop: 1, dprPhone: 1, flames: 300, sparks: 160, smoke: 70, misc: 40, bloom: 0, bloomThreshold: 1, bloomRadius: 0, shimmer: false, msaa: 0, cardsPerCell: [1, 1, 2], wallStep: 3, tufts: 2 },
  /** Rolling frame-time window and thresholds for Auto. */
  WINDOW_S: 2,
  /** Ignore frames for this long after a run start, resize, tier change or tab return. */
  SETTLE_S: 2,
  DOWN_MS: 20,
  FALLBACK_MS: 24,
  FALLBACK_HOLD_S: 5,
} as const;

export const UI = {
  STORE_HZ: 20,
  TOAST_MS: 2400,
  OBJECTIVE_TOAST_MS: 3500,
  MAX_TOASTS: 2,
  MERGE_WINDOW_MS: 1500,
  /** HUD toast exit fade (ms); a removed row stays on screen this long (M96-14 keys a re-soak to it). */
  TOAST_EXIT_MS: 160,
  ANNOUNCE_GAP_MS: 1500,
  HINT_MS: 4000,
  RUN_OVER_DELAY_MS: 600,
  RUN_OVER_LOCKOUT_MS: 600,
  DASH_HINT_DELAY_S: 4,
} as const;

/** Feel cues + render juice (M3; design spec B, PM §3.2–3.3). */
export const FEEL = {
  /** Landing tiers by impact (m/s): soft < 7, medium 7–11, hard ≥ 11 (visual/audio, separate from the sim dip). */
  LAND_MEDIUM: 7,
  LAND_HARD: 11,
  /** Landing intensity i = clamp((impact − I0) / RANGE): hop ≈ 0.33, leap ≈ 0.85. */
  LAND_I0: 6,
  LAND_I_RANGE: 9,
  SPEED_MIN: 10,
  SPEED_MAX: 13,
  /** Speed lines hysteresis (m/s) and arming delay (s). */
  LINES_ON: 10.5,
  LINES_OFF: 10,
  LINES_ARM_S: 0.15,
  NEAR_MISS_CLEARANCE: 2,
  NEAR_MISS_INTENSITY: 0.2,
  NEAR_MISS_COOLDOWN: 1.5,
  /** Heat-critical latch (HUD pulse + heartbeat). */
  HEAT_ON: 0.75,
  HEAT_OFF: 0.7,
  /** Camera kicks (3D metres; 2D converts with ppm). */
  KICK_LAND_PX: 5,
  KICK_LAND_MIN_I: 0.35,
  KICK_DASH_M: 0.35,
  FOV_DASH_DEG: 1.2,
  FOV_SPEED_DEG: 1.5,
  /** Near-miss vignette peak alpha (normal / reduced flash). */
  VIGNETTE_PEAK: 0.22,
  VIGNETTE_PEAK_RF: 0.12,
  /** §4.1b: cleared columns (burnt ground+shrub, or water) that stop ground fire (matches FIRE.FALLOFF reach). */
  GAP_MIN: 3,
  /** The wild front must sit still at a gap this long before it counts as "stopped". */
  STALL_HOLD_S: 1.2,
} as const;

/** Haptic patterns (ms) and gate (design spec C; PM §3.4). */
export const HAPTICS = {
  LAND_HARD: [14],
  DASH: [8, 30, 12],
  EMBER: [6, 40, 6],
  BANKED: [10, 100, 10, 100, 10, 100, 24],
  RUN_OVER: [20, 140, 40],
  SAMPLE: [10],
  MIN_GAP_MS: 150,
} as const;

/** Procedural audio (design spec D/E). Levels in dBFS unless noted. */
export const AUDIO = {
  MAX_VOICES: 24,
  MAX_STARTS_PER_FRAME: 8,
  SAME_ID_MS: 50,
  STEAL_FADE_S: 0.02,
  /** Gain ramps (setTargetAtTime τ). */
  SLIDER_TAU: 0.03,
  MUTE_FADE_S: 0.12,
  UNMUTE_FADE_S: 0.25,
  PAUSE_FADE_S: 0.15,
  RESUME_FADE_S: 0.3,
  /** Suspend the context after this long paused (s). */
  PAUSE_SUSPEND_S: 30,
  RUN_OVER_FADE_S: 2.4,
  QUIT_FADE_S: 0.3,
  BED_TAU: 0.15,
  /** Bus trims (dB). */
  UI_TRIM: -6,
  /** M4.5 S3: −4 → +4. Beds measured ~40 dB under the banked chime (design: calm ≈ 10 dB under banked). */
  AMB_TRIM: 4,
  LIMIT_THRESHOLD: -3,
  LIMIT_RATIO: 20,
  /** Footsteps are gait-phase driven; minimum speed for a step. */
  STEP_MIN_V: 0.5,
  WATER_NEAR_M: 40,
  FIRE_SILENT_M: 80,
  PAN_MAX: 0.7,
  /** Default slider values 0..100. */
  VOL_MASTER: 80,
  VOL_EFFECTS: 80,
  VOL_AMBIENCE: 60,
  /** Debug: master analyser window (s). */
  METER_S: 0.3,
} as const;

/** M3.5 music bed (design spec I, PM §3.9). Times in seconds, levels in dB, slider 0..100. */
export const MUSIC = {
  VOL_DEFAULT: 40,
  /** Bus trim after the slider: places the bed ≈ 6 dB under the calm ambience at defaults (offline RMS, m3-qa).
   *  M4.5 S3: −16.5 → −8.5, moved with AUDIO.AMB_TRIM. */
  TRIM: -8.5,
  MAX_VOICES: 8,
  /** Pad chords alive at once (the old one releasing under the new one). */
  PAD_VOICES: 2,
  SEED: 0xd1a0,
  /** Look-ahead scheduling window on the AudioContext clock; events later than SKIP_S are dropped, not replayed. */
  LOOKAHEAD_S: 0.6,
  SKIP_S: 0.25,
  CHORD_MIN_S: 8,
  CHORD_MAX_S: 16,
  /** The old chord starts releasing this long after the new one starts (3–5 s audible overlap). */
  OVERLAP_S: 1.2,
  PAD_ATTACK_MIN_S: 3,
  PAD_ATTACK_MAX_S: 4,
  PAD_RELEASE_S: 6,
  PAD_DETUNE_CENTS: 6,
  PAD_SAW_DB: -12,
  PAD_TONE_DB: -40,
  PAD_PAN: 0.3,
  PAD_LP_HZ: 900,
  PAD_LP_Q: 0.5,
  PAD_LP_SWING_HZ: 200,
  PAD_BREATH_MIN_S: 20,
  PAD_BREATH_MAX_S: 30,
  BELL_PEAK_DB: -28,
  BELL_PARTIAL: 2.76,
  BELL_PARTIAL_DB: -14,
  BELL_DECAY_MIN_S: 2.5,
  BELL_DECAY_MAX_S: 5,
  BELL_LP_HZ: 3500,
  /** Note density: Poisson rate (per s), minimum gap, figures, rests and the 3-in-4-s cap. */
  NOTE_RATE: 0.18,
  NOTE_MIN_GAP_S: 0.8,
  FIGURE_P: 0.15,
  REST_P: 0.2,
  REST_MIN_S: 6,
  REST_MAX_S: 12,
  NOTES_PER_WINDOW: 3,
  NOTE_WINDOW_S: 4,
  /** Feedback-delay-network reverb: RT60, predelay, damping and sends. */
  VERB_RT60_S: 4.5,
  VERB_PREDELAY_S: 0.03,
  VERB_DAMP_HZ: 4000,
  VERB_SEND_PAD: 0.2,
  VERB_SEND_BELL: 0.35,
  /** Lifecycle fades. */
  START_FADE_S: 3,
  GATE_FADE_S: 2,
  PAUSE_DB: -6,
  PAUSE_FADE_S: 0.3,
  IDLE_FADE_S: 2,
  HIDE_FADE_S: 0.08,
  SHOW_FADE_S: 2,
  /** Big-cue duck (PM AC 45): depth, attack, hold, release. */
  DUCK_DB: -4,
  DUCK_ATTACK_S: 0.2,
  DUCK_HOLD_S: 1.5,
  DUCK_RELEASE_S: 2,
} as const;

// ── M3.7 Engineer A: light and grade ──
/** Decision #27: High's pixel ratio on a desktop screen with DPR ≥ 2 (2× p95 missed the 25 ms target at 1.5). */
export const HIGH_RETINA_DPR = 1.25;

// ── M4 T3: wind shifts and smoke (A10, A11) ──
/** Wind-shift schedule (A10). Per-kind multipliers live in `sim/weather.ts` `SHIFT_RULES`. */
export const WEATHER = {
  /** No shift before this distance (m). */
  FROM_M: 350,
  /** Delay before the first warning once FROM_M is reached (s): a run must see one before it ends. */
  FIRST_MIN_S: 8,
  FIRST_MAX_S: 30,
  /** Gap between one shift settling and the next warning (s). */
  EVERY_MIN_S: 50,
  EVERY_MAX_S: 90,
  /** Lead time of the warning before the wind changes (s). */
  WARN_S: 4,
} as const;

/** Visibility smoke (A11): presentation only, plus the existing `smoky` stamina effect. */
export const SMOKE = {
  /** Columns sampled on each side of the fox (m). */
  RADIUS: 40,
  /** Distance falloff length (m): weight 1 / (1 + (d / FALLOFF)²). */
  FALLOFF: 10,
  /** Wind speed that carries upwind smoke at full weight (m/s); capped at ×2. */
  WIND_REF: 2.5,
  /** Weight of burning columns downwind of the fox (smoke mostly blows away from it). */
  DOWNWIND_W: 0.2,
  /** Raw sample that maps to smoke ≈ 0.63 (1 − e⁻¹). Tuned so `smoky` (> 0.35) tracks the M1 rule (exposure within 14 m > 0.18). */
  SCALE: 8,
  /** Smoothing time constant (s). */
  TAU_S: 1.5,
  /** `fox.smoky` threshold. */
  SMOKY: 0.35,
} as const;

/** M4 (T1): per-species tuning. Rules live in `sim/species.ts`; this is only numbers. */
export const SPECIES = {
  /** WATER_SPEED (M4.9): follower speed multiplier while wading; rabbits avoid swimming. */
  rabbit: { SCORE_WEIGHT: 1, SCARE_TIME: FOLLOWER.SCARE_TIME, SCARE_INTENSITY: FOLLOWER.SCARE_INTENSITY, MAX: FOLLOWER.MAX_LINE, WATER_SPEED: 0.4 },
  /** A1: sturdy (scare time ×2.5, intensity 0.8), tramples brush, max 2 in the line. Long legs: wades best. */
  deer: { SCORE_WEIGHT: 2, SCARE_TIME: FOLLOWER.SCARE_TIME * 2.5, SCARE_INTENSITY: 0.8, MAX: 2, TRAMPLE_SHRUB: 0.35, WATER_SPEED: 0.55 },
  /** A3: carried (max 2), each ~7% slower run (M4.9: was 12%) and ~6% weaker jump. Walks like a rabbit once set down. */
  owlet: { SCORE_WEIGHT: 2.5, SCARE_TIME: FOLLOWER.SCARE_TIME, SCARE_INTENSITY: FOLLOWER.SCARE_INTENSITY, MAX: 2, LOAD_SPEED: 0.07, LOAD_JUMP: 0.06, WATER_SPEED: 0.4 },
} as const;

/** M4 (T1): deer spawn list (terrain, separate RNG stream so existing seeds keep their layout). */
export const DEER = {
  /** First possible spawn x (400 m from the start). */
  FIRST_X: WORLD.FOX_START_X + 400,
  GAP_MIN: 280,
  GAP_MAX: 420,
  /** Rendered lane behind the gameplay plane (design §1). */
  LANES: [-0.55, -0.75],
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
  /** Carried owlets sit this high on the fox (m). */
  RIDE_Y: 0.6,
  /** A new call is announced only when the owlet is this close behind the fox (PM §7). */
  ANNOUNCE_WITHIN: 40,
  /** The calling chirp repeats this often (s) while an owlet waits within CALL_HEAR_M of the fox. */
  CALL_EVERY_S: 2.4,
  CALL_HEAR_M: 60,
} as const;
