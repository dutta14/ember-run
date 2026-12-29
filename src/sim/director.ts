import { REFUGE } from '../config/rules/animals';
import { LAYER } from '../config/rules/engine';
import { DIRECTOR, FIRE } from '../config/rules/fire';
import { EMBER } from '../config/rules/fox';
import { spawnDrift, type EmberState } from './embers';
// FireGrid, not Hazard: the director ignites the wildfire and reads its window.
import { KIND_WILD, type FireGrid } from './fire';
import type { Rng } from '../kernel/rng';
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

/** Escalation with distance: wind, dryness and crown spotting all rise. `windMult`: the biome's `wind.MULT` at the fox. */
export function updatePressure(d: DirectorState, distance: number, windMult: number): void {
  d.wind = Math.min(DIRECTOR.WIND_MAX, DIRECTOR.WIND_START + distance * DIRECTOR.WIND_PER_M) * windMult;
  d.dryness = Math.max(DIRECTOR.DRYNESS_MIN, 1 - distance * DIRECTOR.DRYNESS_PER_M);
  d.spotScale = Math.min(1, distance / DIRECTOR.SPOT_RAMP_M) * (1 + distance * DIRECTOR.SPOT_ESCALATION_PER_M);
}

/** Cap an ignition so it never lands right of `x0 − 40` (the approach) of the leftmost sheltering refuge (PM OQ1). */
export function capIgnitionX(x: number, leftmostShelterX0: number | null): number {
  if (leftmostShelterX0 === null) return x;
  return Math.min(x, leftmostShelterX0 - REFUGE.APPROACH);
}

function igniteColumn(fire: FireGrid, col: number): boolean {
  const a = fire.ignite(col, LAYER.GROUND, KIND_WILD);
  const b = fire.ignite(col, LAYER.SHRUB, KIND_WILD);
  const c = fire.ignite(col, LAYER.CANOPY, KIND_WILD);
  return a || b || c;
}

function hasFuel(fire: FireGrid, terrain: Terrain, c: number): boolean {
  return !terrain.isWater(c) && fire.groundUnburned(c);
}

/**
 * Unburned ground to ignite near `col`, never right of `maxCol` and never left of the simulated
 * window (an ignition there would never be stepped). Nearest within FUEL_SEARCH to the left, then
 * to the right; failing that, anywhere right up to `maxCol`, then anywhere left in the window.
 * Searching the whole window keeps the fire from staying extinct behind a burnt band.
 */
function nearestFuel(fire: FireGrid, col: number, terrain: Terrain, maxCol: number): number | null {
  const lo = fire.activeMin;
  const start = Math.min(col, maxCol);
  for (let c = start; c >= Math.max(lo, start - DIRECTOR.FUEL_SEARCH); c--) if (hasFuel(fire, terrain, c)) return c;
  for (let c = start + 1; c <= maxCol && fire.inGrid(c); c++) if (hasFuel(fire, terrain, c)) return c;
  for (let c = start - DIRECTOR.FUEL_SEARCH - 1; c >= lo; c--) if (hasFuel(fire, terrain, c)) return c;
  return null;
}

interface DirectorContext {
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
  // Never ignite inside a sheltering refuge's approach, nor ahead of the fox.
  const maxCol = Math.floor(capIgnitionX(foxX - FIRE.SPOT_BEHIND_FOX, ctx.leftmostShelterX0));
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
