import type { ObjectiveId } from '../config/rules/world';
import type { BodyTuning } from '../kernel/body';
import type { Rng } from '../kernel/rng';
import type { DirectorState } from './director';
import type { EmberState } from './embers';
// FireGrid, not Hazard: the world's systems own and step the fire.
import type { FireGrid } from './fire';
import type { FollowerState } from './followers';
import type { FoxState } from './fox';
import type { MeadowState } from './meadow';
import type { OwletState } from './owlets';
import type { RefugeRegistry } from './refugeRegistry';
import type { ScoreState } from './scoring';
import type { SmokeState } from './smoke';
import type { Terrain } from './terrain';
import type { GameEvent, Input } from './types';
import type { WeatherState } from './weather';

/** The world state its systems read and write (`World` implements it; rule modules never import `World`). */
export interface WorldState {
  readonly terrain: Terrain;
  readonly fire: FireGrid;
  readonly fox: FoxState;
  readonly body: BodyTuning;
  readonly embers: EmberState;
  readonly followers: FollowerState;
  readonly refuges: RefugeRegistry;
  readonly meadows: MeadowState;
  readonly director: DirectorState;
  readonly score: ScoreState;
  readonly rng: Rng;
  readonly weather: WeatherState;
  readonly smoke: SmokeState;
  readonly owlets: OwletState;
  readonly completed: Set<ObjectiveId>;
  readonly completedThisRun: ObjectiveId[];
  /** This step's event buffer (`drainEvents` swaps it, so read it through the world every time). */
  readonly events: GameEvent[];
  readonly time: number;
  /** Rightmost burning column, or the director's last front once the fire is out. */
  readonly frontX: number;
  /** The director's base wind with the current shift applied. */
  readonly wind: number;
  leftmostShelterX0(): number | null;
}

/** One per world, built in its constructor and reused every step: the world, this step's input and sampled scalars. */
export interface WorldCtx {
  readonly w: WorldState;
  /** This step's input (assigned by `World.step`, never wrapped). */
  input: Readonly<Input>;
  /** The effective wind, sampled after the weather steps. */
  wind: number;
  /** Visibility smoke at the fox, sampled after the fire steps. */
  smoke: number;
  /** The wildfire front (`wildFrontX`), sampled once after the embers step. */
  wildFront: number;
  /** Where refuge `id`'s committed animals shelter (its kind's `shelterZone`) and the surface they rest on. */
  readonly refugeSpan: (id: number) => { x0: number; x1: number; waterY: number } | null;
  readonly onArrive: (refugeId: number) => void;
  readonly onEscape: (refugeId: number, n: number) => void;
}
