import { commitLine, dismountCarried, hasAnimals, type FollowerState } from './followers';
import type { FoxState } from './fox';
import type { RefugeRegistry } from './refugeRegistry';
import { acceptsCommits, type Refuge } from './refuges';
import { rulesOf, REFUGE_RULES } from './refugeKinds';
import { SPECIES } from './species';
import type { GameEvent } from './types';

/** Animals at or on their way to refuge `id` right now (committed or sheltered there). */
export function occupancy(followers: Readonly<FollowerState>, id: number): number {
  let n = 0;
  for (const a of followers.rabbits) if (a.refugeId === id && (a.state === 'committed' || a.state === 'sheltered')) n++;
  return n;
}

/**
 * Room left for animals from the line: the kind's capacity less the line animals present
 * (scattered ones free room). Carried animals that dismounted there need no room (A3).
 */
export function capacityLeft(r: Refuge, followers: Readonly<FollowerState>): number {
  let used = 0;
  for (const a of followers.rabbits) {
    if (a.refugeId === r.def.id && (a.state === 'committed' || a.state === 'sheltered') && !SPECIES[a.kind].carried) used++;
  }
  return Math.max(0, REFUGE_RULES[r.def.kind].capacity - used);
}

/**
 * Commit the line to the refuge under the fox when its kind's stance has held for its hold
 * time (A5, A7). A refuge with a capacity takes the front of the line; the rest keep following
 * and `refugeFull` fires once. Carried animals dismount on top and need no room (A3).
 * Returns the refuge id committed to this step, or null.
 */
export function stepCommit(
  refuges: RefugeRegistry,
  fox: Readonly<FoxState>,
  followers: FollowerState,
  time: number,
  dt: number,
  events: GameEvent[],
): number | null {
  const r = refuges.atCol(Math.floor(fox.x));
  for (const o of refuges) if (o !== r) o.commitT = 0;
  if (!r) return null;
  const def = r.def;
  const rules = rulesOf(def);
  if (!rules.canCommit(fox, def)) {
    r.commitT = 0;
    return null;
  }
  const open = acceptsCommits(r) && hasAnimals(followers);
  if (r.commitT === 0 && open) events.push({ type: 'refugeEntered', refugeId: def.id, kind: def.kind });
  r.commitT += dt;
  if (r.commitT < rules.commitHoldS - 1e-9 || !open) return null;
  const n = commitLine(followers, def.id, time, capacityLeft(r, followers));
  const carried = dismountCarried(followers, def.id, time);
  const left = followers.line.length;
  if (left > 0 && !r.fullNotified) {
    r.fullNotified = true;
    events.push({ type: 'refugeFull', refugeId: def.id, kind: def.kind, n, left });
  }
  return n + carried > 0 ? def.id : null;
}
