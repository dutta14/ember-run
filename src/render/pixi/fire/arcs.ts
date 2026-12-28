import type { Container } from 'pixi.js';
import type { Terrain } from '../../../sim/terrain';
import type { Camera } from '../camera';
import type { ViewFlags } from '../terrainView';
import type { Textures } from '../textures';
import type { SpawnRates } from './emitters';
import { capFor, PKind, Pool, range, rnd, stepPool } from './particles';
import { PALETTE } from '../../../config/look/palette';

/** Spot fires in flight: sparks arcing from a tree to the column they light, and the flash where they land. */
export class SpotArcs {
  private readonly arcs: Pool;
  private readonly flashes: Pool;

  constructor(
    tex: Textures,
    layers: { flame: Container; glow: Container },
    private readonly rates: SpawnRates,
    private readonly sparks: Pool,
  ) {
    this.arcs = new Pool(layers.flame, tex.softDisc, 12, 0.5);
    this.flashes = new Pool(layers.glow, tex.softDisc, 16, 0.5);
  }

  get alive(): number {
    return this.arcs.alive + this.flashes.alive;
  }

  reset(): void {
    this.arcs.clear();
    this.flashes.clear();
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
    p.sprite.tint = PALETTE.FIXED.spark0;
  }

  private landFlash(x: number, y: number): void {
    const p = this.flashes.spawn(16);
    if (!p) return;
    p.kind = PKind.Flash;
    p.life = 1.4;
    p.x = x;
    p.y = y + 0.6;
    p.size0 = 9;
    p.sprite.tint = PALETTE.FIXED.frontGlow;
  }

  /** Move the arcs, trailing sparks; a flash marks each landing. */
  step(cam: Camera, terrain: Terrain, dt: number, flags: ViewFlags): void {
    if (this.arcs.alive === 0) return;
    const sparkCap = capFor(this.sparks.cap, flags);
    for (const p of this.arcs.items) {
      if (!p.active) continue;
      // Trail of sparks so the throw reads as a glowing streak.
      if (dt > 0 && !flags.reducedFlash) {
        const n = this.rates.emit(-1 - (p.seed | 0), 40, dt);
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
    stepPool(this.arcs, cam, dt, flags);
  }

  stepFlashes(cam: Camera, dt: number, flags: ViewFlags): void {
    stepPool(this.flashes, cam, dt, flags);
  }
}
