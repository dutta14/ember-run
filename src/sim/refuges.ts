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

/**
 * The fire can no longer reach the approach: nothing burns left of the refuge and no unburned
 * ground is left at or left of `x0 − APPROACH` in the simulated window. That is exactly where the
 * director may (re)ignite while rabbits shelter, so the approach would otherwise wait forever
 * (e.g. a backburn or an earlier burn left a gap the fire died at). The fire held: bank.
 */
export function fireHeld(def: RefugeDef, fire: FireGrid): boolean {
  if (fire.burningInRange(fire.activeMin, def.x0 - 1)) return false;
  const t = fire.terrain;
  for (let c = fire.activeMin; c <= def.x0 - REFUGE.APPROACH; c++) if (!t.isWater(c) && fire.groundUnburned(c)) return false;
  return true;
}

export type RefugeOutcome = 'banked' | 'failed' | null;

/**
 * Advance one sheltering refuge. Returns the outcome if it resolved this step.
 * Banking (PM OQ1): nothing burning near it for CLEAR_TIME and either the approach is fully
 * burnt or the fire can no longer reach it (`fireHeld`); or the 90-s safety valve, whatever the
 * fire or fox are doing, unless it is too hot at that moment.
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
  const settled = r.clearT >= REFUGE.CLEAR_TIME && (approachBurnt(def, fire) || fireHeld(def, fire));
  // Safety valve: always resolve by SAFETY_VALVE. It used to require that the refuge had *never*
  // got too hot, so one brief close call left rabbits sheltering forever once the fire stopped
  // coming. Now only a refuge that is too hot right now waits (it fails within FAIL_TIME or banks as it cools).
  const valve = r.shelterT >= REFUGE.SAFETY_VALVE && r.exposure <= REFUGE.FAIL_EXPOSURE;
  if (settled || valve) {
    r.protected = isProtectedBy(def, backburns);
    r.state = 'banked';
    return 'banked';
  }
  return null;
}
