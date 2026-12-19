import { Container, Sprite, type Texture } from 'pixi.js';
import { LAYER } from '../config';
import { CELL_BURNING, KIND_BACKBURN, type FireGrid } from '../sim/fire';
import { valueNoise1D } from '../sim/noise';
import type { Terrain } from '../sim/terrain';
import type { Camera } from './camera';
import { FIXED, FLAME_LUT_ALPHA, FLAME_LUT_COLOR, FLAME_LUT_SCALE, LUT_SIZE, mix } from './palette';
import type { Textures } from './textures';
import type { ViewFlags } from './terrainView';

const enum PKind {
  Flame = 0,
  Spark = 1,
  Smoke = 2,
  Smolder = 3,
  Arc = 4,
}

interface Particle {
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
class Pool {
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

const rnd = Math.random;
const range = (a: number, b: number): number => a + (b - a) * rnd();

/** Visual intensity for a burning cell: bright on ignition, fading as fuel runs out. Backburns burn smaller. */
function visIntensity(fire: FireGrid, col: number, layer: number): number {
  const f0 = fire.cellFuel0(col, layer);
  if (f0 <= 0) return 0;
  const frac = fire.cellFuel(col, layer) / f0;
  const v = Math.min(1, (0.35 + 0.65 * Math.sqrt(frac)) * (0.6 + 0.4 * Math.min(1, f0)));
  return fire.cellKind(col, layer) === KIND_BACKBURN ? v * 0.6 : v;
}

const GLOW_SLOTS = 64;

export interface FireViewOptions {
  onCrownFlare(x: number): void;
}

/** Flames, sparks, smoke, glow clusters, spot-fire arcs and the screen-space front glow. */
export class FireView {
  readonly glowLayer = new Container();
  readonly flameLayer = new Container();
  readonly smokeLayer = new Container();
  readonly frontGlow = new Container();

  private readonly flames: Pool;
  private readonly sparks: Pool;
  private readonly smoke: Pool;
  private readonly arcs: Pool;
  private readonly glows: Sprite[] = [];
  private readonly glowEma = new Float32Array(GLOW_SLOTS);
  private readonly front: Sprite;
  private readonly frontCore: Sprite;
  private readonly wall: Sprite;
  private readonly flareUntil = new Map<number, number>();
  private lastFireTime = -1;
  private time = 0;
  /** Fractional spawn accumulators keyed by emitter (column·16 + emitter). */
  private readonly acc = new Map<number, number>();

  constructor(
    tex: Textures,
    private readonly opts: FireViewOptions,
  ) {
    this.flameLayer.blendMode = 'add';
    this.glowLayer.blendMode = 'add';
    this.frontGlow.blendMode = 'add';
    this.flames = new Pool(this.flameLayer, tex.flameTongue, 480, 0.88);
    this.sparks = new Pool(this.flameLayer, tex.softDisc, 120, 0.5);
    this.arcs = new Pool(this.flameLayer, tex.softDisc, 12, 0.5);
    this.smoke = new Pool(this.smokeLayer, tex.smokePuff, 100, 0.5);
    for (let i = 0; i < GLOW_SLOTS; i++) {
      const s = new Sprite(tex.softDisc);
      s.anchor.set(0.5);
      s.visible = false;
      s.tint = FIXED.burnTint;
      this.glowLayer.addChild(s);
      this.glows.push(s);
    }
    this.front = new Sprite(tex.hRamp);
    this.front.tint = FIXED.frontGlow;
    this.frontCore = new Sprite(tex.hRamp);
    this.frontCore.tint = FIXED.frontCore;
    this.wall = new Sprite(tex.hRamp);
    this.wall.tint = FIXED.frontGlow;
    this.frontGlow.addChild(this.front, this.frontCore, this.wall);
  }

  reset(): void {
    this.flames.clear();
    this.sparks.clear();
    this.smoke.clear();
    this.arcs.clear();
    this.flareUntil.clear();
    this.acc.clear();
    this.lastFireTime = -1;
    this.glowEma.fill(0);
    for (const g of this.glows) g.visible = false;
  }

  /** Spot-fire throw: a spark arcs from the source tree to the landing column. */
  spotArc(fromX: number, fromY: number, toX: number, toY: number): void {
    const p = this.arcs.spawn(12);
    if (!p) return;
    p.kind = PKind.Arc;
    p.life = 0.6;
    p.ax = fromX;
    p.ay = fromY;
    p.bx = toX;
    p.by = toY;
    p.x = fromX;
    p.y = fromY;
    p.size0 = p.size1 = 0.12;
    p.sprite.tint = FIXED.spark0;
  }

  private emit(key: number, rate: number, dt: number): number {
    const a = (this.acc.get(key) ?? rnd()) + rate * dt;
    const n = Math.floor(a);
    this.acc.set(key, a - n);
    return n;
  }

