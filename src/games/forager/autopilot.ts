import type { BodyInput, BodyState } from '../../kernel/body';
import type { HandSlot } from '../../kernel/carry';
import type { Ground } from '../../kernel/ground';
import type { Hazard } from '../../kernel/hazard';
import { createRng, type Rng } from '../../kernel/rng';
import type { Bush } from './berries';
import { BASKET, FORAGER_BODY } from './tuning';
import { IDLE } from './world';

/** How far ahead (m) a step down this deep counts as a ditch worth jumping. */
const DITCH_DROP = 0.6;
/** Dash once the dark is this close behind. */
const DASH_NEAR = 8;

/** What the bot reads: a `ForagerWorld`, or the same facts rebuilt from an agent's observation (M9.95). */
export interface AutopilotView {
  readonly body: Readonly<Pick<BodyState, 'x' | 'vx' | 'vy' | 'grounded' | 'stamina' | 'dashT'>>;
  readonly ground: Pick<Ground, 'heightAt' | 'isWater'>;
  readonly bushes: readonly Readonly<Bush>[];
  readonly hand: Readonly<HandSlot<number>>;
  readonly night: Pick<Hazard, 'front'>;
}

/**
 * A seeded bot: runs on, brakes to a stop at the next full bush when the basket is empty, jumps ponds and ditches
 * and dashes away from the dark. Its reaction distances are seeded, so some bushes and jumps are missed.
 */
export class Autopilot {
  private readonly rng: Rng;
  private readonly input: BodyInput = { ...IDLE };
  private jumpLook: number;
  private brakeSlack: number;

  constructor(seed: number) {
    this.rng = createRng(seed);
    this.jumpLook = this.rng.range(1, 2.5);
    this.brakeSlack = this.rng.range(-0.8, 1.6);
  }

  /** This step's input (one reused object). */
  next(w: AutopilotView): BodyInput {
    const { body, ground } = w;
    const ahead = body.x + this.jumpLook;
    const ditch = ground.heightAt(body.x) - ground.heightAt(ahead) > DITCH_DROP;
    const jump = body.grounded && (ditch || ground.isWater(Math.floor(ahead)));
    if (jump) this.jumpLook = this.rng.range(1, 2.5);
    const stopAt = (body.vx * body.vx) / (2 * FORAGER_BODY.BRAKE) + this.brakeSlack;
    let brake = false;
    for (let i = 0; i < w.bushes.length && w.hand.carried === null && body.vx > 0; i++) {
      const bush = w.bushes[i] as Bush;
      const dx = bush.x - body.x;
      if (bush.berries > 0 && dx >= -BASKET.REACH && dx <= stopAt) brake = true;
    }
    // A stop just ended (picked or missed): the next one gets a fresh reaction.
    if (!brake && this.input.left) this.brakeSlack = this.rng.range(-0.8, 1.6);
    const front = w.night.front();
    const canDash = body.dashT === 0 && body.stamina >= FORAGER_BODY.DASH_COST;
    this.input.left = brake;
    this.input.right = !brake;
    this.input.jumpPressed = jump;
    this.input.jumpHeld = jump || (this.input.jumpHeld && body.vy > 0);
    this.input.dashPressed = !brake && canDash && front !== null && body.x - front < DASH_NEAR;
    return this.input;
  }
}
