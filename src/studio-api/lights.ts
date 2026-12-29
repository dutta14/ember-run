import { Color, type DirectionalLight, type HemisphereLight } from 'three';
import { LIGHTING_3D } from '../config/look/three/scene';
import { atmosphere, lerp3 } from '../render/shared/palette';
import { l3 } from '../render/three/colorMath';
import type { Frame } from '../render/three/frame';
import { HEMI_CAL, sunDir } from '../render/three/lighting';
import type { FogUniforms } from '../render/three/materials';
import { hazeW } from '../render/three/skyAnchor';
import type { QualityTier } from '../render/types';
import { STUDIO_STAGE as S } from './settings';

/**
 * Light presets (S1 decision 6) and quality tiers. Calm and fire-lit are the game's fire nearness at 0 and 1; rain is
 * the game's nearest weather inputs (smoke veil, wind, a wet coat); night is the calm light dimmed and cooled, marked
 * approximate until the game has a night. Hemisphere, sun, fog and exposure follow `SceneLighting.apply`; the grade
 * pass is not run (S1 decision 13).
 */

export type LightId = 'calm' | 'fire' | 'rain' | 'night';
export const LIGHT_IDS: readonly LightId[] = ['calm', 'fire', 'rain', 'night'];

export type Tier = QualityTier;
export const TIERS: readonly Tier[] = ['high', 'medium', 'low'];

export interface LightInfo {
  id: LightId;
  /** Not a light the game has (night). */
  approximate: boolean;
}

export function lights(): LightInfo[] {
  return LIGHT_IDS.map((id) => ({ id, approximate: id === 'night' }));
}

/** The game inputs a preset sets: fire nearness, smoke veil, wind and the fox's wetness (s of soak). */
export interface LightInputs {
  n: number;
  smoke: number;
  wind: number;
  soak: number;
}

export function lightInputs(id: LightId): LightInputs {
  if (id === 'fire') return { n: 1, smoke: 0, wind: 1, soak: 0 };
  if (id === 'rain') return { n: 0, smoke: S.rainSmoke, wind: S.rainWind, soak: S.rainSoak };
  return { n: 0, smoke: 0, wind: 1, soak: 0 };
}

/** The lights the stage owns. */
export interface LightRig {
  hemi: HemisphereLight;
  sun: DirectionalLight;
  fog: FogUniforms;
}

const NIGHT = new Color();

/** Sets the frame's nearness, weather and atmosphere, and the rig's lights and fog, for preset `id`; returns the exposure. */
export function applyLight(id: LightId, f: Frame, rig: LightRig): number {
  const { n, smoke, wind } = lightInputs(id);
  f.n = n;
  f.weather.smoke = smoke;
  f.weather.windVis = wind;
  f.weather.smokeWind = wind;
  atmosphere(n, f.look.ATMOS, f.atm);
  const F = f.look.FOG;
  const L = f.look.LIGHT;
  const { fog, hemi, sun } = rig;
  fog.uFogK.value = l3(F.k[0], F.k[1], F.k[2], n) + S.smokeFogK * smoke;
  fog.uFogMax.value = l3(F.max[0], F.max[1], F.max[2], n);
  fog.uFogH0.value = l3(F.h0[0], F.h0[1], F.h0[2], n);
  fog.uFogColor.value.setHex(lerp3(F.color[0], F.color[1], F.color[2], hazeW(n)));
  fog.uSmoke.value = smoke;
  fog.uFoxX.value = 0;
  hemi.color.setHex(lerp3(L.hemiSky[0], L.hemiSky[1], L.hemiSky[2], n));
  hemi.groundColor.setHex(lerp3(L.hemiGround[0], L.hemiGround[1], L.hemiGround[2], n));
  hemi.intensity = l3(L.hemiI[0], L.hemiI[1], L.hemiI[2], n) * HEMI_CAL;
  sun.color.setHex(lerp3(L.sun[0], L.sun[1], L.sun[2], n));
  sun.intensity = l3(L.sunI[0], L.sunI[1], L.sunI[2], n) * LIGHTING_3D.SUN_CAL;
  sun.position.copy(sunDir()).multiplyScalar(100).add(sun.target.position);
  let exposure = l3(L.exposure[0], L.exposure[1], L.exposure[2], n);
  if (id === 'night') {
    NIGHT.setHex(S.nightTint);
    hemi.color.multiply(NIGHT);
    sun.color.multiply(NIGHT);
    hemi.intensity *= S.nightHemi;
    sun.intensity *= S.nightSun;
    exposure *= S.nightExposure;
  }
  return exposure;
}
