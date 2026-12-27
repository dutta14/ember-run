import type { BodyState, Load } from '../../kernel/body';
import { take, type HandSlot } from '../../kernel/carry';
import type { EventSink } from '../../kernel/events';
import type { Rng } from '../../kernel/rng';
import { BASKET, CAMP } from './tuning';

/** A berry bush at column x; `berries` drops to 0 once picked. */
export interface Bush {
  readonly x: number;
  berries: number;
}

export type PickEvent = { readonly type: 'picked'; readonly berries: number };

/** Bushes along the whole course, seeded. */
export function placeBushes(rng: Rng): Bush[] {
  const bushes: Bush[] = [];
  for (let x = BASKET.FIRST; x < CAMP.COURSE; x += rng.int(BASKET.GAP_MIN, BASKET.GAP_MAX)) {
    bushes.push({ x, berries: rng.int(BASKET.MIN, BASKET.MAX) });
  }
  return bushes;
}

/** What a basket of `berries` does to the body, written into `out` (no allocation). */
export function basketLoad(berries: number, out: Load): Load {
  out.speed = Math.max(BASKET.LOAD_FLOOR, 1 - BASKET.SPEED_PER * berries);
  out.jump = Math.max(BASKET.LOAD_FLOOR, 1 - BASKET.JUMP_PER * berries);
  return out;
}

/** Strip the first bush in reach into the empty basket, if the body is on the ground and nearly stopped. */
export function gather(
  body: BodyState,
  basket: HandSlot<number>,
  bushes: readonly Bush[],
  events: EventSink<PickEvent>,
): void {
  if (basket.carried !== null || !body.grounded || Math.abs(body.vx) > BASKET.PICK_SPEED) return;
  for (let i = 0; i < bushes.length; i++) {
    const bush = bushes[i] as Bush;
    if (bush.berries === 0 || Math.abs(bush.x - body.x) > BASKET.REACH) continue;
    take(basket, bush.berries);
    events.push({ type: 'picked', berries: bush.berries });
    bush.berries = 0;
    return;
  }
}
