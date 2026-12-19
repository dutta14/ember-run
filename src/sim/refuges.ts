import { REFUGE } from '../config';
import type { Backburn } from './embers';
import type { FireGrid } from './fire';
import type { RefugeDef } from './terrain';
import type { RefugeStatus } from './types';

export interface Refuge {
  def: RefugeDef;
  state: RefugeStatus;
  count: number;
  exposure: number;
  peakExposure: number;
  failAccum: number;
  shelterT: number;
  clearT: number;
  protected: boolean;
}

export function createRefuge(def: RefugeDef): Refuge {
  return {
    def,
    state: 'idle',
    count: 0,
    exposure: 0,
    peakExposure: 0,
    failAccum: 0,
    shelterT: 0,
    clearT: 0,
    protected: false,
  };
}

export function refugeCenter(r: Refuge): number {
  return (r.def.x0 + r.def.x1) / 2;
}

export function acceptsCommits(r: Refuge): boolean {
  return r.state === 'idle' || r.state === 'sheltering';
}

/** 0..1 how close a sheltering refuge is to failing. */
export function refugeDanger(r: Refuge): number {
  if (r.state !== 'sheltering') return 0;
  return Math.min(1, Math.max(r.exposure / REFUGE.FAIL_EXPOSURE, r.failAccum / REFUGE.FAIL_TIME));
}

export function isProtectedBy(def: RefugeDef, backburns: readonly Backburn[]): boolean {
  for (const b of backburns) if (b.x >= def.x0 - REFUGE.PROTECT_RANGE && b.x <= def.x0) return true;
  return false;
}

/** No ground fuel left unburned in the approach [x0 − APPROACH, x0). */
export function approachBurnt(def: RefugeDef, fire: FireGrid): boolean {
  for (let c = def.x0 - REFUGE.APPROACH; c < def.x0; c++) if (fire.groundUnburned(c)) return false;
  return true;
}

export type RefugeOutcome = 'banked' | 'failed' | null;

/**
 * Advance one sheltering refuge. Returns the outcome if it resolved this step.
 * Banking (PM OQ1): approach fully burnt + nothing burning near it for CLEAR_TIME,
 * or the 90-s safety valve when it never got too hot.
 */
export function stepRefuge(r: Refuge, fire: FireGrid, backburns: readonly Backburn[], wind: number, dt: number): RefugeOutcome {
  if (r.state !== 'sheltering') return null;
  const def = r.def;
  r.shelterT += dt;
  r.exposure = fire.exposureAt(def.x0 + REFUGE.EXPOSURE_INSET, REFUGE.SAFE_RADIUS, wind);
  if (r.exposure > r.peakExposure) r.peakExposure = r.exposure;
  if (r.exposure > REFUGE.FAIL_EXPOSURE) {
    r.failAccum += dt;
    if (r.failAccum >= REFUGE.FAIL_TIME) {
      r.state = 'failed';
      return 'failed';
    }
  }
  const nearBurning = fire.burningInRange(def.x0 - REFUGE.SAFE_RADIUS, def.x1 - 1 + REFUGE.SAFE_RADIUS);
  r.clearT = nearBurning ? 0 : r.clearT + dt;
  const settled = r.clearT >= REFUGE.CLEAR_TIME && approachBurnt(def, fire);
  const valve = r.shelterT >= REFUGE.SAFETY_VALVE && r.peakExposure < REFUGE.FAIL_EXPOSURE;
  if (settled || valve) {
    r.protected = isProtectedBy(def, backburns);
    r.state = 'banked';
    return 'banked';
  }
  return null;
}
