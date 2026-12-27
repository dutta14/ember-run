import type { Hazard } from '../../kernel/hazard';
import { NIGHT } from './tuning';

/**
 * Nightfall: darkness spreading left to right over columns 0 and up, its edge speeding up as the evening goes on.
 * A column is dark (active, intensity 1) once the edge reaches it; exposure is how dark it is at x, fading over
 * `radius` metres ahead of the edge. There is no fire here: the kernel's `Hazard` is the whole contract.
 */
export class Nightfall implements Hazard {
  private edge = NIGHT.START;
  private speed = NIGHT.SPEED;

  step(dt: number): void {
    this.speed += NIGHT.RAMP * dt;
    this.edge += this.speed * dt;
  }

  front(): number | null {
    return this.edge >= 0 ? this.edge : null;
  }

  exposureAt(x: number, radius: number, wind: number): number {
    if (this.edge < 0 || x < 0) return 0;
    const ahead = Math.floor(x) - (this.edge + wind);
    return ahead <= 0 ? 1 : ahead >= radius ? 0 : 1 - ahead / radius;
  }

  intensityAt(x: number): number {
    return this.activeAt(x) ? 1 : 0;
  }

  activeAt(x: number): boolean {
    const col = Math.floor(x);
    return col >= 0 && col <= this.edge;
  }

  activeInRange(a: number, b: number): boolean {
    const lo = Math.max(0, Math.floor(a));
    return lo <= Math.floor(b) && lo <= this.edge;
  }
}
