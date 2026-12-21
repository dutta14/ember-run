/** Where sheltered animal `k` of `total` rests on a refuge (render only; the sim keeps them in the span). */
export interface Perch {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** Half-sunk in water: splash on arrival, no ground shadow. */
  readonly wet: boolean;
}
