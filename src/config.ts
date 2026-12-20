/**
 * Every tunable number in Ember Run lives here. `sim/` reads only this file
 * (plus other `sim/` modules), so tuning never touches logic.
 */

export const SIM = {
  /** Fixed simulation step (s). */
  DT: 1 / 60,
  /** Max sim steps per rendered frame; slow frames slow the game rather than skipping physics. */
  MAX_STEPS_PER_FRAME: 5,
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
  WIND_BIAS: 0.34,
  UPWIND_MIN: 0.15,
  SLOPE_FACTOR: 1.6,
  SLOPE_MIN: 0.35,
  UP_ONE: 1.6,
  UP_TWO: 1.1,
  DOWN: 0.2,
  IGNITION_HEAT: 1.0,
  /** Heat decays by this rate per second (exponential). */
  HEAT_DECAY: 1.6,
  /** Crown spotting: chance per second per burning canopy cell = SPOT_RATE × intensity × wind/2.5. */
  SPOT_RATE: 0.05,
  SPOT_MIN: 15,
  SPOT_MAX: 45,
  /** Spot fires land at least this far behind the fox: pressure from behind, never an unpassable wall ahead. */
  SPOT_BEHIND_FOX: 12,
  /** Backburns (ember-lit fire and anything they ignite) are lower intensity and never spot. */
  BACKBURN_SPREAD: 0.85,
  BACKBURN_INTENSITY: 0.2,
  /** Flames lean downwind: sources upwind of a point radiate more onto it. */
  EXPOSURE_LEAN: 0.35,
} as const;

export const FOX = {
  RUN_SPEED: 7.5,
  PUSH: 2,
  WALK_BACK: -3,
  ACCEL: 10,
  BRAKE: 16,
  AIR_CONTROL: 0.35,
  UPHILL_SLOW: 0.35,
  MAX_SLOPE: 0.5,
  JUMP_VY: 9,
  GRAVITY: 30,
  JUMP_HOLD_MAX: 0.25,
  JUMP_HOLD_GRAVITY: 0.4,
  COYOTE: 0.1,
  JUMP_BUFFER: 0.1,
  DASH_TIME: 0.35,
  DASH_COST: 0.3,
  STAMINA_REGEN: 0.15,
  SMOKE_REGEN_MULT: 0.3,
  SMOKE_RADIUS: 14,
  SMOKE_EXPOSURE: 0.18,
  HEAT_RADIUS: 6,
  HEAT_GAIN: 0.32,
  /** Extra heat per second per unit of column intensity when standing in flames. */
  IN_FIRE_HEAT: 0.45,
  HEAT_COOL: 0.12,
  COOL_EXPOSURE: 0.12,
  SOAK_TIME: 3,
  CLOSE_CALL_HIGH: 0.85,
  CLOSE_CALL_LOW: 0.5,
  HEAT_WARN: 0.75,
  /** Water surface tolerance for "in the water". */
  WADE_TOLERANCE: 0.15,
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
  DRIFT_FALL: 0.8,
  DRIFT_START_HEIGHT: 4.5,
  DRIFT_SMOLDER: 9,
  DRIFT_EVERY_MIN: 6,
  DRIFT_EVERY_MAX: 10,
  DRIFT_AHEAD_MIN: 25,
  DRIFT_AHEAD_MAX: 45,
  NO_EMBER_TOAST_EVERY: 2,
  MAX_DRIFTS: 6,
} as const;

export const FOLLOWER = {
  MAX_LINE: 6,
  RECRUIT_RADIUS: 3,
  CRUMB_SECONDS: 6,
  DELAY_PER_SLOT: 0.32,
  MAX_SPEED: 14,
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
  /** Burnt trees' glowing cracks cool over this many seconds. */
  CRACK_COOL_S: 14,
  /** Heat shimmer strength (px at 720 p) and reach ahead of the front (m). */
  SHIMMER_PX: 9,
  SHIMMER_AHEAD: 8,
  SHIMMER_BEHIND: 16,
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
  TITLE_GROUND_LINE: 0.74,
  /** Fire point lights. */
  LIGHT_BIN_M: 4,
  LIGHT_DISTANCE: 26,
  LIGHT_Z: 1.5,
  /** Milliseconds allowed for the 3D chunk + scene build before falling back to 2D. */
  LOAD_TIMEOUT_MS: 10000,
} as const;

/** Per-tier budgets for the 3D renderer (design spec §9). */
export const QUALITY = {
  high: { lights: 6, dprDesktop: 2, dprPhone: 1.5, flames: 700, sparks: 400, smoke: 160, misc: 80, bloom: 0.75, bloomThreshold: 0.9, bloomRadius: 0.5, shimmer: true, msaa: 4, cardsPerCell: [3, 3, 6], wallStep: 1.5, tufts: 4 },
  medium: { lights: 4, dprDesktop: 1.25, dprPhone: 1.25, flames: 480, sparks: 260, smoke: 110, misc: 60, bloom: 0.55, bloomThreshold: 0.9, bloomRadius: 0.45, shimmer: false, msaa: 2, cardsPerCell: [2, 2, 4], wallStep: 2, tufts: 3 },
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
  AMB_TRIM: -4,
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
