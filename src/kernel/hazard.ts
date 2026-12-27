/**
 * The generic facts about a spreading hazard (Ember Run's wildfire, `FireGrid`). Point queries floor x to a
 * column and read `0`/`false` outside the hazard's grid. Rules that need the hazard's internals stay with the game.
 */
export interface Hazard {
  /** The leading edge cached by the hazard's last step, or null when nothing is active. */
  front(): number | null;
  /** Exposure at x from active columns within `radius`, leaning with `wind`. */
  exposureAt(x: number, radius: number, wind: number): number;
  /** Summed intensity of the column at x. */
  intensityAt(x: number): number;
  /** Is the column at x active? */
  activeAt(x: number): boolean;
  /** Is any column in `[floor(a), floor(b)]` active (both ends included; false when a > b)? */
  activeInRange(a: number, b: number): boolean;
}
