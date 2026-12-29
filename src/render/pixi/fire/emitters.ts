import type { Container } from 'pixi.js';
import { LAYER } from '../../../config/rules/engine';
import { FIRE_FX } from '../../../config/look/fire';
import { CELL_BURNING, KIND_BACKBURN, type FireGrid } from '../../../sim/fire';
import type { Terrain } from '../../../sim/terrain';
import { mix } from '../../shared/palette';
import type { Camera } from '../camera';
import type { ViewFlags } from '../terrainView';
import type { Textures } from '../textures';
import type { CrownFlares } from './crownFlares';
import { visIntensity } from './intensity';
import { capFor, PKind, Pool, range, rnd, stepPool } from './particles';
import { PALETTE } from '../../../config/look/palette';

/** Turns spawn rates (per second) into whole particles, carrying the fraction to the next frame. */
export class SpawnRates {
  /** Fractional spawn accumulators keyed by emitter (column·16 + emitter; spot-fire arcs use negative keys). */
  private readonly acc = new Map<number, number>();

  clear(): void {
    this.acc.clear();
  }

  /** Forget old columns once the map has grown large. */
  trim(): void {
    if (this.acc.size > 4096) this.acc.clear();
  }

  emit(key: number, rate: number, dt: number): number {
    const a = (this.acc.get(key) ?? rnd()) + rate * dt;
    const n = Math.floor(a);
    this.acc.set(key, a - n);
    return n;
  }
}

/** The burning columns' emitters: flames, the back wall, sparks, smoke and smouldering ash, with their pools. */
export class Emitters {
  readonly sparks: Pool;
  private readonly flames: Pool;
  private readonly walls: Pool;
  private readonly smoke: Pool;

  constructor(
    tex: Textures,
    layers: { flame: Container; wall: Container; smoke: Container },
    private readonly rates: SpawnRates,
    private readonly flares: CrownFlares,
    budget: number,
  ) {
    this.walls = new Pool(layers.wall, tex.flameTongue, Math.round(FIRE_FX.WALL_CAP * budget), 0.9);
    this.flames = new Pool(layers.flame, tex.flameTongue, Math.round(FIRE_FX.FLAME_CAP * budget), 0.88);
    this.sparks = new Pool(layers.flame, tex.softDisc, Math.round(FIRE_FX.SPARK_CAP * budget), 0.5);
    this.smoke = new Pool(layers.smoke, tex.smokePuff, Math.round(FIRE_FX.SMOKE_CAP * budget), 0.5);
  }

  get alive(): number {
    return this.flames.alive + this.walls.alive + this.sparks.alive + this.smoke.alive;
  }

  reset(): void {
    this.flames.clear();
    this.walls.clear();
    this.sparks.clear();
    this.smoke.clear();
  }

  /** Spawn from every burning or just-burnt column in `lo..hi`. */
  emit(cam: Camera, fire: FireGrid, terrain: Terrain, lo: number, hi: number, wind: number, dt: number, flags: ViewFlags): void {
    const q = flags.reducedMotion ? 0.5 : 1;
    const flameCap = capFor(this.flames.cap, flags);
    const wallCap = capFor(this.walls.cap, flags);
    const sparkCap = capFor(this.sparks.cap, flags);
    const smokeCap = capFor(this.smoke.cap, flags);
    const sparkRate = flags.reducedFlash ? 0.5 : 1;
    for (let c = lo; c <= hi; c++) {
      const gy = terrain.heightAt(c + 0.5);
      const inFlameRange = c >= cam.left - 4;
      const burnt = fire.burntAt[c - fire.minCol] ?? -1;
      if (burnt >= 0 && fire.time - burnt < 6 && !fire.isBurning(c)) {
        if (this.rates.emit(c * 16 + 9, 0.2 * q, dt) > 0) this.spawnSmoke(c, gy + 0.2, wind, PKind.Smolder, smokeCap);
      }
      if (!fire.isBurning(c)) continue;
      for (let layer = 0; layer < 3; layer++) {
        if (fire.cellState(c, layer) !== CELL_BURNING) continue;
        const I = visIntensity(fire, c, layer);
        if (I <= 0) continue;
        const back = fire.cellKind(c, layer) === KIND_BACKBURN;
        if (inFlameRange) {
          const fr = (layer === 0 ? 7 : layer === 1 ? 8 : 16) * I * q;
          const nf = this.rates.emit(c * 16 + layer, fr, dt);
          for (let k = 0; k < nf; k++) this.spawnFlame(c, layer, gy, wind, terrain, back, flameCap);
          // Back wall: tall dim tongues behind the trees so the front reads as a wall of fire.
          const wr = (layer === 2 ? 5 : layer === 1 ? 2.5 : 1.6) * I * q * (back ? 0.4 : 1);
          const nw = this.rates.emit(c * 16 + 12 + layer, wr, dt);
          for (let k = 0; k < nw; k++) this.spawnWall(c, layer, gy, wind, terrain, wallCap);
          const flare = layer === 2 && this.flares.has(c) ? 3 : 1;
          const sr = (layer === 0 ? 0.6 : layer === 1 ? 1.2 : 3.5) * I * q * sparkRate * flare;
          const ns = this.rates.emit(c * 16 + 3 + layer, sr, dt);
          for (let k = 0; k < ns; k++) this.spawnSpark(c, layer, gy, wind, terrain, sparkCap);
        }
        const smr = (layer === 0 ? 0.2 : layer === 1 ? 0.4 : 0.8) * I * q;
        if (this.rates.emit(c * 16 + 6 + layer, smr, dt) > 0) {
          const top = layer === 2 ? this.treeTop(c, terrain) : gy + 1;
          this.spawnSmoke(c, top, wind, PKind.Smoke, smokeCap, fire.frontX - c);
        }
      }
    }
  }

  step(cam: Camera, dt: number, flags: ViewFlags): void {
    stepPool(this.flames, cam, dt, flags);
    stepPool(this.walls, cam, dt, flags);
    stepPool(this.sparks, cam, dt, flags);
    stepPool(this.smoke, cam, dt, flags);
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
      p.color = PALETTE.FIXED.smolderSmoke;
    } else {
      p.vx = wind * 0.6;
      p.vy = range(1.4, 2.4);
      p.life = range(5, 8);
      p.size0 = 2;
      p.size1 = range(9, 14);
      p.color = mix(PALETTE.FIXED.smokeDark, PALETTE.FIXED.smokeWarm, Math.min(1, Math.max(0, Math.abs(distFromFront) / 40)));
    }
    p.sprite.tint = p.color;
  }
}