  update(cam: Camera, fire: FireGrid | null, terrain: Terrain, wind: number, n: number, dt: number, flags: ViewFlags): void {
    this.time += dt;
    const q = flags.reducedMotion ? 0.5 : 1;
    const flameCap = flags.reducedMotion ? 240 : 480;
    const sparkCap = flags.reducedMotion ? 60 : 120;
    const smokeCap = flags.reducedMotion ? 50 : 100;
    const sparkRate = flags.reducedFlash ? 0.5 : 1;

    if (this.acc.size > 4096) this.acc.clear();
    if (fire && dt > 0) {
      const lo = Math.max(fire.activeMin, Math.floor(cam.left - 12));
      const hi = Math.min(fire.activeMax, Math.ceil(cam.right + 4));
      // Crown flare detection: canopy cells that ignited since the last frame.
      if (this.lastFireTime >= 0) {
        for (let c = lo; c <= hi; c++) {
          const t = fire.canopyIgnitedAt[c - fire.minCol] ?? -1;
          if (t > this.lastFireTime && t <= fire.time && fire.cellKind(c, LAYER.CANOPY) !== KIND_BACKBURN) {
            this.flareUntil.set(c, this.time + 1.5);
            this.opts.onCrownFlare(c + 0.5);
          }
        }
      }
      this.lastFireTime = fire.time;
      for (const [c, until] of this.flareUntil) if (until < this.time) this.flareUntil.delete(c);

      for (let c = lo; c <= hi; c++) {
        const gy = terrain.heightAt(c + 0.5);
        const inFlameRange = c >= cam.left - 4;
        const burnt = fire.burntAt[c - fire.minCol] ?? -1;
        if (burnt >= 0 && fire.time - burnt < 6 && !fire.isBurning(c)) {
          if (this.emit(c * 16 + 9, 0.2 * q, dt) > 0) this.spawnSmoke(c, gy + 0.2, wind, PKind.Smolder, smokeCap);
        }
        if (!fire.isBurning(c)) continue;
        for (let layer = 0; layer < 3; layer++) {
          if (fire.cellState(c, layer) !== CELL_BURNING) continue;
          const I = visIntensity(fire, c, layer);
          if (I <= 0) continue;
          const back = fire.cellKind(c, layer) === KIND_BACKBURN;
          if (inFlameRange) {
            const fr = (layer === 0 ? 7 : layer === 1 ? 8 : 12) * I * q;
            const nf = this.emit(c * 16 + layer, fr, dt);
            for (let k = 0; k < nf; k++) this.spawnFlame(c, layer, gy, wind, terrain, back, flameCap);
            const flare = layer === 2 && this.flareUntil.has(c) ? 3 : 1;
            const sr = (layer === 0 ? 0.3 : layer === 1 ? 0.6 : 2) * I * q * sparkRate * flare;
            const ns = this.emit(c * 16 + 3 + layer, sr, dt);
            for (let k = 0; k < ns; k++) this.spawnSpark(c, layer, gy, wind, terrain, sparkCap);
          }
          const smr = (layer === 0 ? 0.2 : layer === 1 ? 0.4 : 0.8) * I * q;
          if (this.emit(c * 16 + 6 + layer, smr, dt) > 0) {
            const top = layer === 2 ? this.treeTop(c, terrain) : gy + 1;
            this.spawnSmoke(c, top, wind, PKind.Smoke, smokeCap, fire.frontX - c);
          }
        }
      }
    }

    this.stepPool(this.flames, cam, dt, flags);
    this.stepPool(this.sparks, cam, dt, flags);
    this.stepPool(this.smoke, cam, dt, flags);
    this.stepPool(this.arcs, cam, dt, flags);
    this.drawGlows(cam, fire, terrain, dt, flags);
    this.drawFront(cam, fire, n, flags);
  }

  private treeTop(c: number, terrain: Terrain): number {
    const tree = terrain.treeAtCol(c);
    const gy = terrain.heightAt(c + 0.5);
    return tree ? gy + tree.height : gy + 2;
  }

  private spawnFlame(c: number, layer: number, gy: number, wind: number, terrain: Terrain, back: boolean, cap: number): void {
    const p = this.flames.spawn(cap);
    if (!p) return;
    p.kind = PKind.Flame;
    p.seed = rnd() * 1000;
    const sizeK = back ? 0.75 : 1;
    if (layer === LAYER.CANOPY) {
      const tree = terrain.treeAtCol(c);
      const H = tree ? tree.height : 6;
      const tx = tree ? tree.x : c + 0.5;
      const v = rnd();
      const yRel = 0.22 * H + v * 0.7 * H;
      const half = 0.2 * H * (1 - v * 0.85);
      p.x = tx + (rnd() * 2 - 1) * half;
      p.y = gy + yRel;
      p.vx = wind * 0.4;
      p.vy = 2.4;
      p.life = range(0.6, 1.0);
      p.size0 = range(1.8, 3.0) * 1.3 * sizeK;
    } else if (layer === LAYER.SHRUB) {
      p.x = c + range(0.1, 0.9);
      p.y = gy + range(0.1, 0.5);
      p.vx = wind * 0.35;
      p.vy = 1.6;
      p.life = range(0.5, 0.8);
      p.size0 = range(1.3, 2.1) * sizeK;
    } else {
      p.x = c + rnd();
      p.y = terrain.heightAt(p.x) - 0.05;
      p.vx = wind * 0.35 + range(-0.2, 0.2);
      p.vy = 1.2;
      p.life = range(0.45, 0.7);
      p.size0 = range(0.9, 1.6) * sizeK;
    }
  }

