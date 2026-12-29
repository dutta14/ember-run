import { Sprite, type Container } from 'pixi.js';
import { CELL_BURNING, type FireGrid } from '../../../sim/fire';
import { valueNoise1D } from '../../../sim/noise';
import type { Terrain } from '../../../sim/terrain';
import type { Camera } from '../camera';
import type { ViewFlags } from '../terrainView';
import type { Textures } from '../textures';
import type { CrownFlares } from './crownFlares';
import { visIntensity } from './intensity';
import { PALETTE } from '../../../config/look/palette';

const GLOW_SLOTS = 64;

/** One soft glow per four burning columns. */
export class Glows {
  private readonly glows: Sprite[] = [];
  private readonly glowEma = new Float32Array(GLOW_SLOTS);

  constructor(
    tex: Textures,
    layer: Container,
    private readonly flares: CrownFlares,
  ) {
    for (let i = 0; i < GLOW_SLOTS; i++) {
      const s = new Sprite(tex.softDisc);
      s.anchor.set(0.5);
      s.visible = false;
      s.tint = PALETTE.FIXED.burnTint;
      layer.addChild(s);
      this.glows.push(s);
    }
  }

  reset(): void {
    this.glowEma.fill(0);
    for (const g of this.glows) g.visible = false;
  }

  draw(cam: Camera, fire: FireGrid | null, terrain: Terrain, time: number, dt: number, flags: ViewFlags): void {
    let used = 0;
    if (fire) {
      const lo = Math.max(fire.activeMin, Math.floor(cam.left - 6));
      const hi = Math.min(fire.activeMax, Math.ceil(cam.right + 6));
      const start = Math.floor(lo / 4) * 4;
      for (let c0 = start; c0 <= hi && used < GLOW_SLOTS; c0 += 4) {
        let sum = 0;
        let count = 0;
        let top = -1;
        let crown = 0;
        for (let c = c0; c < c0 + 4; c++) {
          if (!fire.isBurning(c)) continue;
          for (let l = 0; l < 3; l++) {
            if (fire.cellState(c, l) !== CELL_BURNING) continue;
            const I = visIntensity(fire, c, l);
            sum += I;
            count++;
            if (l > top) top = l;
            if (l === 2) crown = Math.max(crown, I);
          }
        }
        const slot = (c0 >> 2) & (GLOW_SLOTS - 1);
        if (count === 0) {
          this.glowEma[slot] = 0;
          continue;
        }
        const mean = sum / count;
        let alpha = 0.25 + 0.2 * mean;
        if (flags.reducedFlash) {
          const prev = this.glowEma[slot] ?? 0;
          alpha = prev + (alpha - prev) * (1 - Math.exp(-dt / 0.4));
          this.glowEma[slot] = alpha;
        } else {
          alpha *= 0.85 + 0.15 * valueNoise1D(time * 9 + c0, 3);
        }
        const g = this.glows[used++];
        if (!g) break;
        const r = top === 2 ? 6 : top === 1 ? 4 : 3;
        const cx = c0 + 2;
        let cy = terrain.heightAt(cx) + (top === 2 ? 0.55 * (terrain.treeAtCol(c0 + 1)?.height ?? 6) : 0.6);
        if (top === 2) {
          alpha += 0.35 * crown;
          for (let c = c0; c < c0 + 4; c++) {
            const until = this.flares.until(c);
            if (until !== undefined && !flags.reducedFlash) {
              const k = 1 - (time - (until - 1.5)) / 0.15;
              if (k > 0) alpha += 0.25 * k * k;
            }
          }
          cy += 0.5;
        }
        g.visible = true;
        g.x = cam.sx(cx);
        g.y = cam.sy(cy);
        g.width = g.height = r * 2 * cam.ppm;
        g.alpha = Math.min(1, alpha);
      }
    }
    for (let i = used; i < GLOW_SLOTS; i++) {
      const g = this.glows[i];
      if (g) g.visible = false;
    }
  }
}
