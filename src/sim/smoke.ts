import { SMOKE } from '../config/rules/fire';
// FireGrid, not Hazard: smoke's bounded scan reads the column-intensity buffer directly.
import type { FireGrid } from './fire';
import type { WeatherEffect } from './weather';

/**
 * Visibility smoke (A11). Presentation only, apart from `fox.smoky` (stamina regen),
 * which `exposeFox` derives from it with `isSmoky`.
 */
export interface SmokeState {
  /** Smoothed fire smoke at the fox, 0..1 (drives `fox.smoky`). */
  value: number;
  /** What the renderers veil by: the fire smoke, floored by the weather's visibility haze (M5 mist), 0..1. */
  veil: number;
}

export function createSmoke(): SmokeState {
  return { value: 0, veil: 0 };
}

/**
 * Instant smoke at x, 0..1: burning intensity within SMOKE.RADIUS, weighted by distance and by
 * the wind carrying it from upwind (a lull lets it rise straight up; downwind fire barely counts).
 */
export function sampleSmoke(fire: FireGrid, x: number, wind: number): number {
  const lo = Math.max(fire.minCol, Math.floor(x - SMOKE.RADIUS));
  const hi = Math.min(fire.maxCol, Math.floor(x + SMOKE.RADIUS));
  const carry = Math.min(2, Math.abs(wind) / SMOKE.WIND_REF);
  let raw = 0;
  for (let c = lo; c <= hi; c++) {
    const I = fire.colIntensity[c - fire.minCol] ?? 0;
    if (I <= 0) continue;
    const d = c + 0.5 - x;
    const upwind = d * wind < 0;
    const k = d / SMOKE.FALLOFF;
    raw += (I * (upwind ? carry : SMOKE.DOWNWIND_W)) / (1 + k * k);
  }
  return 1 - Math.exp(-raw / SMOKE.SCALE);
}

/** Ease toward the instant sample with time constant SMOKE.TAU_S; returns the new fire smoke value. */
export function stepSmoke(s: SmokeState, fire: FireGrid, x: number, wind: number, weather: WeatherEffect, dt: number): number {
  const target = sampleSmoke(fire, x, wind);
  s.value += (target - s.value) * (1 - Math.exp(-dt / SMOKE.TAU_S));
  s.veil = Math.max(s.value, weather.visibility ?? 0);
  return s.value;
}

export function isSmoky(smoke: number): boolean {
  return smoke > SMOKE.SMOKY;
}
