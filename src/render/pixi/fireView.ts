import { Container, Sprite, type Texture } from 'pixi.js';
import { LAYER } from '../../config/engine';
import { FIRE_FX } from '../../config/view';
import { CELL_BURNING, KIND_BACKBURN, type FireGrid } from '../../sim/fire';
import { valueNoise1D } from '../../sim/noise';
import type { Terrain } from '../../sim/terrain';
import type { Camera } from './camera';
import { FIXED, FLAME_LUT_ALPHA, FLAME_LUT_COLOR, FLAME_LUT_SCALE, LUT_SIZE, mix } from '../shared/palette';
import type { Textures } from './textures';
import type { ViewFlags } from './terrainView';

const enum PKind {
  Flame = 0,
  Spark = 1,
  Smoke = 2,
  Smolder = 3,
  Arc = 4,
  Wall = 5,
  Flash = 6,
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

interface FireViewOptions {
  onCrownFlare(x: number): void;
  /** Particle-cap multiplier (the picture-in-picture inset uses a smaller budget). */
  budget?: number;
  /** Draw the towering smoke plume and screen-edge glows (main view only). */
  spectacle?: boolean;
}

interface PlumePuff {
  sprite: Sprite;
  phase: number;
  seed: number;
}

const WALL_DARK = 0x8a1c0a;
const PLUME_LIT = 0xb2603a;
const PLUME_DARK = 0x2a2124;
const PLUME_TOP = 0x5a4d4e;

/** Flames, sparks, smoke, glow clusters, spot-fire arcs and the screen-space front glow. */
export class FireView {
  /** Sky-depth layers drawn behind the terrain: the smoke plume and the back flame wall. */
  readonly plumeLayer = new Container();
  readonly wallLayer = new Container();
  readonly glowLayer = new Container();
  readonly flameLayer = new Container();
  readonly smokeLayer = new Container();
  readonly frontGlow = new Container();

  private readonly flames: Pool;
  private readonly walls: Pool;
  private readonly sparks: Pool;
  private readonly smoke: Pool;
  private readonly arcs: Pool;
  private readonly flashes: Pool;
  private readonly plume: PlumePuff[] = [];
  private readonly plumeBase: Sprite;
  private plumeX = Number.NaN;
  private readonly burnGlow: Sprite;
  private readonly caps: { flame: number; wall: number; spark: number; smoke: number };
  private readonly spectacle: boolean;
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
    this.wallLayer.blendMode = 'add';
    const k = opts.budget ?? 1;
    this.spectacle = opts.spectacle ?? true;
    this.caps = {
      flame: Math.round(FIRE_FX.FLAME_CAP * k),
      wall: Math.round(FIRE_FX.WALL_CAP * k),
      spark: Math.round(FIRE_FX.SPARK_CAP * k),
      smoke: Math.round(FIRE_FX.SMOKE_CAP * k),
    };
    // Plume: a lit base glow, then big puffs cycling up a wind-bent column.
    this.plumeBase = new Sprite(tex.softDisc);
    this.plumeBase.anchor.set(0.5);
    this.plumeBase.tint = FIXED.frontGlow;
    this.plumeBase.blendMode = 'add';
    this.plumeBase.visible = false;
    if (this.spectacle) {
      for (let i = 0; i < FIRE_FX.PLUME_PUFFS; i++) {
        const sp = new Sprite(tex.smokePuff);
        sp.anchor.set(0.5);
        sp.visible = false;
        this.plumeLayer.addChild(sp);
        this.plume.push({ sprite: sp, phase: i / FIRE_FX.PLUME_PUFFS, seed: i * 37.7 });
      }
    }
    this.plumeLayer.addChild(this.plumeBase);
    this.walls = new Pool(this.wallLayer, tex.flameTongue, this.caps.wall, 0.9);
    this.flames = new Pool(this.flameLayer, tex.flameTongue, this.caps.flame, 0.88);
    this.sparks = new Pool(this.flameLayer, tex.softDisc, this.caps.spark, 0.5);
    this.arcs = new Pool(this.flameLayer, tex.softDisc, 12, 0.5);
    this.flashes = new Pool(this.glowLayer, tex.softDisc, 16, 0.5);
    this.smoke = new Pool(this.smokeLayer, tex.smokePuff, this.caps.smoke, 0.5);
    this.burnGlow = new Sprite(tex.softDisc);
    this.burnGlow.anchor.set(0.5);
    this.burnGlow.tint = FIXED.frontGlow;
    this.burnGlow.visible = false;
    for (let i = 0; i < GLOW_SLOTS; i++) {
      const s = new Sprite(tex.softDisc);
      s.anchor.set(0.5);
      s.visible = false;
      s.tint = FIXED.burnTint;
      this.glowLayer.addChild(s);
      this.glows.push(s);
    }
    this.front = new Sprite(tex.softDisc);
    this.front.anchor.set(0.5);
    this.front.tint = FIXED.frontGlow;
    this.frontCore = new Sprite(tex.softDisc);
    this.frontCore.anchor.set(0.5);
    this.frontCore.tint = FIXED.frontCore;
    this.wall = new Sprite(tex.hRamp);
    this.wall.tint = FIXED.frontGlow;
    this.frontGlow.addChild(this.burnGlow, this.front, this.frontCore, this.wall);
  }

  /** Total live particles (debug overlay / budget checks). */
  get particleCount(): number {
    return this.flames.alive + this.walls.alive + this.sparks.alive + this.smoke.alive + this.arcs.alive + this.flashes.alive;
  }

  reset(): void {
    this.flames.clear();
    this.walls.clear();
    this.sparks.clear();
    this.smoke.clear();
    this.arcs.clear();
    this.flashes.clear();
    this.plumeX = Number.NaN;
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
    p.size0 = p.size1 = 0.22;
    p.seed = rnd() * 1000;
    p.sprite.tint = FIXED.spark0;
  }

  private landFlash(x: number, y: number): void {
    const p = this.flashes.spawn(16);
    if (!p) return;
    p.kind = PKind.Flash;
    p.life = 1.4;
    p.x = x;
    p.y = y + 0.6;
    p.size0 = 9;
    p.sprite.tint = FIXED.frontGlow;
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
    const flameCap = flags.reducedMotion ? this.caps.flame >> 1 : this.caps.flame;
    const wallCap = flags.reducedMotion ? this.caps.wall >> 1 : this.caps.wall;
    const sparkCap = flags.reducedMotion ? this.caps.spark >> 1 : this.caps.spark;
    const smokeCap = flags.reducedMotion ? this.caps.smoke >> 1 : this.caps.smoke;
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
            const fr = (layer === 0 ? 7 : layer === 1 ? 8 : 16) * I * q;
            const nf = this.emit(c * 16 + layer, fr, dt);
            for (let k = 0; k < nf; k++) this.spawnFlame(c, layer, gy, wind, terrain, back, flameCap);
            // Back wall: tall dim tongues behind the trees so the front reads as a wall of fire.
            const wr = (layer === 2 ? 5 : layer === 1 ? 2.5 : 1.6) * I * q * (back ? 0.4 : 1);
            const nw = this.emit(c * 16 + 12 + layer, wr, dt);
            for (let k = 0; k < nw; k++) this.spawnWall(c, layer, gy, wind, terrain, wallCap);
            const flare = layer === 2 && this.flareUntil.has(c) ? 3 : 1;
            const sr = (layer === 0 ? 0.6 : layer === 1 ? 1.2 : 3.5) * I * q * sparkRate * flare;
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
    this.stepPool(this.walls, cam, dt, flags);
    this.stepPool(this.sparks, cam, dt, flags);
    this.stepPool(this.smoke, cam, dt, flags);
    this.stepArcs(cam, terrain, dt, flags, sparkCap);
    this.stepPool(this.flashes, cam, dt, flags);
    this.drawGlows(cam, fire, terrain, dt, flags);
    this.drawPlume(cam, fire, terrain, wind, dt, flags);
    this.drawFront(cam, fire, terrain, n, flags);
  }

  private stepArcs(cam: Camera, terrain: Terrain, dt: number, flags: ViewFlags, sparkCap: number): void {
    if (this.arcs.alive === 0) return;
    for (const p of this.arcs.items) {
      if (!p.active) continue;
      // Trail of sparks so the throw reads as a glowing streak.
      if (dt > 0 && !flags.reducedFlash) {
        const n = this.emit(-1 - (p.seed | 0), 40, dt);
        for (let k = 0; k < n; k++) {
          const sp = this.sparks.spawn(sparkCap);
          if (!sp) break;
          sp.kind = PKind.Spark;
          sp.seed = rnd() * 1000;
          sp.x = p.x;
          sp.y = p.y;
          sp.vx = range(-0.4, 0.4);
          sp.vy = range(-0.4, 0.6);
          sp.life = range(0.35, 0.6);
          sp.size0 = range(0.07, 0.11);
        }
      }
      if (p.age + dt >= p.life) this.landFlash(p.bx, terrain.heightAt(p.bx));
    }
    this.stepPool(this.arcs, cam, dt, flags);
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
    // §4.1b: backburn tongues stay low and creeping (wildfire stands tall).
    const sizeK = back ? 0.55 : 1;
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
      p.vy = 2.8;
      p.life = range(0.6, 1.1);
      p.size0 = range(2.2, 3.6) * 1.35 * sizeK;
      // A third of the tongues lick above the crown.
      if (v > 0.66) {
        p.y = gy + H * range(0.8, 0.95);
        p.size0 *= 1.25;
      }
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
    p.vx = wind * 0.8 + range(-0.5, 0.5);
    p.vy = range(3, 7);
    p.life = range(1.4, 3.0);
    p.size0 = range(0.07, 0.15);
  }

  private spawnWall(c: number, layer: number, gy: number, wind: number, terrain: Terrain, cap: number): void {
    const p = this.walls.spawn(cap);
    if (!p) return;
    p.kind = PKind.Wall;
    p.seed = rnd() * 1000;
    const H = layer === 2 ? terrain.treeAtCol(c)?.height ?? 7 : layer === 1 ? 3.2 : 2.2;
    p.x = c + rnd();
    p.y = gy - 0.4;
    p.vx = wind * 0.3;
    p.vy = 1.2;
    p.life = range(0.8, 1.4);
    p.size0 = H * range(0.9, 1.5);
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
      p.vy = range(1.4, 2.4);
      p.life = range(5, 8);
      p.size0 = 2;
      p.size1 = range(9, 14);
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
        case PKind.Wall: {
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          const li = Math.min(LUT_SIZE - 1, (t * (LUT_SIZE - 1)) | 0);
          const flick = flags.reducedFlash ? 1 : 0.8 + 0.2 * valueNoise1D(p.seed + p.age * 6, 5);
          const size = p.size0 * (0.75 + 0.45 * Math.sin(Math.min(1, t * 1.6) * Math.PI * 0.5)) * ppm;
          s.tint = mix(FLAME_LUT_COLOR[li] ?? 0xffffff, WALL_DARK, 0.3 + 0.4 * t);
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
          s.tint = mix(FIXED.spark0, FIXED.spark1, t);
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

  /**
   * The towering smoke column: puffs cycle up a wind-bent path from the fire front. It is
   * drawn at a "far" scale (fixed px/m) and, when the front is off screen, anchored just
   * past the left edge so its upper body leans into view from far away.
   */
  private drawPlume(cam: Camera, fire: FireGrid | null, terrain: Terrain, wind: number, dt: number, flags: ViewFlags): void {
    const on = this.spectacle && fire !== null && fire.burningCount > 0;
    if (!on || !fire) {
      for (const p of this.plume) p.sprite.visible = false;
      this.plumeBase.visible = false;
      return;
    }
    const target = fire.frontX - 4;
    this.plumeX = Number.isNaN(this.plumeX) ? target : this.plumeX + (target - this.plumeX) * (1 - Math.exp(-dt / 1.5));
    const pp = cam.basePpm * 0.55;
    const gy = terrain.heightAt(this.plumeX);
    const rawX = cam.sx(this.plumeX);
    const bx = Math.max(rawX, -0.18 * cam.w);
    const by = cam.sy(gy);
    const lean = 0.9 + 0.12 * Math.max(0, wind);
    const H = FIRE_FX.PLUME_HEIGHT;
    const rise = (FIRE_FX.PLUME_RISE / H) * (flags.reducedMotion ? 0.5 : 1);
    const n = this.plume.length;
    for (let i = 0; i < n; i++) {
      const p = this.plume[i];
      if (!p) continue;
      p.phase = (p.phase + rise * dt) % 1;
      const u = p.phase;
      const wob = valueNoise1D(p.seed + this.time * 0.25, 3) * (2 + 6 * u);
      const x = bx + (u * H * lean + wob) * pp;
      const y = by - Math.pow(u, 0.85) * H * pp;
      const size = (7 + 20 * u) * pp * (0.9 + 0.2 * valueNoise1D(p.seed, 9));
      const sp = p.sprite;
      sp.visible = true;
      sp.x = x;
      sp.y = y;
      sp.width = sp.height = size;
      sp.rotation = p.seed + this.time * 0.05 * (i % 2 === 0 ? 1 : -1);
      sp.tint = u < 0.22 ? mix(PLUME_LIT, PLUME_DARK, u / 0.22) : mix(PLUME_DARK, PLUME_TOP, (u - 0.22) / 0.78);
      sp.alpha = 0.95 * Math.min(1, u / 0.08) * Math.min(1, (1 - u) / 0.3);
    }
    const base = this.plumeBase;
    base.visible = true;
    base.x = bx + 4 * pp;
    base.y = by - 8 * pp;
    base.width = 34 * pp;
    base.height = 26 * pp;
    base.alpha = flags.reducedFlash ? 0.35 : 0.45 + 0.08 * Math.sin(this.time * 2.1);
  }

  private drawFront(cam: Camera, fire: FireGrid | null, terrain: Terrain, n: number, flags: ViewFlags): void {
    const vis = fire !== null && fire.burningCount > 0;
    this.front.visible = this.frontCore.visible = this.burnGlow.visible = vis;
    this.wall.visible = false;
    if (!vis || !fire) return;
    const breathe = flags.reducedFlash ? 1 : 1 + 0.08 * Math.sin(this.time * Math.PI);
    const ppm = cam.ppm;
    const fx = cam.sx(fire.frontX + 1);
    const gy = cam.sy(terrain.heightAt(fire.frontX));
    // Heat glow reaching ahead of the front (world-anchored, so it moves with the fire).
    this.front.x = fx;
    this.front.y = gy - 4 * ppm;
    this.front.width = 22 * ppm;
    this.front.height = 20 * ppm;
    this.front.alpha = 0.45 * breathe;
    this.frontCore.x = fx - 1 * ppm;
    this.frontCore.y = gy - 1.5 * ppm;
    this.frontCore.width = 7 * ppm;
    this.frontCore.height = 6 * ppm;
    this.frontCore.alpha = 0.4 * breathe;
    // Firelight on the smoke over the burning band.
    this.burnGlow.x = fx - 14 * ppm;
    this.burnGlow.y = gy - 8 * ppm;
    this.burnGlow.width = 40 * ppm;
    this.burnGlow.height = 26 * ppm;
    this.burnGlow.alpha = 0.3 * breathe;
    if (this.spectacle && fx < 0) {
      // Off-screen front: the left edge glows, stronger as it nears.
      this.wall.visible = true;
      this.wall.x = 0;
      this.wall.y = 0;
      this.wall.width = cam.w * (0.1 + 0.2 * n);
      this.wall.height = cam.h;
      this.wall.alpha = (0.3 + 0.4 * n) * breathe;
    }
  }
}
