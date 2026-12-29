import { SIM } from '../../config/rules/engine';
import { FOX } from '../../config/rules/fox';
import { createRng, type Rng } from '../../kernel/rng';
import type { Input } from '../../sim/types';
import type { Policy } from '../contract';
import { columnAt } from '../observation';
import type { EmberEntity, EmberObs } from './env';

type EmberPolicy = Policy<EmberObs, Input>;
type RefugeObs = Extract<EmberEntity, { kind: 'refuge' }>;

/** Keeps the random policy's draws apart from the world's own streams for the same seed. */
const RANDOM_SALT = 0x9b05688c;

/** Runs on, jumping, dashing and dropping embers at random. */
export function random(): EmberPolicy {
  let rng: Rng = createRng(RANDOM_SALT);
  return {
    name: 'random',
    reset: (seed) => {
      rng = createRng(seed ^ RANDOM_SALT);
    },
    act: () => ({
      right: true,
      jumpPressed: rng.chance(0.02),
      jumpHeld: rng.chance(0.5),
      dashPressed: rng.chance(0.005),
      emberPressed: rng.chance(0.005),
    }),
  };
}

const steps = (seconds: number): number => Math.round(seconds / SIM.DT);
/** Drop the ember this far (m) before the refuge. */
const DROP_AT = 12;
/** Leap a stream or rock from this far (m) before its edge. */
const LEAP = { FROM: 2.4, TO: 0.6 };
/** Standing in a refuge sends the line in at once, so a short stop is enough to be sure of the footing. */
const SHELTER = steps(0.5);
/** A second try at a refused drop waits this long, like a player pressing again. */
const DROP_AGAIN = steps(0.5);
const JUMP_HOLD = steps(0.3);
/** Dash away from flames this close (m), keeping enough stamina to leap the next stream. */
const DASH_NEAR = 10;
const DASH_SPARE = 0.6;

/**
 * A fair scripted player (decision 8): it sees only the observation. Embers come from running through a drift or
 * past the flames, as a player's do. With animals in tow it backburns before the next stream or rock, stops in it so
 * they shelter, then runs on. With none it leaps them.
 */
export function autopilot(): EmberPolicy {
  let phase: 'running' | 'sheltering' | 'leaving' = 'running';
  let sheltered = 0;
  let dropWait = 0;
  let air = 0;
  let started = false;

  const reset = (): void => {
    phase = 'running';
    sheltered = 0;
    dropWait = 0;
    air = 0;
    started = false;
  };

  const act = (obs: EmberObs): Partial<Input> => {
    const { self, ground, front, entities } = obs;
    const refuges = entities.filter((e): e is RefugeObs => e.kind === 'refuge' && e.refuge !== 'meadow');
    const following = entities.some((e) => e.kind === 'animal' && e.state === 'following');
    const under = refuges.find((r) => r.dx <= 0 && r.dxEnd > 0) ?? null;
    const usable = (r: RefugeObs): boolean => r.state === 'idle' || r.state === 'sheltering';
    const target = phase !== 'leaving' && (following || self.owlets > 0) ? refuges.find((r) => r.dxEnd > 0 && usable(r)) : undefined;
    dropWait = Math.max(0, dropWait - 1);
    air = self.grounded ? 0 : air + 1;

    if (phase === 'leaving' && under === null) phase = 'running';
    if (phase === 'running' && self.grounded && under !== null && under === target && under.dx <= -0.5) {
      phase = 'sheltering';
      sheltered = 0;
    }
    if (phase === 'sheltering') {
      sheltered++;
      if (under !== null && sheltered < SHELTER) return { left: self.vx > 0.2 || under.dx + under.dxEnd < 0 };
      phase = 'leaving';
    }

    const drop = self.ember && dropWait === 0 && target !== undefined && target.dx > 0 && target.dx <= DROP_AT;
    if (drop) dropWait = DROP_AGAIN;
    const leap = self.grounded && refuges.some((r) => r !== target && r.dx >= LEAP.TO && r.dx <= LEAP.FROM);
    // Climb out of water it isn't sheltering in, and over bumps that stop it.
    const wading = under !== target && ground.water[columnAt(ground, 0)] === true;
    const stuck = self.grounded && started && (wading || self.vx < 1.5);
    started ||= self.vx >= 1.5;
    const flee = front !== null && front < 0 && front > -DASH_NEAR && self.stamina >= DASH_SPARE;
    const jump = leap || stuck;
    return {
      right: true,
      jumpPressed: jump,
      jumpHeld: jump || (!self.grounded && self.vy > 0 && air < JUMP_HOLD),
      dashPressed: !self.dashing && ((leap && self.stamina >= FOX.DASH_COST) || flee),
      emberPressed: drop,
    };
  };

  return { name: 'autopilot', reset, act };
}
