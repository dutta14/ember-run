import { Graphics } from 'pixi.js';
import { hash01 } from '../../../kernel/rng';
import type { Refuge } from '../../../sim/refuges';
import type { Camera } from '../camera';
import type { ViewFlags } from '../terrainView';
import { PALETTE } from '../../../config/look/palette';

const MAX_FX = 32;

interface Fx {
  active: boolean;
  kind: 'ring' | 'drop' | 'droplet' | 'sparkle' | 'splash' | 'bloom' | 'dust' | 'ashDust' | 'flash';
  x: number;
  y: number;
  t: number;
  life: number;
}

/** Small one-shot effects: dust, rings, splashes, droplets, sparkles and the ember flash. */
export class ActorFx {
  /** Cleared by `beginFrame`; the refuge markers also draw their water sparkles here. */
  readonly g = new Graphics();
  private readonly fx: Fx[] = [];

  constructor() {
    for (let i = 0; i < MAX_FX; i++) this.fx.push({ active: false, kind: 'ring', x: 0, y: 0, t: 0, life: 1 });
  }

  reset(): void {
    for (const f of this.fx) f.active = false;
  }

  beginFrame(): void {
    this.g.clear();
  }

  /** Start an effect in a free slot; dropped when all are busy. */
  add(kind: Fx['kind'], x: number, y: number, life: number): void {
    for (const f of this.fx) {
      if (f.active) continue;
      f.active = true;
      f.kind = kind;
      f.x = x;
      f.y = y;
      f.t = 0;
      f.life = life;
      return;
    }
  }

  /** M3 2D juice (cheap subset): landing dust/ash puffs and the ember-pickup flash. */
  landDust(x: number, y: number, ash: boolean): void {
    this.add(ash ? 'ashDust' : 'dust', x, y + 0.05, 0.5);
  }

  emberFlash(x: number, y: number): void {
    this.add('flash', x, y, 0.3);
  }

  recruitRing(x: number, y: number): void {
    this.add('ring', x, y + 0.15, 0.35);
  }

  dropRing(x: number, y: number): void {
    this.add('drop', x, y + 0.05, 0.3);
  }

  bankedSparkles(id: number, def: Refuge['def']): void {
    for (let k = 0; k < 8; k++) this.add('sparkle', def.x0 + ((k + 0.5) / 8) * (def.x1 - def.x0 + 1), def.waterY + 0.6 + hash01(k, id) * 1.6, 0.9 + 0.5 * hash01(id, k));
  }

  draw(cam: Camera, dt: number, flags: ViewFlags): void {
    const g = this.g;
    for (const f of this.fx) {
      if (!f.active) continue;
      f.t += dt;
      const t = f.t / f.life;
      if (t >= 1) {
        f.active = false;
        continue;
      }
      if (f.kind === 'ring') {
        const r = (0.2 + 0.4 * t) * cam.ppm * cam.actorScale;
        g.circle(cam.sx(f.x), cam.sy(f.y), r).stroke({ width: 2, color: PALETTE.FIXED.rabbitTail, alpha: 0.6 * (1 - t) });
      } else if (f.kind === 'drop') {
        const e = 1 - Math.pow(1 - t, 3);
        const r = (0.1 + 1.1 * e) * cam.ppm;
        g.circle(cam.sx(f.x), cam.sy(f.y), r).stroke({ width: 2.5, color: PALETTE.FIXED.sweep, alpha: (flags.reducedFlash ? 0.5 : 0.9) * (1 - t) });
      } else if (f.kind === 'splash') {
        const e = 1 - Math.pow(1 - t, 2);
        const rx = (0.15 + 0.7 * e) * cam.ppm * cam.actorScale;
        g.ellipse(cam.sx(f.x), cam.sy(f.y), rx, rx * 0.3).stroke({ width: 2, color: PALETTE.FIXED.waterSparkle, alpha: 0.9 * (1 - t) });
        if (!flags.reducedMotion) {
          for (let k = -1; k <= 1; k += 2) {
            const dx = k * (0.15 + 0.35 * t) * cam.actorScale;
            const dy = 0.6 * t * (1 - t) * 4 * 0.3 * cam.actorScale;
            g.circle(cam.sx(f.x + dx), cam.sy(f.y + dy), Math.max(1.5, 0.05 * cam.ppm)).fill({ color: PALETTE.FIXED.droplet, alpha: 1 - t });
          }
        }
      } else if (f.kind === 'sparkle') {
        const s2 = Math.max(2, 0.08 * cam.ppm) * (1 - t);
        const x = cam.sx(f.x);
        const y = cam.sy(f.y + 0.8 * t);
        g.moveTo(x - s2 * 2, y).lineTo(x + s2 * 2, y).moveTo(x, y - s2 * 2).lineTo(x, y + s2 * 2).stroke({ width: 1.5, color: PALETTE.FIXED.sweep, alpha: 1 - t });
      } else if (f.kind === 'dust' || f.kind === 'ashDust') {
        const e = 1 - Math.pow(1 - t, 2);
        const color = f.kind === 'ashDust' ? PALETTE.FIXED.ashTop : 0x9c9374;
        const a = (f.kind === 'ashDust' ? 0.7 : 0.5) * (1 - t);
        for (let k = -1; k <= 1; k += 2) {
          const dx = k * (0.2 + 0.7 * e) * cam.actorScale;
          g.circle(cam.sx(f.x + dx), cam.sy(f.y + 0.15 * e), (0.12 + 0.18 * e) * cam.ppm * cam.actorScale).fill({ color, alpha: a });
        }
      } else if (f.kind === 'flash') {
        const r = (0.3 + 0.6 * t) * cam.ppm * cam.actorScale;
        g.circle(cam.sx(f.x), cam.sy(f.y), r).fill({ color: PALETTE.FIXED.emberGlow, alpha: (flags.reducedFlash ? 0.2 : 0.4) * (1 - t) });
      } else if (f.kind === 'droplet') {
        f.y -= 2 * dt;
        g.circle(cam.sx(f.x), cam.sy(f.y), Math.max(1.2, 0.04 * cam.ppm)).fill({ color: PALETTE.FIXED.droplet, alpha: 1 - t });
      }
    }
  }
}
