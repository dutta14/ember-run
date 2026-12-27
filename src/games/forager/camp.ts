import type { BodyState } from '../../kernel/body';
import { drop, type HandSlot } from '../../kernel/carry';
import type { EventSink } from '../../kernel/events';
import type { Hazard } from '../../kernel/hazard';
import { inZone, type DropZone, type ZoneOutcome, type ZoneRule } from '../../kernel/zone';
import { BASKET, CAMP } from './tuning';

/** A camp takes one basket. `outcome` is final once it leaves `'pending'`. */
export interface Camp extends DropZone {
  outcome: ZoneOutcome;
}

export type CampEvent =
  | { readonly type: 'delivered'; readonly berries: number; readonly points: number }
  | { readonly type: 'campLost'; readonly x0: number };

/** What the camp rule reads and writes. */
export interface CampCtx {
  readonly body: BodyState;
  readonly hand: HandSlot<number>;
  readonly night: Hazard;
  readonly events: EventSink<CampEvent>;
  score: number;
}

export function placeCamps(): Camp[] {
  const camps: Camp[] = [];
  for (let x = CAMP.FIRST; x < CAMP.COURSE; x += CAMP.EVERY) {
    camps.push({ x0: x, x1: x + CAMP.WIDTH, outcome: 'pending' });
  }
  return camps;
}

/**
 * The forager's zone rule: an open camp is lost once the night reaches its span, and otherwise takes the basket the
 * moment the forager is inside it with berries. A settled camp reports `'pending'` (nothing new) from then on.
 */
export const CAMP_RULE: ZoneRule<Camp, CampCtx> = {
  resolve(camp, ctx) {
    if (camp.outcome !== 'pending') return 'pending';
    if (ctx.night.activeInRange(camp.x0, camp.x1)) return 'failed';
    return ctx.hand.carried !== null && inZone(camp, ctx.body.x) ? 'delivered' : 'pending';
  },
  settle(camp, outcome, ctx) {
    camp.outcome = outcome;
    if (outcome === 'failed') {
      ctx.events.push({ type: 'campLost', x0: camp.x0 });
      return;
    }
    const berries = drop(ctx.hand, true) ?? 0;
    ctx.score += berries * BASKET.POINTS;
    ctx.events.push({ type: 'delivered', berries, points: berries * BASKET.POINTS });
  },
};
