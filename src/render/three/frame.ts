import { Color } from 'three';
import { BIOME_PRESENTATION, mixPresentation, type BiomePresentation } from '../../biomes/presentation';
import { BiomeSampler } from '../../biomes/sampler';
import { PINE_ONLY } from '../../biomes/schedule';
import { SKY_ART } from '../../config/look/sky';
import { QUALITY } from '../../config/look/quality';
import { RENDER, RENDER3D } from '../../config/look/camera';
import type { World } from '../../sim/world';
import { atmosphere, type Atmosphere } from '../shared/palette';
import { applyWeather, createWeatherVisual, type WeatherVisual } from '../shared/weather';
import { nearness3d } from '../shared/view3d';
import type { QualityTier, RenderFlags } from '../types';
import type { CameraRig } from './rig';
import { FRAME_3D } from '../../config/look/three/scene';

export type TierCaps = (typeof QUALITY)['high' | 'medium' | 'low'];
const TIERS: readonly QualityTier[] = ['high', 'medium', 'low'];

/** The tier whose caps these are (M9.98: per-placement procedural detail and per-tier effect counts). */
export function tierOfCaps(caps: TierCaps): QualityTier {
  return TIERS.find((t) => QUALITY[t] === caps) ?? 'high';
}
export type ArtTier = (typeof SKY_ART.TIER)['high' | 'medium' | 'low'];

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
  /** The biome look at the fox's x (§4.3): a registry entry, or the sampler's mix scratch in a transition. Valid for this frame only. */
  look: BiomePresentation;
  /** Presentation sampler over `world.biomes`; rebuilt only when a run brings a different schedule. Placed items pick with `blendAt` + `pickSide`. */
  biomes: BiomeSampler<BiomePresentation>;
  atm: Atmosphere;
  flags: RenderFlags;
  caps: TierCaps;
  /** M3.5 art features for the tier (SKY_ART.TIER). */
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
  /** Ridge rows follow the camera height (parallax). */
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

export function fgTrunkScale(sx: number, foxX: number): number {
  const d = Math.abs(sx - foxX) - FRAME_3D.FG_FOX_CLEAR;
  if (d <= 0) return 0;
  if (d >= FRAME_3D.FG_FOX_RAMP) return 1;
  const k = d / FRAME_3D.FG_FOX_RAMP;
  return k * k * (3 - 2 * k);
}

/** Half the visible width (m) at world depth z, with margin, for the current main camera. */
export function halfWidthAt(f: Pick<Frame, 'camDist' | 'aspect' | 'tanHalf'>, z: number, margin = 1.1): number {
  return (f.camDist + Math.max(0, -z)) * f.tanHalf * f.aspect * margin;
}

/** The one `Frame` the renderer fills each frame (`world` is set by the first `fillFrame`). */
export function createFrame(tier: QualityTier, flags: RenderFlags): Frame {
  const c = (): Color => new Color();
  const biomes = new BiomeSampler(PINE_ONLY, BIOME_PRESENTATION, mixPresentation);
  const look = biomes.def(0);
  return {
    world: null as unknown as World,
    title: true,
    time: 0,
    dt: 0,
    alpha: 1,
    n: 0,
    look,
    biomes,
    atm: atmosphere(0, look.ATMOS),
    flags,
    caps: QUALITY[tier],
    art: SKY_ART.TIER[tier],
    c0: 0,
    c1: 1,
    viewL: 0,
    viewR: 1,
    wind: 1,
    weather: createWeatherVisual(),
    frontX: null,
    camY: 0,
    camX: 0,
    camDist: 30,
    aspect: 1,
    tanHalf: Math.tan((RENDER3D.FOV * Math.PI) / 360),
    colors: { haze: c(), skyHorizon: c(), foliage: c(), trunk: c(), shrub: c(), grass: c(), groundBody: c(), water: c() },
  };
}

type RigView = Pick<CameraRig, 'camX' | 'camY' | 'dist' | 'aspect' | 'left' | 'right'>;

/** Per frame: nearness smoothing (`f.n`), the biome look, atmosphere, weather and the main camera fields. The content window comes later (inset pick). */
export function fillFrame(f: Frame, world: World, title: boolean, time: number, dt: number, alpha: number, frontX: number | null, rig: RigView): void {
  const fire = world.fire;
  const nRaw = title ? 0 : nearness3d(world.fox.x - (fire.burningCount > 0 ? fire.frontX + 1 : world.director.lastFrontX));
  f.n += (nRaw - f.n) * (1 - Math.exp(-dt / RENDER.NEARNESS_TAU));
  if (title) f.n = 0;
  if (f.biomes.schedule !== world.biomes) f.biomes = new BiomeSampler(world.biomes, BIOME_PRESENTATION, mixPresentation);
  f.look = f.biomes.at(world.fox.x);
  atmosphere(f.n, f.look.ATMOS, f.atm);
  f.world = world;
  f.title = title;
  f.time = time;
  f.dt = dt;
  f.alpha = alpha;
  f.wind = title ? 1 : world.wind;
  if (title) Object.assign(f.weather, createWeatherVisual());
  else applyWeather(f.weather, world.weather, world.director.wind, world.smoke.veil, dt, f.flags.reducedFlash);
  f.frontX = frontX;
  f.camX = rig.camX;
  f.camY = rig.camY;
  f.camDist = rig.dist;
  f.aspect = rig.aspect;
  f.viewL = rig.left;
  f.viewR = rig.right;
}