  private spawnSpark(c: number, layer: number, gy: number, wind: number, terrain: Terrain, cap: number): void {
    const p = this.sparks.spawn(cap);
    if (!p) return;
    p.kind = PKind.Spark;
    p.seed = rnd() * 1000;
    p.x = c + rnd();
    p.y = gy + (layer === 2 ? (terrain.treeAtCol(c)?.height ?? 6) * range(0.4, 0.9) : range(0.2, 1));
    p.vx = wind * 0.8;
    p.vy = range(2, 4);
    p.life = range(1.0, 1.8);
    p.size0 = range(0.06, 0.1);
  }

  private spawnSmoke(c: number, y: number, wind: number, kind: PKind, cap: number, distFromFront = 0): void {
    const p = this.smoke.spawn(cap);
    if (!p) return;
    p.kind = kind;
    p.seed = rnd() * 1000;
    p.x = c + rnd();
    p.y = y;
    p.sprite.rotation = rnd() * Math.PI * 2;
    if (kind === PKind.Smolder) {
      p.vx = wind * 0.4;
      p.vy = 0.6;
      p.life = range(2, 3);
      p.size0 = 0.8;
      p.size1 = 2.5;
      p.color = FIXED.smolderSmoke;
    } else {
      p.vx = wind * 0.6;
      p.vy = 1.0;
      p.life = range(3, 5);
      p.size0 = 1.5;
      p.size1 = 5;
      p.color = mix(FIXED.smokeDark, FIXED.smokeWarm, Math.min(1, Math.max(0, Math.abs(distFromFront) / 40)));
    }
    p.sprite.tint = p.color;
  }

  private stepPool(pool: Pool, cam: Camera, dt: number, flags: ViewFlags): void {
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
        case PKind.Spark: {
          p.x += (p.vx + 0.4 * Math.sin(p.age * 6 * Math.PI + p.seed)) * dt;
          p.y += p.vy * dt;
          s.tint = mix(FIXED.spark0, FIXED.spark1, t);
          const a = t < 0.6 ? 1 : 1 - (t - 0.6) / 0.4;
          s.alpha = flags.reducedFlash ? a * 0.7 : a;
          const px = Math.max(2.5, p.size0 * ppm * 2.2);
          s.width = s.height = px;
          break;
        }
        case PKind.Smoke:
        case PKind.Smolder: {
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          const maxA = p.kind === PKind.Smolder ? 0.25 : 0.35;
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
          s.width = s.height = Math.max(4, p.size0 * ppm * 3);
          break;
        }
      }
      s.x = cam.sx(p.x);
      s.y = cam.sy(p.y);
    }
  }

  private drawGlows(cam: Camera, fire: FireGrid | null, terrain: Terrain, dt: number, flags: ViewFlags): void {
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
          alpha *= 0.85 + 0.15 * valueNoise1D(this.time * 9 + c0, 3);
        }
        const g = this.glows[used++];
        if (!g) break;
        const r = top === 2 ? 6 : top === 1 ? 4 : 3;
        const cx = c0 + 2;
        let cy = terrain.heightAt(cx) + (top === 2 ? 0.55 * (terrain.treeAtCol(c0 + 1)?.height ?? 6) : 0.6);
        if (top === 2) {
          alpha += 0.35 * crown;
          for (let c = c0; c < c0 + 4; c++) {
            const until = this.flareUntil.get(c);
            if (until !== undefined && !flags.reducedFlash) {
              const k = 1 - (this.time - (until - 1.5)) / 0.15;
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

  private drawFront(cam: Camera, fire: FireGrid | null, n: number, flags: ViewFlags): void {
    const vis = fire !== null && n > 0;
    this.front.visible = this.frontCore.visible = vis;
    this.wall.visible = false;
    if (!vis || !fire) return;
    const breathe = flags.reducedFlash ? 1 : 1 + 0.08 * Math.sin(this.time * Math.PI);
    const w = cam.w * (0.12 + 0.23 * n);
    const a = 0.55 * (0.4 + 0.6 * n) * breathe;
    this.front.x = 0;
    this.front.y = 0;
    this.front.width = w;
    this.front.height = cam.h;
    this.front.alpha = a;
    this.frontCore.x = 0;
    this.frontCore.y = 0;
    this.frontCore.width = w * 0.3;
    this.frontCore.height = cam.h;
    this.frontCore.alpha = a * 0.5;
    if (fire.frontX + 1 < cam.left) {
      this.wall.visible = true;
      this.wall.x = 0;
      this.wall.y = cam.h * 0.2;
      this.wall.width = 24 * 1.5;
      this.wall.height = cam.h * 0.8;
      this.wall.alpha = (0.35 + 0.3 * n) * breathe;
    }
  }
}
