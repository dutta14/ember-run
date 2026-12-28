import { FRAMING } from '../../config/look/framing';
import { RENDER } from '../../config/look/camera';
import { valueNoise1D } from '../../sim/noise';
import type { Terrain } from '../../sim/terrain';

/**
 * World ↔ screen mapping (design spec §A9). World y is up, screen y is down.
 * `x` is the world x drawn at the anchor column; `y` is the world height drawn at the baseline.
 */
export class Camera {
  w = 1;
  h = 1;
  ppm: number = RENDER.BASE_PX_PER_M;
  /** Pixels per metre at zoom 1 (the M1 scale); `ppm = basePpm × zoom`. */
  basePpm: number = RENDER.BASE_PX_PER_M;
  zoom = 1;
  /** 0 = calm, 1 = fully pulled back to frame the fire. */
  wide = 0;
  /** Calm fox anchor as a fraction of the width. */
  calmAnchor: number = RENDER.FOX_ANCHOR;
  calmZoom: number = FRAMING.ZOOM_CALM;
  uiScale = 1;
  actorScale: number = RENDER.ACTOR_SCALE;
  private baseActorScale: number = RENDER.ACTOR_SCALE;
  anchorPx = 0;
  baselinePx = 0;
  x = 0;
  y = 0;
  trauma = 0;
  shakeX = 0;
  shakeY = 0;
  private time = 0;

  resize(w: number, h: number): void {
    this.w = Math.max(1, w);
    this.h = Math.max(1, h);
    this.uiScale = Math.min(RENDER.SCALE_MAX, Math.max(RENDER.SCALE_MIN, this.h / RENDER.BASE_VIEW_H));
    this.basePpm = RENDER.BASE_PX_PER_M * this.uiScale;
    const small = this.h < RENDER.SMALL_VIEW_H;
    this.baseActorScale = small ? RENDER.ACTOR_SCALE_SMALL : RENDER.ACTOR_SCALE;
    this.calmZoom = small ? FRAMING.ZOOM_CALM_SMALL : FRAMING.ZOOM_CALM;
    this.calmAnchor = this.w / this.h < RENDER.NARROW_ASPECT ? RENDER.FOX_ANCHOR_NARROW : RENDER.FOX_ANCHOR;
    this.setFraming(this.zoom === 1 ? this.calmZoom : this.zoom, this.calmAnchor, this.wide);
  }

  /**
   * Apply a (smoothed) framing. Actors shrink less than the world when pulling back so
   * the fox and rabbits stay readable next to a big fire.
   */
  setFraming(zoom: number, anchor: number, wide: number): void {
    this.zoom = zoom;
    this.wide = wide;
    this.ppm = this.basePpm * zoom;
    this.actorScale = this.baseActorScale * Math.pow(this.calmZoom / zoom, 0.35);
    this.anchorPx = this.w * anchor;
    this.baselinePx = this.h * (FRAMING.BASELINE_CALM + (FRAMING.BASELINE_WIDE - FRAMING.BASELINE_CALM) * wide);
  }

  /** Configure a fixed view (used by the picture-in-picture inset). */
  setView(w: number, h: number, ppm: number, anchorPx: number, baselinePx: number, actorScale: number, uiScale: number): void {
    this.w = Math.max(1, w);
    this.h = Math.max(1, h);
    this.basePpm = ppm;
    this.zoom = 1;
    this.ppm = ppm;
    this.anchorPx = anchorPx;
    this.baselinePx = baselinePx;
    this.actorScale = actorScale;
    this.uiScale = uiScale;
  }

  sx(xm: number): number {
    return (xm - this.x) * this.ppm + this.anchorPx + this.shakeX;
  }

  sy(ym: number): number {
    return this.baselinePx - (ym - this.y) * this.ppm + this.shakeY;
  }

  /** World x at the left / right screen edge. */
  get left(): number {
    return this.x - this.anchorPx / this.ppm;
  }

  get right(): number {
    return this.x + (this.w - this.anchorPx) / this.ppm;
  }

  /** Mean terrain height around the fox so the camera follows the trend, not every bump. */
  static targetY(terrain: Terrain, foxX: number): number {
    return (
      (terrain.heightAt(foxX - 5) +
        terrain.heightAt(foxX) +
        terrain.heightAt(foxX + 5) +
        terrain.heightAt(foxX + 10) +
        terrain.heightAt(foxX + 15)) /
      5
    );
  }

  snap(x: number, y: number): void {
    this.x = x;
    this.y = y;
    this.trauma = 0;
  }

  follow(foxX: number, foxY: number, foxVx: number, terrain: Terrain, dt: number): void {
    const targetX = foxX + Math.min(4, Math.max(-2, 0.35 * foxVx));
    this.x += (targetX - this.x) * (1 - Math.exp(-dt / 0.18));
    const ty = Camera.targetY(terrain, foxX);
    this.y += (ty - this.y) * (1 - Math.exp(-dt / 0.35));
    // Top push: never let the fox rise above 20% of the viewport.
    const foxScreenY = this.baselinePx - (foxY + 1.2 - this.y) * this.ppm;
    const minY = this.h * 0.2;
    if (foxScreenY < minY) this.y += (minY - foxScreenY) / this.ppm;
  }

  addTrauma(v: number): void {
    this.trauma = Math.min(1, this.trauma + v);
  }

  updateShake(dt: number, enabled: boolean): void {
    this.time += dt;
    this.trauma = Math.max(0, this.trauma - 1.8 * dt);
    if (!enabled || this.trauma <= 0) {
      this.shakeX = this.shakeY = 0;
      return;
    }
    const amp = 4 * this.trauma * this.trauma;
    this.shakeX = amp * valueNoise1D(this.time * 22, 11);
    this.shakeY = amp * valueNoise1D(this.time * 22, 29);
  }
}
