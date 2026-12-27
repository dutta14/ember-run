/** The terrain a body moves over: a height field over whole-metre columns, some of them water. */
export interface Ground {
  /** Ground height at world x (interpolated between column samples). */
  heightAt(x: number): number;
  /** Rise over run at x (positive = uphill to the right). */
  slopeAt(x: number): number;
  isWater(col: number): boolean;
  /** Make sure the ground exists out to `xMax`. */
  ensure(xMax: number): void;
  /** A water column's surface is its bed (`heightAt(col)`) plus this depth. */
  readonly waterDepth: number;
}

/**
 * Is a body at (x, y) standing or wading in water (not leaping over it)? `tolerance` is how far above the water
 * surface still counts as in it.
 */
export function wadingAt(ground: Ground, x: number, y: number, tolerance: number): boolean {
  const col = Math.floor(x);
  // A stream's bed is flat across its span, so its water surface is the bed plus the water depth.
  return ground.isWater(col) && y <= ground.heightAt(col) + ground.waterDepth + tolerance;
}
