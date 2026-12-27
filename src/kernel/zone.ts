/** A place carried things are delivered to: the columns `[x0, x1)` (x0 included, x1 excluded). */
export interface DropZone {
  readonly x0: number;
  readonly x1: number;
}

/** Is x inside the zone's span `[x0, x1)`? */
export function inZone(zone: DropZone, x: number): boolean {
  return x >= zone.x0 && x < zone.x1;
}

/** How a zone stands after a step: still open, delivered (its riders and load count), or failed (lost to the hazard). */
export type ZoneOutcome = 'delivered' | 'failed' | 'pending';

/**
 * The game's rule for its zones: the kernel holds no capacity, reservation, timer or hazard logic. `resolve` advances
 * one zone a step and reports its outcome this step; `settle` is told every outcome that isn't `pending`.
 */
export interface ZoneRule<Z, C> {
  resolve(zone: Z, ctx: C, dt: number): ZoneOutcome;
  settle(zone: Z, outcome: Exclude<ZoneOutcome, 'pending'>, ctx: C): void;
}

/** Step every zone once, in array order, settling each one that resolved. Allocates nothing. */
export function stepZones<Z, C>(zones: readonly Z[], rule: ZoneRule<Z, C>, ctx: C, dt: number): void {
  for (let i = 0; i < zones.length; i++) {
    const zone = zones[i] as Z;
    const outcome = rule.resolve(zone, ctx, dt);
    if (outcome !== 'pending') rule.settle(zone, outcome, ctx);
  }
}
