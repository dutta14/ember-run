import type { ZoneRule } from '../kernel/zone';
import { latestShelterT, resolveSheltered, shelteredWeight } from './followers';
import { closeCallPoints, refugeBankPoints, stepRefuge, type Refuge } from './refuges';
import type { WorldCtx, WorldState } from './worldCtx';

/**
 * Ember Run's drop-zone rule: a refuge is delivered (banked) when the fire passes or by its timeout, and fails when the
 * fire overwhelms it first (`stepRefuge`). Commit reservations (`refugeCommit`), carried riders bypassing capacity and
 * meadows qualifying while they smoulder (`meadow`) stay in their own modules.
 */
export const REFUGE_ZONE: ZoneRule<Refuge, WorldCtx> = {
  resolve(r, c, dt) {
    const outcome = stepRefuge(r, c.w.fire, c.w.embers.backburns, c.wind, dt, c.wildFront, c.w.time - latestShelterT(c.w.followers, r.def.id));
    return outcome === 'banked' ? 'delivered' : outcome ?? 'pending';
  },
  settle(r, outcome, { w }) {
    const id = r.def.id;
    if (outcome === 'failed') {
      const n = resolveSheltered(w.followers, id, 'scattered', w.time);
      w.score.ranOff += n;
      w.events.push({ type: 'refugeFailed', refugeId: id, n, kind: r.def.kind });
      return;
    }
    const weight = shelteredWeight(w.followers, id);
    const n = resolveSheltered(w.followers, id, 'banked', w.time);
    const points = refugeBankPoints(r, weight, r.protected);
    w.score.saved += n;
    w.score.bankPoints += points;
    if (r.protected) w.score.refugesProtected++;
    w.events.push({ type: 'refugeBanked', refugeId: id, n, protected: r.protected, points, kind: r.def.kind });
    const cc = closeCallPoints(r);
    if (cc > 0) w.events.push({ type: 'refugeCloseCall', refugeId: id, kind: r.def.kind, points: cc });
  },
};

/**
 * A committed animal reached refuge `refugeId`: it shelters there, or, if the refuge already resolved, a straggler is
 * banked with it (no second protection bonus) or scatters from the failed one. Synchronous, inside the followers step.
 */
export function arrive(w: WorldState, refugeId: number): void {
  const r = w.refuges.get(refugeId);
  if (!r) return;
  if (r.state === 'idle') r.state = 'sheltering';
  if (r.state === 'banked') {
    const weight = shelteredWeight(w.followers, refugeId);
    const n = resolveSheltered(w.followers, refugeId, 'banked', w.time);
    const points = refugeBankPoints(r, weight, false);
    w.score.saved += n;
    w.score.bankPoints += points;
    w.events.push({ type: 'refugeBanked', refugeId, n, protected: r.protected, points, kind: r.def.kind });
    return;
  }
  if (r.state === 'failed') {
    for (const rabbit of w.followers.rabbits) {
      if (rabbit.state === 'sheltered' && rabbit.refugeId === refugeId) {
        rabbit.state = 'scattered';
        rabbit.stateT = w.time;
        w.events.push({ type: 'followerScattered', id: rabbit.id, species: rabbit.kind });
      }
    }
    return;
  }
  r.count++;
  w.events.push({ type: 'sheltered', refugeId, n: r.count, kind: r.def.kind });
}
