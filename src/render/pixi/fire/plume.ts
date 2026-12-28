import { Sprite, type Container } from 'pixi.js';
import { FIRE_FX } from '../../../config/look/fire';
import type { FireGrid } from '../../../sim/fire';
import { valueNoise1D } from '../../../sim/noise';
import type { Terrain } from '../../../sim/terrain';
import { mix } from '../../shared/palette';
import type { Camera } from '../camera';
import type { ViewFlags } from '../terrainView';
import type { Textures } from '../textures';
import { PALETTE } from '../../../config/look/palette';

export const PLUME_LIT = 0xb2603a;
export const PLUME_DARK = 0x2a2124;
export const PLUME_TOP = 0x5a4d4e;

interface PlumePuff {
  sprite: Sprite;
  phase: number;
  seed: number;
}

/** The smoke column over the fire front, seen from far away (main view only). */
export class Plume {
  private readonly puffs: PlumePuff[] = [];
  private readonly base: Sprite;
  private x = Number.NaN;

  constructor(
    tex: Textures,
    layer: Container,
    private readonly spectacle: boolean,
  ) {
    // Plume: a lit base glow, then big puffs cycling up a wind-bent column.
    this.base = new Sprite(tex.softDisc);
    this.base.anchor.set(0.5);
    this.base.tint = PALETTE.FIXED.frontGlow;
    this.base.blendMode = 'add';
    this.base.visible = false;
    if (spectacle) {
      for (let i = 0; i < FIRE_FX.PLUME_PUFFS; i++) {
        const sp = new Sprite(tex.smokePuff);
        sp.anchor.set(0.5);
        sp.visible = false;
        layer.addChild(sp);
        this.puffs.push({ sprite: sp, phase: i / FIRE_FX.PLUME_PUFFS, seed: i * 37.7 });
      }
    }
    layer.addChild(this.base);
  }

  reset(): void {
    this.x = Number.NaN;
  }

  /**
   * The towering smoke column: puffs cycle up a wind-bent path from the fire front. It is
   * drawn at a "far" scale (fixed px/m) and, when the front is off screen, anchored just
   * past the left edge so its upper body leans into view from far away.
   */
  draw(cam: Camera, fire: FireGrid | null, terrain: Terrain, wind: number, time: number, dt: number, flags: ViewFlags): void {
    const on = this.spectacle && fire !== null && fire.burningCount > 0;
    if (!on || !fire) {
      for (const p of this.puffs) p.sprite.visible = false;
      this.base.visible = false;
      return;
    }
    const target = fire.frontX - 4;
    this.x = Number.isNaN(this.x) ? target : this.x + (target - this.x) * (1 - Math.exp(-dt / 1.5));
    const pp = cam.basePpm * 0.55;
    const gy = terrain.heightAt(this.x);
    const rawX = cam.sx(this.x);
    const bx = Math.max(rawX, -0.18 * cam.w);
    const by = cam.sy(gy);
    const lean = 0.9 + 0.12 * Math.max(0, wind);
    const H = FIRE_FX.PLUME_HEIGHT;
    const rise = (FIRE_FX.PLUME_RISE / H) * (flags.reducedMotion ? 0.5 : 1);
    const n = this.puffs.length;
    for (let i = 0; i < n; i++) {
      const p = this.puffs[i];
      if (!p) continue;
      p.phase = (p.phase + rise * dt) % 1;
      const u = p.phase;
      const wob = valueNoise1D(p.seed + time * 0.25, 3) * (2 + 6 * u);
      const x = bx + (u * H * lean + wob) * pp;
      const y = by - Math.pow(u, 0.85) * H * pp;
      const size = (7 + 20 * u) * pp * (0.9 + 0.2 * valueNoise1D(p.seed, 9));
      const sp = p.sprite;
      sp.visible = true;
      sp.x = x;
      sp.y = y;
      sp.width = sp.height = size;
      sp.rotation = p.seed + time * 0.05 * (i % 2 === 0 ? 1 : -1);
      sp.tint = u < 0.22 ? mix(PLUME_LIT, PLUME_DARK, u / 0.22) : mix(PLUME_DARK, PLUME_TOP, (u - 0.22) / 0.78);
      sp.alpha = 0.95 * Math.min(1, u / 0.08) * Math.min(1, (1 - u) / 0.3);
    }
    const base = this.base;
    base.visible = true;
    base.x = bx + 4 * pp;
    base.y = by - 8 * pp;
    base.width = 34 * pp;
    base.height = 26 * pp;
    base.alpha = flags.reducedFlash ? 0.35 : 0.45 + 0.08 * Math.sin(time * 2.1);
  }
}
