import { FIRE_BEHAVIOUR } from '../config';

/**
 * Fire-behaviour rules (M4.9 Track F, physics-audit §3). Pure: no state, no RNG, no clock. Every number lives in
 * `FIRE_BEHAVIOUR`; `FireGrid.step` asks these functions for its multipliers instead of doing inline maths.
 *
 * The heat model (`FIRE`) still decides ignition, so the wind and slope curves are emission multipliers calibrated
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
export function windFactor(wind: number): number {
  return lerpCurve(FIRE_BEHAVIOUR.WIND.HEAD, Math.abs(wind));
}

/** Upwind emission multiplier: symmetric with the head in calm air, below ignition once there is any wind. */
export function upwindFactor(wind: number): number {
  return lerpCurve(FIRE_BEHAVIOUR.WIND.UPWIND, Math.abs(wind));
}

/** Emission multiplier for a signed gradient s = rise / run towards the receiving cell (+ uphill). Convex, clamped. */
export function slopeFactor(s: number): number {
  const { K_UP, K_DN, MIN, MAX } = FIRE_BEHAVIOUR.SLOPE;
  return s >= 0 ? Math.min(MAX, Math.exp(K_UP * s)) : Math.max(MIN, Math.exp(K_DN * s));
}

/** Combined wind × slope emission, capped so no run or gust outpaces `ROS_CAP`. */
export function spreadMult(windMult: number, slope: number): number {
  return Math.min(FIRE_BEHAVIOUR.SPREAD_CAP, windMult * slopeFactor(slope));
}

/** 0..DAMP_MAX: drier than the reference creeps faster; at the extinction moisture backing stops. */
export function moistureDamping(moisture: number, dryness: number): number {
  const { MOISTURE_REF, MOISTURE_EXT, DAMP_MAX } = FIRE_BEHAVIOUR.BACKING;
  const k = (MOISTURE_EXT - moisture * dryness) / (MOISTURE_EXT - MOISTURE_REF);
  return Math.min(DAMP_MAX, Math.max(0, k));
}

/** Backing (upwind creep) ROS in m/s: slower in stronger wind, never zero in dry fuel. */
export function backingRos(wind: number, moisture: number, dryness: number): number {
  const { ROS_MAX, PER_WIND, ROS_MIN } = FIRE_BEHAVIOUR.BACKING;
  const ros = Math.min(ROS_MAX, Math.max(ROS_MIN, ROS_MAX - PER_WIND * Math.abs(wind)));
  return ros * moistureDamping(moisture, dryness);
}

/** Emission multiplier for backburn-kind fire: cooler fire is slower fire (Byram), about half the wildfire ROS. */
export function backburnSpreadMult(): number {
  return FIRE_BEHAVIOUR.BACKBURN.EMIT;
}

/**
 * Earliest time a cell `cols` columns from a cell that was reached at `arrival` may ignite: the spread-rate ceiling.
 * Emission scales with fuel and the ignition threshold with moisture × dryness, so the wind cap alone can't bound ROS
 * on dry or heavy fuel; this hard limit holds the front to ≤ `ROS_CAP` m/s for every fuel.
 */
export function capArrival(arrival: number, cols: number): number {
  return arrival + Math.abs(cols) / FIRE_BEHAVIOUR.ROS_CAP;
}
