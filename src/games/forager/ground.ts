import type { Ground } from '../../kernel/ground';
import { createRng, type Rng } from '../../kernel/rng';
import { GROUND } from './tuning';

/**
 * A seeded heightfield of rolling hills cut by ponds (water over a flat bed) and dry ditches. Columns are generated
 * in order from one stream, so the ground is the same however far ahead `ensure` is called.
 */
export class ForagerGround implements Ground {
  readonly waterDepth = GROUND.WATER_DEPTH;
  private readonly heights: number[] = [];
  private readonly water: boolean[] = [];
  private readonly rng: Rng;
  private level = 0;
  private slope = 0;
  private featureLeft = 0;
  private featureWater = false;

  constructor(seed: number) {
    this.rng = createRng(seed);
  }

  heightAt(x: number): number {
    const c = Math.max(0, Math.floor(x));
    return this.at(c) + (this.at(c + 1) - this.at(c)) * (Math.max(0, x) - c);
  }

  slopeAt(x: number): number {
    const c = Math.max(0, Math.floor(x));
    return this.at(c + 1) - this.at(c);
  }

  isWater(col: number): boolean {
    return this.water[col] === true;
  }

  ensure(xMax: number): void {
    while (this.heights.length < xMax + 2) this.grow();
  }

  private at(col: number): number {
    return this.heights[col] ?? this.level;
  }

  private grow(): void {
    if (this.featureLeft === 0 && this.heights.length > GROUND.SAFE && this.rng.chance(GROUND.FEATURE_CHANCE)) {
      this.featureWater = this.rng.chance(0.5);
      this.featureLeft = this.rng.int(GROUND.FEATURE_MIN, GROUND.FEATURE_MAX);
    }
    if (this.featureLeft > 0) {
      this.featureLeft--;
      this.water.push(this.featureWater);
      this.heights.push(this.level - (this.featureWater ? this.waterDepth : GROUND.DITCH));
      return;
    }
    this.slope = Math.max(-0.25, Math.min(0.25, this.slope + this.rng.range(-0.05, 0.05)));
    this.level += this.slope;
    this.water.push(false);
    this.heights.push(this.level);
  }
}
