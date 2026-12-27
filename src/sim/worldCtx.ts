import type { EmberState } from './embers';
// FireGrid, not Hazard: the world's systems own and step the fire.
import type { FireGrid } from './fire';
import type { FollowerState } from './followers';
import type { RefugeRegistry } from './refugeRegistry';
import type { ScoreState } from './scoring';
import type { GameEvent } from './types';

/** The world state its rules read and write (`World` implements it; rule modules never import `World`). */
export interface WorldState {
  readonly fire: FireGrid;
  readonly embers: EmberState;
  readonly followers: FollowerState;
  readonly refuges: RefugeRegistry;
  readonly score: ScoreState;
  /** This step's event buffer (`drainEvents` swaps it, so read it through the world every time). */
  readonly events: GameEvent[];
  readonly time: number;
}

/** One per world, built in its constructor and reused every step: the world and this step's sampled scalars. */
export interface WorldCtx {
  readonly w: WorldState;
  /** The effective wind, sampled after the weather steps. */
  wind: number;
  /** The wildfire front (`wildFrontX`), sampled once after the embers step. */
  wildFront: number;
}
