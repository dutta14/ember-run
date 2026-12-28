/**
 * Pine's fuel physics (the pre-M7 heat model and fire-behaviour tables, M4.9 Track F). Spread-rate shape: wind, slope, backing and
 * backburn multipliers on top of the heat model, read by the pure `sim/fireBehaviour.ts`. Typed as a `FireTable` by its
 * `BIOME_GAMEPLAY` row: annotating it here would import `../gameplay`, which imports this file (a madge cycle).
 */
export const PINE_FIRE = {
  /** Fuel consumed per second, per layer (fuel is 0..1). */
  BURN_RATE: [0.26, 0.2, 0.16],
  /** Heat emitted per second per unit of (spread weight × initial fuel). */
  EMIT: 5.2,
  /** Per-layer spread weight (canopy hottest). */
  SPREAD_WEIGHT: [1.0, 1.15, 1.45],
  /** Per-layer exposure weight used for heat on actors and refuges. */
  INTENSITY_WEIGHT: [0.5, 0.8, 1.2],
  /** Lateral falloff for neighbours 1, 2 and 3 columns away (gap of 3 stops spread). */
  FALLOFF: [1.0, 0.42, 0.16],
  UP_ONE: 1.6,
  /** Grass → canopy directly. Low (M4.9 crown ladder): a tree needs shrub ladder fuel to torch from grass. */
  UP_TWO: 0.35,
  DOWN: 0.2,
  IGNITION_HEAT: 1.0,
  /** Heat decays by this rate per second (exponential). */
  HEAT_DECAY: 1.6,
  /** Crown spotting: chance per second per burning canopy cell = SPOT_RATE × intensity × wind/2.5. 0.05 → 0.09 in M4.9 so spot count holds with fewer crown fires. */
  SPOT_RATE: 0.09,
  /** Flames lean downwind: sources upwind of a point radiate more onto it. */
  EXPOSURE_LEAN: 0.35,
  WIND: {
    /**
     * Head emission multiplier vs |wind|, piecewise linear and flat past the end. Calibrated on the flat-grass probe
     * (`fireBehaviour.test.ts`, 5 m ignition line) to head ROS ≈ 1.05 (calm), 2.5 (lull 0.75), 3.35 (1), 8.55 (2.5: cruise
     * 8.5 after the M4.9 owner speed-up), 10 (4), 13.3 (6), 13.85 m/s (≥ 9 = max wind × gust). Sublinear, capped below the fox.
     */
    HEAD: [[0, 0.62], [0.75, 0.85], [1, 1.0], [2.5, 2.12], [4, 2.6], [6, 3.25], [9, 3.35]],
    /** Upwind emission: equal to the head in calm air, sub-threshold once there is wind (backing is the creep). */
    UPWIND: [[0, 0.62], [0.5, 0.45]],
  },
  /** Ceiling on wind × slope emission (≈ 13.85 m/s head ROS). The global hard limit lives in `config/rules/fire.ts`. */
  SPREAD_CAP: 3.35,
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
