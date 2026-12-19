import { DIRECTOR, EMBER, LAYER } from '../config';
import { spawnDrift, type EmberState } from './embers';
import { KIND_WILD, type FireGrid } from './fire';
import type { Rng } from './rng';
import type { Terrain } from './terrain';

export interface DirectorState {
  wind: number;
  dryness: number;
  spotScale: number;
  lastFrontX: number;
  noFireT: number;
  rubberCooldown: number;
  driftT: number;
  rubberBands: number;
}

export function createDirector(startFrontX: number, rng: Rng): DirectorState {
  return {
    wind: DIRECTOR.WIND_START,
    dryness: 1,
    spotScale: 1,
    lastFrontX: startFrontX,
    noFireT: 0,
    rubberCooldown: 0,
    driftT: rng.range(EMBER.DRIFT_EVERY_MIN, EMBER.DRIFT_EVERY_MAX),
    rubberBands: 0,
  };
}

/** Escalation with distance: wind, dryness and crown spotting all rise. */
export function updatePressure(d: DirectorState, distance: number): void {
  d.wind = Math.min(DIRECTOR.WIND_MAX, DIRECTOR.WIND_START + distance * DIRECTOR.WIND_PER_M);
  d.dryness = Math.max(DIRECTOR.DRYNESS_MIN, 1 - distance * DIRECTOR.DRYNESS_PER_M);
  d.spotScale = Math.min(1, distance / DIRECTOR.SPOT_RAMP_M) * (1 + distance * DIRECTOR.SPOT_ESCALATION_PER_M);
}

/** Cap an ignition so it never lands right of `x0 − 40` of the leftmost sheltering refuge (PM OQ1). */
export function capIgnitionX(x: number, leftmostShelterX0: number | null): number {
  if (leftmostShelterX0 === null) return x;
  return Math.min(x, leftmostShelterX0 - 40);
}

function igniteColumn(fire: FireGrid, col: number): boolean {
  const a = fire.ignite(col, LAYER.GROUND, KIND_WILD);
  const b = fire.ignite(col, LAYER.SHRUB, KIND_WILD);
  const c = fire.ignite(col, LAYER.CANOPY, KIND_WILD);
  return a || b || c;
}

/** Nearest unburned ground at or left of `col`, else to the right but never past `maxCol`. */
function nearestFuel(fire: FireGrid, col: number, terrain: Terrain, maxCol: number): number | null {
  const left = fire.nearestFuelLeft(col, DIRECTOR.FUEL_SEARCH);
  if (left !== null) return left;
  for (let c = col + 1; c <= Math.min(col + DIRECTOR.FUEL_SEARCH, maxCol); c++) {
    if (!fire.inGrid(c)) return null;
    if (!terrain.isWater(c) && fire.groundUnburned(c)) return c;
  }
  return null;
}

export interface DirectorContext {
  foxX: number;
  fire: FireGrid;
  terrain: Terrain;
  embers: EmberState;
  rng: Rng;
  time: number;
  dt: number;
  leftmostShelterX0: number | null;
}

/** Rubber band, re-ignition and ember drifts. Call after the fire step. */
export function stepDirector(d: DirectorState, ctx: DirectorContext): void {
  const { fire, foxX, dt } = ctx;
  if (fire.burningCount > 0) {
    d.noFireT = 0;
    d.lastFrontX = fire.frontX;
  } else {
    d.noFireT += dt;
  }
  d.rubberCooldown = Math.max(0, d.rubberCooldown - dt);

  const frontX = fire.burningCount > 0 ? fire.frontX : d.lastFrontX;
  const maxCol = Math.floor(capIgnitionX(Infinity, ctx.leftmostShelterX0));
  const gap = foxX - frontX;
  if (d.rubberCooldown <= 0 && (gap > DIRECTOR.RUBBER_BAND_GAP || d.noFireT >= DIRECTOR.RUBBER_BAND_IDLE)) {
    const x = capIgnitionX(foxX - DIRECTOR.RUBBER_BAND_BEHIND, ctx.leftmostShelterX0);
    const col = nearestFuel(fire, Math.floor(x), ctx.terrain, maxCol);
    if (col !== null && igniteColumn(fire, col)) d.rubberBands++;
    d.rubberCooldown = DIRECTOR.RUBBER_BAND_COOLDOWN;
  } else if (d.noFireT >= DIRECTOR.REIGNITE_AFTER && d.rubberCooldown <= 0) {
    const x = capIgnitionX(d.lastFrontX + DIRECTOR.REIGNITE_AHEAD, ctx.leftmostShelterX0);
    const col = nearestFuel(fire, Math.floor(x), ctx.terrain, maxCol);
    if (col !== null) igniteColumn(fire, col);
    d.rubberCooldown = DIRECTOR.RUBBER_BAND_COOLDOWN;
  }

  d.driftT -= dt;
  if (d.driftT <= 0) {
    d.driftT = ctx.rng.range(EMBER.DRIFT_EVERY_MIN, EMBER.DRIFT_EVERY_MAX);
    spawnDrift(ctx.embers, foxX + ctx.rng.range(EMBER.DRIFT_AHEAD_MIN, EMBER.DRIFT_AHEAD_MAX), ctx.terrain, ctx.time);
  }
}
