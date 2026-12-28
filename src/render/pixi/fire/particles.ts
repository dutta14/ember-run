import { Sprite, type Container, type Texture } from 'pixi.js';
import { valueNoise1D } from '../../../sim/noise';
import { FLAME_LUT_ALPHA, FLAME_LUT_COLOR, FLAME_LUT_SCALE, LUT_SIZE, mix } from '../../shared/palette';
import type { Camera } from '../camera';
import type { ViewFlags } from '../terrainView';
import { PALETTE } from '../../../config/look/palette';
import { PARTICLES_2D } from '../../../config/look/pixi/fire';

export const enum PKind {
  Flame = 0,
  Spark = 1,
  Smoke = 2,
  Smolder = 3,
  Arc = 4,
  Wall = 5,
  Flash = 6,
}

export interface Particle {
  sprite: Sprite;
  active: boolean;
  kind: PKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  size0: number;
  size1: number;
  seed: number;
  /** Arc: start/end and peak for the spot-fire parabola. */
  ax: number;
  ay: number;
  bx: number;
  by: number;
  color: number;
}

/** Fixed-size sprite pool. Spawns are refused when full (no recycling — avoids popping). */
export class Pool {
  readonly items: Particle[] = [];
  alive = 0;

  constructor(
    readonly container: Container,
    texture: Texture,
    readonly cap: number,
    anchorY: number,
  ) {
    for (let i = 0; i < cap; i++) {
      const s = new Sprite(texture);
      s.anchor.set(0.5, anchorY);
      s.visible = false;
      container.addChild(s);
      this.items.push({ sprite: s, active: false, kind: PKind.Flame, x: 0, y: 0, vx: 0, vy: 0, age: 0, life: 1, size0: 1, size1: 1, seed: 0, ax: 0, ay: 0, bx: 0, by: 0, color: 0xffffff });
    }
  }

  spawn(limit: number): Particle | null {
    if (this.alive >= Math.min(limit, this.cap)) return null;
    for (const p of this.items) {
      if (!p.active) {
        p.active = true;
        p.age = 0;
        p.sprite.visible = true;
        this.alive++;
        return p;
      }
    }
    return null;
  }

  kill(p: Particle): void {
    p.active = false;
    p.sprite.visible = false;
    this.alive--;
  }

  clear(): void {
    for (const p of this.items) if (p.active) this.kill(p);
  }
}

export const rnd = Math.random;
export const range = (a: number, b: number): number => a + (b - a) * rnd();

/** Reduced motion halves every particle cap. */
export const capFor = (cap: number, flags: ViewFlags): number => (flags.reducedMotion ? cap >> 1 : cap);

/** Age, move, fade and colour every live particle of a pool, and place its sprite. */
export function stepPool(pool: Pool, cam: Camera, dt: number, flags: ViewFlags): void {
  if (pool.alive === 0) return;
  const ppm = cam.ppm;
  for (const p of pool.items) {
    if (!p.active) continue;
    p.age += dt;
    const t = p.age / p.life;
    if (t >= 1) {
      pool.kill(p);
      continue;
    }
    const s = p.sprite;
    switch (p.kind) {
      case PKind.Flame: {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        const li = Math.min(LUT_SIZE - 1, (t * (LUT_SIZE - 1)) | 0);
        const flick = flags.reducedFlash ? 1 : 0.85 + 0.15 * valueNoise1D(p.seed + p.age * 10, 7);
        const xs = flags.reducedFlash ? 1 : 0.9 + 0.1 * valueNoise1D(p.seed + p.age * 10, 13);
        const size = p.size0 * (FLAME_LUT_SCALE[li] ?? 1) * ppm;
        s.tint = FLAME_LUT_COLOR[li] ?? 0xffffff;
        s.alpha = (FLAME_LUT_ALPHA[li] ?? 0) * flick;
        s.width = size * 0.5 * xs;
        s.height = size;
        break;
      }
      case PKind.Wall: {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        const li = Math.min(LUT_SIZE - 1, (t * (LUT_SIZE - 1)) | 0);
        const flick = flags.reducedFlash ? 1 : 0.8 + 0.2 * valueNoise1D(p.seed + p.age * 6, 5);
        const size = p.size0 * (0.75 + 0.45 * Math.sin(Math.min(1, t * 1.6) * Math.PI * 0.5)) * ppm;
        s.tint = mix(FLAME_LUT_COLOR[li] ?? 0xffffff, PARTICLES_2D.WALL_DARK, 0.3 + 0.4 * t);
        s.alpha = 0.55 * (t < 0.15 ? t / 0.15 : 1 - (t - 0.15) / 0.85) * flick;
        s.width = size * 0.42;
        s.height = size;
        break;
      }
      case PKind.Flash: {
        const a = flags.reducedFlash ? 0.35 : 0.8;
        s.alpha = a * (t < 0.1 ? t / 0.1 : 1 - (t - 0.1) / 0.9);
        s.width = s.height = p.size0 * ppm * (0.6 + 0.4 * t);
        break;
      }
      case PKind.Spark: {
        p.x += (p.vx + 0.4 * Math.sin(p.age * 6 * Math.PI + p.seed)) * dt;
        p.y += p.vy * dt;
        s.tint = mix(PALETTE.FIXED.spark0, PALETTE.FIXED.spark1, t);
        const a = t < 0.6 ? 1 : 1 - (t - 0.6) / 0.4;
        s.alpha = flags.reducedFlash ? a * 0.7 : a;
        const px = Math.max(3, p.size0 * ppm * 2.4);
        s.width = s.height = px;
        break;
      }
      case PKind.Smoke:
      case PKind.Smolder: {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        const maxA = p.kind === PKind.Smolder ? 0.25 : 0.42;
        s.alpha = maxA * (t < 0.2 ? t / 0.2 : 1 - (t - 0.2) / 0.8);
        const size = (p.size0 + (p.size1 - p.size0) * t) * ppm;
        s.width = s.height = size;
        break;
      }
      case PKind.Arc: {
        p.x = p.ax + (p.bx - p.ax) * t;
        const peak = Math.max(p.ay, p.by) + 4;
        p.y = (1 - t) * (1 - t) * p.ay + 2 * (1 - t) * t * peak + t * t * p.by;
        s.alpha = flags.reducedFlash ? 0.7 : 1;
        s.width = s.height = Math.max(9, p.size0 * ppm * 3);
        break;
      }
    }
    s.x = cam.sx(p.x);
    s.y = cam.sy(p.y);
  }
}
