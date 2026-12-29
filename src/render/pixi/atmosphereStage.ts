import { BIOME_PRESENTATION, mixPresentation, type BiomePresentation } from '../../biomes/presentation';
import { BiomeSampler } from '../../biomes/sampler';
import { PINE_ONLY } from '../../biomes/schedule';
import { RENDER } from '../../config/look/camera';
import type { World } from '../../sim/world';
import { atmosphere, nearnessFromGap, type Atmosphere } from '../shared/palette';
import { applyWeather, createWeatherVisual, type WeatherVisual } from '../shared/weather';
import type { Camera } from './camera';
import type { SceneViews } from './sceneGraph';
import type { ViewFlags } from './terrainView';

/** Everything behind the playfield: how near the fire feels, the biome's look, the sky, the ridges and the back haze. */
export class AtmosphereStage {
  /** Smoothed fire nearness 0..1. */
  n = 0;
  /** Presentation sampler over `world.biomes` (rebuilt only for a new schedule) and the look it gave last frame (§4.3). */
  private biomes = new BiomeSampler(PINE_ONLY, BIOME_PRESENTATION, mixPresentation);
  look: BiomePresentation = this.biomes.def(0);
  readonly atm: Atmosphere = atmosphere(0, this.look.ATMOS);
  /** M4 A10/A11: led sway wind and eased smoke (shared with 3D). */
  readonly weather: WeatherVisual = createWeatherVisual();
  private lastN = -1;
  private lastT = -1;
  private titleDrift = 0;

  constructor(private readonly v: SceneViews) {}

  reset(): void {
    this.n = 0;
    this.lastN = -1;
  }

  update(world: World, title: boolean, cam: Camera, dt: number, flags: ViewFlags): void {
    const { tex, sky, parallax, hazeBack } = this.v;
    if (title) this.titleDrift += flags.reducedMotion ? 0 : dt * 0.6;
    const nRaw = title ? 0 : nearnessFromGap(world.fox.x - (world.fire.burningCount > 0 ? world.fire.frontX + 1 : world.director.lastFrontX), RENDER.NEARNESS_RANGE);
    this.n += (nRaw - this.n) * (1 - Math.exp(-dt / RENDER.NEARNESS_TAU));
    if (title) this.n = 0;
    const n = this.n;
    if (this.biomes.schedule !== world.biomes) this.biomes = new BiomeSampler(world.biomes, BIOME_PRESENTATION, mixPresentation);
    const look = this.biomes.at(world.fox.x);
    const atm = this.atm;
    // A new biome or a moving blend repaints like a nearness change (the mix scratch is the same object across a blend).
    const t = this.biomes.blend.t;
    if (Math.abs(n - this.lastN) > 0.002 || look !== this.look || Math.abs(t - this.lastT) > 0.002) {
      this.look = look;
      this.lastT = t;
      atmosphere(n, look.ATMOS, atm);
      tex.paintSky(atm.skyTop, atm.skyMid, atm.skyHorizon);
      this.lastN = n;
    }
    const w = cam.w;
    const h = cam.h;
    sky.width = w;
    sky.height = h;
    parallax.update(cam.x + this.titleDrift, cam.y, w, h, cam.uiScale, cam.basePpm, atm.layers, flags.reducedMotion);
    hazeBack.clear().rect(0, 0, w, h).fill({ color: atm.haze, alpha: atm.hazeBackAlpha });

    if (title) Object.assign(this.weather, createWeatherVisual());
    else applyWeather(this.weather, world.weather, world.director.wind, world.smoke.veil, dt, flags.reducedFlash);
  }
}
