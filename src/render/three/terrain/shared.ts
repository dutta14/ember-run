import { Color } from 'three';
import { PINE_PRESENTATION } from '../../../biomes/pine/presentation';
import type { BiomePresentation } from '../../../biomes/presentation';
import { TERRAIN_SHARED_3D } from '../../../config/look/three/terrain';
import { PALETTE } from '../../../config/look/palette';
import { liveColor } from '../liveColor';

/** Max columns the ground grid covers (1 m each). */
export const GRID_COLS = 440;

/** Sideways drift of the stream channels with depth so the back floor doesn't look extruded. */
export function meander(z: number): number {
  if (z >= -3) return 0;
  return 2.5 * Math.sin(z * 0.07 + 0.4) * Math.min(1, (-z - 3) / 12);
}

/** Rolling hills on the back floor, growing with depth. */
function hills(x: number, z: number): number {
  const d = -z - 3;
  if (d <= 0) return 0;
  return (Math.sin(x * 0.045 + z * 0.11) * 1.4 + Math.sin(x * 0.013 - z * 0.05) * 2.6 + 0.8) * Math.min(1, d / 40);
}

/** Height offset of the floor at depth z relative to the sim height at the (meandered) column. */
export function floorOffset(x: number, z: number): number {
  if (z > 3) return -(z - 3) / 17;
  if (z >= -3) return 0;
  return 0.04 * (-z - 3) + hills(x, z);
}

export interface HeightSource {
  heightAt(x: number): number;
}

/**
 * The sim's base height (before streams are carved): defined everywhere, where `heightAt` clamps past the generated
 * edge. Under a rock's span and apron the two agree (the sim keeps a rock's columns at the base height), so built-once
 * meshes such as the outcrop read this one (M9.98 review).
 */
export interface BaseHeightSource {
  baseHeight(x: number): number;
}

/** World height of the 3D floor at (x, z). */
export function floorY(t: HeightSource, x: number, z: number): number {
  return t.heightAt(x - meander(z)) + floorOffset(x, z);
}

/** A stream span the ground and water both follow (sim x, water surface height). */
export interface StreamSpan {
  x0: number;
  x1: number;
  waterY: number;
}

/** A number as a GLSL float literal (config values inlined into shader source). */
export const glf = (n: number): string => (Number.isInteger(n) ? `${n}.0` : `${n}`);

// Colours and trample constants shared by the ground and the understorey. The biome ones start as pine and follow the frame's look.
export const C_CHAR = liveColor(() => PALETTE.FIXED.charcoal);
export const C_EMBER = liveColor(() => TERRAIN_SHARED_3D.C_EMBER);
export const C_MEADOW = new Color(PINE_PRESENTATION.GROUND.meadow);
export const C_PATCH = new Color(PINE_PRESENTATION.GROUND.patch);
// M4 A1 trample (design spec §1): darker, flattened brown, never ash-light.
export const C_TRAMPLE = new Color(PINE_PRESENTATION.GROUND.litter[0]);

/** Per frame, before the ground and understorey read them: the biome's meadow, patch and trample colours (same objects). */
export function setGroundLook(g: BiomePresentation['GROUND']): void {
  C_MEADOW.setHex(g.meadow);
  C_PATCH.setHex(g.patch);
  C_TRAMPLE.setHex(g.litter[0]);
}

export const TRAMPLE_TILT = 55 * (Math.PI / 180);
/** Trampled path weight by depth: the gameplay strip the deer run along, fading off to either side. */
export const trampleK = (z: number): number => Math.min(1, Math.max(0, (2.4 - Math.abs(z + 0.6)) / 1.2));
