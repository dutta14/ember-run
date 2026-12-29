import { SIM } from '../../config/rules/engine';
import type { BodyInput } from '../../kernel/body';
import type { ZoneOutcome } from '../../kernel/zone';
import { ForagerWorld } from '../../games/forager/world';
import { readAction, type AgentEnv, type ForagerStats, type StepResult } from '../contract';
import { bodyObs, frontObs, groundObs, inWindow, spanObs, type BodyObs, type GroundObs } from '../observation';

/** 2 minutes. The night speeds up without limit and ends every run in about half that, so this is only a stop. */
export const FORAGER_MAX_STEPS = 7200;

type ForagerEntity =
  | { readonly kind: 'bush'; readonly dx: number; readonly berries: number }
  | { readonly kind: 'camp'; readonly dx: number; readonly dxEnd: number; readonly state: ZoneOutcome };

export interface ForagerObs {
  /** `basket`: berries carried, 0 when empty. */
  readonly self: BodyObs & { readonly chill: number; readonly basket: number };
  readonly ground: GroundObs;
  readonly front: number | null;
  readonly entities: readonly ForagerEntity[];
}

export class ForagerEnv implements AgentEnv<ForagerObs, BodyInput> {
  readonly game = 'forager';
  readonly actionKeys = ['right', 'left', 'jumpHeld', 'jumpPressed', 'dashPressed'] as const satisfies readonly (keyof BodyInput)[];
  private world: ForagerWorld | null = null;
  private startX = 0;

  constructor(readonly maxSteps: number = FORAGER_MAX_STEPS) {}

  reset(seed: number): ForagerObs {
    this.world = new ForagerWorld(seed);
    this.startX = this.world.body.x;
    return observe(this.world);
  }

  step(act: Partial<BodyInput>): StepResult<ForagerObs> {
    const w = this.running();
    if (this.isDone(w)) throw new Error('step after done: call reset first');
    const before = w.score;
    w.step(readAction<BodyInput>(this.actionKeys, act), SIM.DT);
    w.events.length = 0;
    return { obs: observe(w), reward: w.score - before, done: this.isDone(w) };
  }

  stats(): ForagerStats {
    const w = this.running();
    return {
      steps: w.steps,
      cause: w.over ? 'chill' : 'maxSteps',
      score: w.score,
      distance: Math.floor(w.body.maxX - this.startX),
      deliveries: w.camps.filter((c) => c.outcome === 'delivered').length,
      // Chill never falls, so its last value is its highest.
      chillMax: w.chill,
    };
  }

  private isDone(w: ForagerWorld): boolean {
    return w.over || w.steps >= this.maxSteps;
  }

  private running(): ForagerWorld {
    if (this.world === null) throw new Error('call reset first');
    return this.world;
  }
}

function observe(w: ForagerWorld): ForagerObs {
  const { x, y } = w.body;
  const entities: ForagerEntity[] = [];
  for (const b of w.bushes) if (inWindow(b.x - x)) entities.push({ kind: 'bush', dx: b.x - x, berries: b.berries });
  for (const c of w.camps) {
    const span = spanObs(c.x0, c.x1, x);
    if (span) entities.push({ kind: 'camp', ...span, state: c.outcome });
  }
  return {
    self: { ...bodyObs(w.body), chill: w.chill, basket: w.hand.carried ?? 0 },
    ground: groundObs(w.ground, x, y),
    front: frontObs(w.night.front(), x),
    entities,
  };
}
