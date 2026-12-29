import { UI } from '../config/ui/hud';
import type { GameEvent, Input } from '../sim/types';
import { SPECIES } from '../sim/species';
import { World } from '../sim/world';
import type { Autopilot } from './autopilot';
import type { InputController } from './input';
import { completedObjectives, type Progress } from './progress';

function randomSeed(): number {
  try {
    const a = new Uint32Array(1);
    crypto.getRandomValues(a);
    return a[0] ?? 1;
  } catch {
    return (Math.random() * 0xffffffff) >>> 0;
  }
}

/** The current run: its world, the debug autopilot, and the facts hints and the run-over screen need. */
export class RunState {
  world: World;
  autopilot: Autopilot | null = null;
  jumped = false;
  dashed = false;
  /** M4 T1 hints: sim time the first deer joined this run, and whether a parent owl has swooped. */
  firstTramplerJoinT: number | null = null;
  parentFetched = false;
  /** Frame time (ms) the run ended, for the run-over screen delay; -1 while running. */
  overAtMs = -1;
  overHandled = false;

  constructor(
    private readonly seed: number | null,
    private readonly progress: Progress,
    private readonly feel: boolean,
  ) {
    this.world = this.newWorld();
  }

  private newWorld(): World {
    return new World({ seed: this.seed ?? randomSeed(), completedObjectives: completedObjectives(this.progress), feel: this.feel });
  }

  /** A new world for the next run (and no autopilot). */
  fresh(): void {
    this.world = this.newWorld();
    this.autopilot = null;
  }

  /** Forget this run's facts (a run is starting). */
  resetFacts(): void {
    this.overAtMs = -1;
    this.overHandled = false;
    this.jumped = false;
    this.dashed = false;
    this.firstTramplerJoinT = null;
    this.parentFetched = false;
  }

  /** Input for the next step of `w`: the autopilot's, or the player's. */
  sample(w: World, input: InputController): Readonly<Input> {
    const inp = this.autopilot ? this.autopilot.next(w) : input.sample();
    if (inp.jumpPressed) this.jumped = true;
    return inp;
  }

  /** The run just ended (at frame time `nowMs`). */
  markOver(nowMs: number): void {
    this.overHandled = true;
    this.overAtMs = nowMs;
  }

  /** The run-over screen is due: the delay after the run ended has passed. */
  overDue(nowMs: number): boolean {
    return this.overHandled && this.overAtMs >= 0 && nowMs - this.overAtMs >= UI.RUN_OVER_DELAY_MS;
  }

  afterStep(w: World): void {
    if (w.fox.dashT > 0) this.dashed = true;
  }

  onEvent(e: GameEvent): void {
    if (e.type === 'followerJoined') {
      if (SPECIES[e.species].trample !== null && this.firstTramplerJoinT === null) this.firstTramplerJoinT = this.world.time;
    } else if (e.type === 'owletRescuedByParent') this.parentFetched = true;
  }
}
