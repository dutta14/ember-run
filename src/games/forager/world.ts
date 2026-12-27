import { moveBody, type BodyInput, type BodyState, type Load } from '../../kernel/body';
import type { HandSlot } from '../../kernel/carry';
import { createRng } from '../../kernel/rng';
import { runSystems, type System } from '../../kernel/system';
import { stepZones } from '../../kernel/zone';
import { basketLoad, gather, placeBushes, type Bush, type PickEvent } from './berries';
import { CAMP_RULE, placeCamps, type Camp, type CampCtx, type CampEvent } from './camp';
import { ForagerGround } from './ground';
import { Nightfall } from './night';
import { FORAGER_BODY, NIGHT } from './tuning';

/** The forager's own events over the kernel's `BaseEvent`; `lowStamina` is the one `moveBody` pushes. */
export type ForagerEvent = PickEvent | CampEvent | { readonly type: 'lowStamina' } | { readonly type: 'runOver' };

const START_X = 4;
const GENERATE_AHEAD = 40;
/** Stream salts, so the ground and the bushes draw from their own seeded sequences. */
const GROUND_SALT = 0x6a09e667;
const BUSH_SALT = 0x3c6ef372;
/** No buttons held: the body still runs on by itself. */
export const IDLE: Readonly<BodyInput> = {
  right: false, left: false, jumpHeld: false, jumpPressed: false, dashPressed: false,
};

function createBody(x: number, y: number): BodyState {
  return {
    x, y, prevX: x, prevY: y, vx: 0, vy: 0, grounded: true, stamina: 1, dashT: 0, jumpHoldT: 0, jumpHolding: false,
    coyoteT: 0, bufferT: 0, facing: 1, maxX: x, jumps: 0, dashes: 0, lands: 0, landImpact: 0, landSlope: 0,
    landClean: false,
  };
}

/** A headless forager run: gather berries into the basket, carry them to a camp, outrun the night. */
export class ForagerWorld implements CampCtx {
  readonly ground: ForagerGround;
  readonly night = new Nightfall();
  readonly body: BodyState;
  readonly hand: HandSlot<number> = { carried: null };
  readonly load: Load = { speed: 1, jump: 1 };
  readonly bushes: Bush[];
  readonly camps: Camp[] = placeCamps();
  readonly events: ForagerEvent[] = [];
  input: Readonly<BodyInput> = IDLE;
  score = 0;
  /** Seconds of darkness taken so far, weighted by exposure; the run ends at `NIGHT.CHILL_MAX`. */
  chill = 0;
  steps = 0;
  over = false;

  constructor(seed: number) {
    this.ground = new ForagerGround(seed ^ GROUND_SALT);
    this.bushes = placeBushes(createRng(seed ^ BUSH_SALT));
    this.ground.ensure(START_X + GENERATE_AHEAD);
    this.body = createBody(START_X, this.ground.heightAt(START_X));
  }

  step(input: BodyInput, dt: number): void {
    if (this.over) return;
    this.steps++;
    this.input = input;
    runSystems(FORAGER_SYSTEMS, this, dt);
  }
}

/** The forager's step, in order. One shared list of stateless systems; the world is the ctx. */
const FORAGER_SYSTEMS: readonly System<ForagerWorld>[] = [
  { id: 'ground', step: (w) => w.ground.ensure(w.body.x + GENERATE_AHEAD) },
  {
    id: 'move',
    step: (w, dt) => {
      moveBody(w.body, w.input, w.ground, FORAGER_BODY, basketLoad(w.hand.carried ?? 0, w.load), dt, w.events);
    },
  },
  { id: 'gather', step: (w) => gather(w.body, w.hand, w.bushes, w.events) },
  { id: 'camps', step: (w, dt) => stepZones(w.camps, CAMP_RULE, w, dt) },
  { id: 'night', step: (w, dt) => w.night.step(dt) },
  {
    id: 'chill',
    step: (w, dt) => {
      w.chill += w.night.exposureAt(w.body.x, NIGHT.REACH, 0) * dt;
      if (w.chill < NIGHT.CHILL_MAX) return;
      w.over = true;
      w.events.push({ type: 'runOver' });
    },
  },
];
