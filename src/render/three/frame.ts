import type { Color } from 'three';
import type { ART, QUALITY } from '../../config';
import type { World } from '../../sim/world';
import type { Atmosphere } from '../shared/palette';
import type { WeatherVisual } from '../shared/weather';
import type { RenderFlags } from '../types';

export type TierCaps = (typeof QUALITY)['high' | 'medium' | 'low'];
export type ArtTier = (typeof ART.TIER)['high' | 'medium' | 'low'];

/** Everything a scene module needs for one frame. Mutated in place, never reallocated. */
export interface Frame {
  world: World;
  title: boolean;
  /** Render clock (s): advances while not paused. Drives animation. */
  time: number;
  dt: number;
  /** Sim interpolation factor 0..1. */
  alpha: number;
  /** Smoothed fire nearness 0..1. */
  n: number;
  atm: Atmosphere;
  flags: RenderFlags;
  caps: TierCaps;
  /** M3.5 art features for the tier (ART.TIER). */
  art: ArtTier;
  /** Content window (integer columns, inclusive) covering the main view and the inset. */
  c0: number;
  c1: number;
  /** Main-view visible range (m) at the strip. */
  viewL: number;
  viewR: number;
  /** Effective sim wind (base × shift): fire and embers. */
  wind: number;
  /** M4 A10/A11 weather visuals: sway/shear winds led by the warning, tuft lean, eased smoke (shared/weather). */
  weather: WeatherVisual;
  /** Rightmost burning x + 1, or null. */
  frontX: number | null;
  /** Ridge rows follow the camera height (parallax like the 2D backdrop). */
  camY: number;
  camX: number;
  /** Main camera distance to its target (m), aspect and tan(fov/2). */
  camDist: number;
  aspect: number;
  tanHalf: number;
  /** Linear-space atmosphere colours (Color objects reused). */
  colors: FrameColors;
}

export interface FrameColors {
  haze: Color;
  skyHorizon: Color;
  foliage: Color;
  trunk: Color;
  shrub: Color;
  grass: Color;
  groundBody: Color;
  water: Color;
}

/** Deterministic 0..1 hash of an integer pair (render-only; never feeds the sim). */
export function h01(a: number, b: number): number {
  let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** Where a point at world (x, z) lands on the z = 0 strip as seen from the main camera (m). */
export function stripX(f: Pick<Frame, 'camX' | 'camDist'>, x: number, z: number): number {
  return f.camX + ((x - f.camX) * f.camDist) / Math.max(1, f.camDist - z);
}

/** Foreground trunks never cover the fox: full width beyond CLEAR + RAMP (m on the strip), thinning to 0 inside CLEAR. */
export const FG_FOX_CLEAR = 7;
export const FG_FOX_RAMP = 6;
export function fgTrunkScale(sx: number, foxX: number): number {
  const d = Math.abs(sx - foxX) - FG_FOX_CLEAR;
  if (d <= 0) return 0;
  if (d >= FG_FOX_RAMP) return 1;
  const k = d / FG_FOX_RAMP;
  return k * k * (3 - 2 * k);
}

/** Half the visible width (m) at world depth z, with margin, for the current main camera. */
export function halfWidthAt(f: Pick<Frame, 'camDist' | 'aspect' | 'tanHalf'>, z: number, margin = 1.1): number {
  return (f.camDist + Math.max(0, -z)) * f.tanHalf * f.aspect * margin;
}
