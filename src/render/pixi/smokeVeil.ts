import { Graphics } from 'pixi.js';
import { FIRE_ART } from '../../config/look/fire';
import { smoothstep } from '../shared/palette';
import type { Camera } from './camera';
import { SMOKE_VEIL_2D } from '../../config/look/pixi/scene';

/** Bands in the short ramp from the clear zone to full haze (one Graphics, one draw call). */
const BANDS = 12;

/**
 * M4 A11 Pixi smoke veil (design spec §8): `HAZE` alpha += 0.45·s beyond fox + 14 m at s = 1 (the 3D
 * veil's clear zone; the near edge recedes to 70 m as the smoke thins). The 2D view is too narrow for the 3D far ramp. Sits in the playfield under the actors and refuges, so they stay crisp.
 */
export class SmokeVeil {
  readonly view = new Graphics();

  draw(cam: Camera, foxX: number, smoke: number): void {
    const g = this.view.clear();
    const k = SMOKE_VEIL_2D.MAX_ALPHA * smoke * smoothstep(0.15, 1, smoke);
    if (k < 0.005) return;
    const near = 70 + (14 - 70) * smoke;
    const far = near + SMOKE_VEIL_2D.RAMP_M;
    const color = FIRE_ART.SMOKE.top[1];
    for (let i = 0; i < BANDS; i++) {
      const x0 = cam.sx(foxX + near + ((far - near) * i) / BANDS);
      const x1 = Math.min(cam.w, cam.sx(foxX + near + ((far - near) * (i + 1)) / BANDS));
      if (x0 >= cam.w || x1 <= x0) continue;
      g.rect(x0, 0, x1 - x0, cam.h).fill({ color, alpha: k * ((i + 0.5) / BANDS) });
    }
    const xf = cam.sx(foxX + far);
    if (xf < cam.w) g.rect(Math.max(0, xf), 0, cam.w - Math.max(0, xf), cam.h).fill({ color, alpha: k });
  }
}
