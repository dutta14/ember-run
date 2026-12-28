import type { BodyInput } from '../../kernel/body';
import { createRng, type Rng } from '../../kernel/rng';
import { Autopilot, type AutopilotView } from '../../games/forager/autopilot';
import { BASKET, FORAGER_BODY } from '../../games/forager/tuning';
import type { Policy } from '../contract';
import { columnAt, type GroundObs } from '../observation';
import type { ForagerObs } from './env';

type ForagerPolicy = Policy<ForagerObs, BodyInput>;

/** Keeps the random policy's draws apart from the world's own streams for the same seed. */
const RANDOM_SALT = 0x510e527f;

/** Ground height at `p`, metres from the first sample (interpolated, as `Ground.heightAt`). */
function heightAt(ground: GroundObs, p: number): number {
  const i = Math.floor(p);
  const a = ground.height[i] ?? 0;
  return a + ((ground.height[i + 1] ?? a) - a) * (p - i);
}

/** The observation as the bot's view, with x measured from the first ground sample so columns stay whole numbers. */
function viewOf(obs: ForagerObs): AutopilotView {
  const { self, ground, front } = obs;
  const x = -ground.dx;
  return {
    body: { x, vx: self.vx, vy: self.vy, grounded: self.grounded, stamina: self.stamina, dashT: self.dashing ? 1 : 0 },
    ground: { heightAt: (p) => heightAt(ground, p), isWater: (col) => ground.water[col] === true },
    bushes: obs.entities.flatMap((e) => (e.kind === 'bush' ? [{ x: x + e.dx, berries: e.berries }] : [])),
    hand: { carried: self.basket === 0 ? null : self.basket },
    night: { front: () => (front === null ? null : x + front) },
  };
}

/** The M9.5 seeded bot, fed from the observation. */
export function autopilot(): ForagerPolicy {
  let bot = new Autopilot(0);
  return {
    name: 'autopilot',
    reset: (seed) => {
      bot = new Autopilot(seed);
    },
    act: (obs) => ({ ...bot.next(viewOf(obs)) }),
  };
}

/** Runs on, jumping and dashing at random. */
export function random(): ForagerPolicy {
  let rng: Rng = createRng(RANDOM_SALT);
  return {
    name: 'random',
    reset: (seed) => {
      rng = createRng(seed ^ RANDOM_SALT);
    },
    act: () => ({ right: true, jumpPressed: rng.chance(0.02), jumpHeld: rng.chance(0.5), dashPressed: rng.chance(0.005) }),
  };
}

const LOOK = 1.5;
const DROP = 0.6;
const STOP_SLACK = 0.5;
const DASH_NEAR = 8;

/**
 * Stops at every full bush in reach, jumps water and drops, dashes when the dark is close. Stateless on purpose:
 * `scripts/agents/sample_agent.py` is the same policy line for line, so change both together.
 */
export function greedy(): ForagerPolicy {
  return {
    name: 'greedy',
    reset: () => {},
    act: ({ self, ground, front, entities }) => {
      const stopAt = (self.vx * self.vx) / (2 * FORAGER_BODY.BRAKE) + STOP_SLACK;
      let brake = false;
      for (const e of entities) {
        if (e.kind === 'bush' && e.berries > 0 && self.basket === 0 && e.dx >= -BASKET.REACH && e.dx <= stopAt) brake = true;
      }
      const i = columnAt(ground, LOOK);
      const jump = self.grounded && (ground.water[i] === true || (ground.height[i] ?? 0) < -DROP);
      const canDash = !self.dashing && self.stamina >= FORAGER_BODY.DASH_COST;
      return {
        right: !brake,
        left: brake,
        jumpHeld: jump || self.vy > 0,
        jumpPressed: jump,
        dashPressed: !brake && canDash && front !== null && front > -DASH_NEAR,
      };
    },
  };
}
