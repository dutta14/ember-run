import { DisplacementFilter, Rectangle } from 'pixi.js';
import { FEEL } from '../../config/ui/feel';
import { FIRE_FX } from '../../config/look/fire';
import type { FireGrid } from '../../sim/fire';
import type { Terrain } from '../../sim/terrain';
import type { Atmosphere } from '../shared/palette';
import type { Camera } from './camera';
import type { SceneViews } from './sceneGraph';
import type { ViewFlags } from './terrainView';

/** Screen-space effects: heat shimmer, front haze, and the vignette with its near-miss pulse. */
export class ScreenFx {
  private readonly shimmer: DisplacementFilter;
  private readonly shimmerArea = new Rectangle();
  private shimmerT = 0;
  /** M3 2D cheap juice: near-miss vignette pulse. */
  private nearT0 = -99;
  private nearPeak = 0;

  constructor(private readonly v: SceneViews) {
    this.shimmer = new DisplacementFilter({ sprite: v.shimmerMap, scale: 0 });
  }

  reset(): void {
    this.nearT0 = -99;
  }

  /** A near miss: pulse the vignette from view time `time`. */
  nearMiss(strength: number, time: number): void {
    this.nearT0 = time;
    this.nearPeak = Math.min(1, strength);
  }

  /**
   * Heat shimmer: a displacement map sprite laid over the band around the fire front.
   * The map is neutral at its edges (clamped), so nothing outside the band moves;
   * the filter area is the whole screen so nothing is clipped. Off under reduced motion.
   */
  updateShimmer(cam: Camera, fire: FireGrid | null, terrain: Terrain, dt: number, flags: ViewFlags): void {
    const playfield = this.v.playfield;
    const on = fire !== null && fire.burningCount > 0 && !flags.reducedMotion;
    const x0 = on && fire ? cam.sx(fire.frontX + 1 - FIRE_FX.SHIMMER_BEHIND) : 0;
    const x1 = on && fire ? cam.sx(fire.frontX + 1 + FIRE_FX.SHIMMER_AHEAD) : 0;
    if (!on || !fire || x1 < 0 || x0 > cam.w) {
      playfield.filters = null;
      return;
    }
    const gy = cam.sy(terrain.heightAt(fire.frontX));
    const top = gy - 16 * cam.ppm;
    this.shimmerT += dt;
    const t = this.shimmerT;
    const sp = this.v.shimmerMap;
    sp.x = x0;
    sp.y = top - Math.sin(t * 1.7) * 6;
    sp.width = x1 - x0;
    sp.height = gy + 2 * cam.ppm - top;
    const k = FIRE_FX.SHIMMER_PX * cam.uiScale;
    this.shimmer.scale.x = k * 0.6 * Math.sin(t * 6.1);
    this.shimmer.scale.y = k * (0.55 + 0.45 * Math.sin(t * 4.3 + 1));
    const a = this.shimmerArea;
    a.x = 0;
    a.y = 0;
    a.width = cam.w;
    a.height = cam.h;
    playfield.filterArea = a;
    // `filters` is undefined until first set (a 2D view created mid-run, fire already on screen).
    if (!playfield.filters?.length) playfield.filters = [this.shimmer];
  }

  updateHaze(cam: Camera, atm: Atmosphere, time: number, flags: ViewFlags): void {
    const { hazeLow, vignette } = this.v;
    const w = cam.w;
    const h = cam.h;
    hazeLow.tint = atm.haze;
    hazeLow.x = 0;
    hazeLow.y = 0;
    hazeLow.width = w;
    hazeLow.height = h;
    hazeLow.alpha = atm.hazeFrontAlpha;
    // Vignette centred at 60% x / 50% y; oversize so edges stay covered.
    const vs = Math.max(w, h) * 1.5;
    vignette.width = vs;
    vignette.height = vs;
    vignette.x = w * 0.6 - vs * 0.6;
    vignette.y = h * 0.5 - vs * 0.5;
    const na = time - this.nearT0;
    const peak = flags.reducedFlash ? FEEL.VIGNETTE_PEAK_RF : FEEL.VIGNETTE_PEAK;
    const near = na < 0 || na > 0.7 ? 0 : peak * this.nearPeak * (na < 0.08 ? na / 0.08 : 1 - (na - 0.08) / 0.62);
    vignette.alpha = Math.min(1, atm.vignetteAlpha + near);
  }
}
