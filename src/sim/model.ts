/**
 * Leaf vocabulary shared by `types.ts` (events, snapshot) and the sim modules that own the behaviour.
 * This file imports nothing, so `types.ts` never imports a behaviour module and there is no import cycle.
 * The owning modules re-export these names (species.ts, followers.ts, weather.ts).
 */

export type Species = 'rabbit' | 'deer' | 'owlet';

/** `carried`: on the fox's back (A3). `fetched`: carried off by its parent (A2, neutral). */
export type RabbitState =
  | 'idle'
  | 'following'
  | 'carried'
  | 'committed'
  | 'sheltered'
  | 'banked'
  | 'escaping'
  | 'scattered'
  | 'fled'
  | 'fetched';

export interface FollowerSummary {
  /** Line members per species. */
  line: Record<Species, number>;
  /** On the fox's back per species (A3). */
  carried: Record<Species, number>;
  /** Signed x offset (animal − fox) of the nearest idle animal of each species, or null. */
  nearestIdle: Record<Species, number | null>;
}

/** Weather shift kinds (A10). An M5 weather is a new entry here plus a row in `config/rules/fire.ts` `SHIFT_RULES`. */
export const WIND_SHIFT_KINDS = ['gust', 'lull'] as const;
export type WindShiftKind = (typeof WIND_SHIFT_KINDS)[number];
export type WindPhase = 'warning' | 'active';

/** What the snapshot exposes: the kind, the phase and the seconds spent in it. */
export interface WindTrend {
  readonly kind: WindShiftKind;
  readonly phase: WindPhase;
  readonly t: number;
}
