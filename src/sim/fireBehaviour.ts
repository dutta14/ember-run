import type { FireTable } from '../biomes/gameplay';
import { FIRE } from '../config/rules/fire';

/**
 * Fire-behaviour rules (M4.9 Track F, physics-audit §3). Pure: no state, no RNG, no clock. Every number lives in the
 * world's `FireTable` (pine: `PINE_FIRE`); `FireGrid.step` asks these functions for its multipliers instead of doing inline maths.
 *
 * The table's heat model still decides ignition, so the wind and slope curves are emission multipliers calibrated
 * against measured ROS (`fireBehaviour.test.ts`). Backing is the exception: a guaranteed creep at an explicit ROS.
 */

type Curve = readonly (readonly [number, number])[];

/** Piecewise-linear lookup, flat beyond both ends. */
function lerpCurve(curve: Curve, x: number): number {
  const first = curve[0];
  if (!first || x <= first[0]) return first?.[1] ?? 1;
  for (let i = 1; i < curve.length; i++) {
    const b = curve[i];
    const a = curve[i - 1];
    if (!a || !b) break;
    if (x <= b[0]) return a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]);
  }
  return curve[curve.length - 1]?.[1] ?? 1;
}

/** Head-fire emission multiplier for a wind speed (sign ignored). */
export function windFactor(tb: FireTable, wind: number): number {
  return lerpCurve(tb.WIND.HEAD, Math.abs(wind));
}

/** Upwind emission multiplier: symmetric with the head in calm air, below ignition once there is any wind. */
export function upwindFactor(tb: FireTable, wind: number): number {
  return lerpCurve(tb.WIND.UPWIND, Math.abs(wind));
}

/** Emission multiplier for a signed gradient s = rise / run towards the receiving cell (+ uphill). Convex, clamped. */
export function slopeFactor(tb: FireTable, s: number): number {
  const { K_UP, K_DN, MIN, MAX } = tb.SLOPE;
  return s >= 0 ? Math.min(MAX, Math.exp(K_UP * s)) : Math.max(MIN, Math.exp(K_DN * s));
}

/** Combined wind × slope emission, capped so no run or gust outpaces `ROS_CAP`. */
export function spreadMult(tb: FireTable, windMult: number, slope: number): number {
  return Math.min(tb.SPREAD_CAP, windMult * slopeFactor(tb, slope));
}

/** 0..DAMP_MAX: drier than the reference creeps faster; at the extinction moisture backing stops. */
export function moistureDamping(tb: FireTable, moisture: number, dryness: number): number {
  const { MOISTURE_REF, MOISTURE_EXT, DAMP_MAX } = tb.BACKING;
  const k = (MOISTURE_EXT - moisture * dryness) / (MOISTURE_EXT - MOISTURE_REF);
  return Math.min(DAMP_MAX, Math.max(0, k));
}

/** Backing (upwind creep) ROS in m/s: slower in stronger wind, never zero in dry fuel. */
export function backingRos(tb: FireTable, wind: number, moisture: number, dryness: number): number {
  const { ROS_MAX, PER_WIND, ROS_MIN } = tb.BACKING;
  const ros = Math.min(ROS_MAX, Math.max(ROS_MIN, ROS_MAX - PER_WIND * Math.abs(wind)));
  return ros * moistureDamping(tb, moisture, dryness);
}

/** Emission multiplier for backburn-kind fire: cooler fire is slower fire (Byram), about half the wildfire ROS. */
export function backburnSpreadMult(tb: FireTable): number {
  return tb.BACKBURN.EMIT;
}

/**
 * Earliest time a cell `cols` columns from a cell that was reached at `arrival` may ignite: the spread-rate ceiling.
 * Emission scales with fuel and the ignition threshold with moisture × dryness, so the wind cap alone can't bound ROS
 * on dry or heavy fuel; this hard limit holds the front to ≤ `ROS_CAP` m/s for every fuel.
 */
export function capArrival(arrival: number, cols: number): number {
  return arrival + Math.abs(cols) / FIRE.ROS_CAP;
}
