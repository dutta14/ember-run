import { LAYER } from '../../../config/rules/engine';
import { KIND_BACKBURN, type FireGrid } from '../../../sim/fire';

/** Trees whose canopy has just caught: more sparks and a brighter glow for 1.5 s, and a callback for the camera. */
export class CrownFlares {
  private readonly flareUntil = new Map<number, number>();
  private lastFireTime = -1;

  constructor(private readonly onCrownFlare: (x: number) => void) {}

  reset(): void {
    this.flareUntil.clear();
    this.lastFireTime = -1;
  }

  has(c: number): boolean {
    return this.flareUntil.has(c);
  }

  /** View time the flare on column `c` ends, if one is running. */
  until(c: number): number | undefined {
    return this.flareUntil.get(c);
  }

  /** Canopy cells in `lo..hi` that ignited since the last frame start a flare; finished flares are dropped. */
  update(fire: FireGrid, lo: number, hi: number, time: number): void {
    if (this.lastFireTime >= 0) {
      for (let c = lo; c <= hi; c++) {
        const t = fire.canopyIgnitedAt[c - fire.minCol] ?? -1;
        if (t > this.lastFireTime && t <= fire.time && fire.cellKind(c, LAYER.CANOPY) !== KIND_BACKBURN) {
          this.flareUntil.set(c, time + 1.5);
          this.onCrownFlare(c + 0.5);
        }
      }
    }
    this.lastFireTime = fire.time;
    for (const [c, until] of this.flareUntil) if (until < time) this.flareUntil.delete(c);
  }
}
