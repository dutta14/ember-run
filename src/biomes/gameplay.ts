import { PINE_GAMEPLAY } from './pine/gameplay';
import type { BiomeId } from './schedule';

type Curve = readonly (readonly [number, number])[];

/**
 * A biome's fuel physics (architecture §5.5): the heat model and the fire-behaviour multipliers. `World` resolves one
 * table per world and passes it to `FireGrid` and the `sim/fireBehaviour.ts` functions; fairness limits stay global
 * in `config/rules/fire.ts`. Never mixed: a blend of two calibrated spread curves is not a calibrated curve.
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

/**
 * A biome's gameplay half (architecture §4.2): numbers the sim reads per column or per step. SCREAMING keys keep their
 * old config names. `shape` and `fire` are copied from side a by `mixGameplay` (heights blend instead, §5.1 rule 2;
 * fire tables are never mixed, §5.5), so they are reassignable on the mix scratch.
 */
export interface BiomeGameplay {
  readonly shape: { HILL_AMP: number; HILL_WAVELENGTH: number; HILL_OCTAVES: number; BUMP_AMP: number; BUMP_WAVELENGTH: number };
  readonly fuel: {
    GRASS_MIN: number;
    GRASS_MAX: number;
    SHRUB_CHANCE: number;
    SHRUB_MIN: number;
    SHRUB_MAX: number;
    CANOPY_MIN: number;
    CANOPY_MAX: number;
    TREE_H_MIN: number;
    TREE_H_MAX: number;
    TREE_GAP_MIN: number;
    TREE_GAP_MAX: number;
    BANK_TREE_GAP_MIN: number;
    BANK_TREE_GAP_MAX: number;
  };
  readonly moisture: { MOISTURE_MIN: number; MOISTURE_MAX: number; RIPARIAN_MOISTURE: number };
  readonly refuges: { STREAM_GAP_MIN: number; STREAM_GAP_MAX: number; STREAM_W_MIN: number; STREAM_W_MAX: number; ROCK_CHANCE: number };
  readonly wildlife: { RABBIT_GAP_MIN: number; RABBIT_GAP_MAX: number };
  readonly wind: { MULT: number };
  /** Read once per world from biome 0 in M7 (§5.5). */
  fire: FireTable;
}

export const BIOME_GAMEPLAY: Readonly<Record<BiomeId, BiomeGameplay>> = { pine: PINE_GAMEPLAY };

function lerp(a: number, b: number, t: number): number {
  return a * (1 - t) + b * t;
}

/** Integer-bounded keys feed `rng.int`, which needs whole numbers (rng.ts). */
function lerpInt(a: number, b: number, t: number): number {
  return Math.round(lerp(a, b, t));
}

/**
 * Writes a·(1−t)+b·t into `out` for every group except `shape` and `fire` (copied from a). Integer-bounded keys
 * (`*_GAP_*`, `STREAM_W_*`) are rounded. Field by field on purpose: a field added to the type but not here fails P5b.
 */
export function mixGameplay(a: BiomeGameplay, b: BiomeGameplay, t: number, out: BiomeGameplay): void {
  const s = out.shape;
  s.HILL_AMP = a.shape.HILL_AMP;
  s.HILL_WAVELENGTH = a.shape.HILL_WAVELENGTH;
  s.HILL_OCTAVES = a.shape.HILL_OCTAVES;
  s.BUMP_AMP = a.shape.BUMP_AMP;
  s.BUMP_WAVELENGTH = a.shape.BUMP_WAVELENGTH;

  const f = out.fuel;
  const fa = a.fuel;
  const fb = b.fuel;
  f.GRASS_MIN = lerp(fa.GRASS_MIN, fb.GRASS_MIN, t);
  f.GRASS_MAX = lerp(fa.GRASS_MAX, fb.GRASS_MAX, t);
  f.SHRUB_CHANCE = lerp(fa.SHRUB_CHANCE, fb.SHRUB_CHANCE, t);
  f.SHRUB_MIN = lerp(fa.SHRUB_MIN, fb.SHRUB_MIN, t);
  f.SHRUB_MAX = lerp(fa.SHRUB_MAX, fb.SHRUB_MAX, t);
  f.CANOPY_MIN = lerp(fa.CANOPY_MIN, fb.CANOPY_MIN, t);
  f.CANOPY_MAX = lerp(fa.CANOPY_MAX, fb.CANOPY_MAX, t);
  f.TREE_H_MIN = lerp(fa.TREE_H_MIN, fb.TREE_H_MIN, t);
  f.TREE_H_MAX = lerp(fa.TREE_H_MAX, fb.TREE_H_MAX, t);
  f.TREE_GAP_MIN = lerpInt(fa.TREE_GAP_MIN, fb.TREE_GAP_MIN, t);
  f.TREE_GAP_MAX = lerpInt(fa.TREE_GAP_MAX, fb.TREE_GAP_MAX, t);
  f.BANK_TREE_GAP_MIN = lerpInt(fa.BANK_TREE_GAP_MIN, fb.BANK_TREE_GAP_MIN, t);
  f.BANK_TREE_GAP_MAX = lerpInt(fa.BANK_TREE_GAP_MAX, fb.BANK_TREE_GAP_MAX, t);

  const m = out.moisture;
  m.MOISTURE_MIN = lerp(a.moisture.MOISTURE_MIN, b.moisture.MOISTURE_MIN, t);
  m.MOISTURE_MAX = lerp(a.moisture.MOISTURE_MAX, b.moisture.MOISTURE_MAX, t);
  m.RIPARIAN_MOISTURE = lerp(a.moisture.RIPARIAN_MOISTURE, b.moisture.RIPARIAN_MOISTURE, t);

  const r = out.refuges;
  const ra = a.refuges;
  const rb = b.refuges;
  r.STREAM_GAP_MIN = lerpInt(ra.STREAM_GAP_MIN, rb.STREAM_GAP_MIN, t);
  r.STREAM_GAP_MAX = lerpInt(ra.STREAM_GAP_MAX, rb.STREAM_GAP_MAX, t);
  r.STREAM_W_MIN = lerpInt(ra.STREAM_W_MIN, rb.STREAM_W_MIN, t);
  r.STREAM_W_MAX = lerpInt(ra.STREAM_W_MAX, rb.STREAM_W_MAX, t);
  r.ROCK_CHANCE = lerp(ra.ROCK_CHANCE, rb.ROCK_CHANCE, t);

  out.wildlife.RABBIT_GAP_MIN = lerpInt(a.wildlife.RABBIT_GAP_MIN, b.wildlife.RABBIT_GAP_MIN, t);
  out.wildlife.RABBIT_GAP_MAX = lerpInt(a.wildlife.RABBIT_GAP_MAX, b.wildlife.RABBIT_GAP_MAX, t);
  out.wind.MULT = lerp(a.wind.MULT, b.wind.MULT, t);
  out.fire = a.fire;
}
