type Curve = readonly (readonly [number, number])[];

/**
 * A biome's fuel physics (architecture §5.5): the heat model and the fire-behaviour multipliers. `World` resolves one
 * table per world and passes it to `FireGrid` and the `sim/fireBehaviour.ts` functions; fairness limits stay global
 * in `config/fire.ts`. Never mixed: a blend of two calibrated spread curves is not a calibrated curve.
 */
export interface FireTable {
  /** Fuel consumed per second, per layer (fuel is 0..1). */
  readonly BURN_RATE: readonly number[];
  /** Heat emitted per second per unit of (spread weight × initial fuel). */
  readonly EMIT: number;
  /** Per-layer spread weight (canopy hottest). */
  readonly SPREAD_WEIGHT: readonly number[];
  /** Per-layer exposure weight used for heat on actors and refuges. */
  readonly INTENSITY_WEIGHT: readonly number[];
  /** Lateral falloff for neighbours 1, 2 and 3 columns away. */
  readonly FALLOFF: readonly number[];
  readonly UP_ONE: number;
  readonly UP_TWO: number;
  readonly DOWN: number;
  readonly IGNITION_HEAT: number;
  readonly HEAT_DECAY: number;
  readonly SPOT_RATE: number;
  readonly EXPOSURE_LEAN: number;
  readonly WIND: { readonly HEAD: Curve; readonly UPWIND: Curve };
  readonly SPREAD_CAP: number;
  readonly SLOPE: { readonly K_UP: number; readonly K_DN: number; readonly MIN: number; readonly MAX: number };
  readonly BACKING: {
    readonly ROS_MAX: number;
    readonly PER_WIND: number;
    readonly ROS_MIN: number;
    readonly MOISTURE_REF: number;
    readonly MOISTURE_EXT: number;
    readonly DAMP_MAX: number;
  };
  readonly BACKBURN: { readonly EMIT: number; readonly ROS_RATIO: number };
}
