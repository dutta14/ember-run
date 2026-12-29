import { REFUGE_KINDS } from '../config/rules/animals';
import { burntBy, wildFrontX } from './burnKind';
// FireGrid, not Hazard: meadows read burn provenance and timing (burntAt, fire clock).
import type { FireGrid } from './fire';
import type { FollowerState } from './followers';
import { occupancy } from './refugeCommit';
import type { RefugeRegistry } from './refugeRegistry';
import type { RefugeDef, Terrain } from './terrain';
import type { GameEvent } from './types';

const M = REFUGE_KINDS.meadow;

/**
 * A6: the burnt-meadow span nearest the fox, or null. A span qualifies when it is ≥ MIN_W
 * columns whose ground has burnt out, none burning, no refuge in it (water and rock have no
 * fuel so never burn), ≥ BACKBURN_SHARE burnt by backburn, right of the wildfire front and
 * within FOX_RANGE of the fox. Pure: reads the grid and registry, changes nothing.
 */
export function findMeadow(fire: FireGrid, terrain: Terrain, foxX: number, frontX: number, refuges: RefugeRegistry): RefugeDef | null {
  const lo = Math.max(fire.activeMin, Math.floor(frontX) + 1);
  const hi = Math.min(fire.activeMax, Math.floor(foxX + M.FOX_RANGE));
  let best: { x0: number; x1: number; d: number } | null = null;
  let runStart = lo;
  let back = 0;
  for (let c = lo; c <= hi + 1; c++) {
    const by = c <= hi && !fire.isBurning(c) && refuges.atCol(c) === null ? burntBy(fire, c) : null;
    if (by !== null) {
      if (by === 'backburn') back++;
      continue;
    }
    const x0 = runStart;
    const x1 = c;
    const w = x1 - x0;
    runStart = c + 1;
    const share = w > 0 ? back / w : 0;
    back = 0;
    if (w < M.MIN_W || share < M.BACKBURN_SHARE) continue;
    const d = foxX < x0 ? x0 - foxX : foxX >= x1 ? foxX - x1 : 0;
    if (d > M.FOX_RANGE) continue;
    if (!best || d < best.d) best = { x0, x1, d };
  }
  if (!best) return null;
  let burntAt = -Infinity;
  for (let c = best.x0; c < best.x1; c++) burntAt = Math.max(burntAt, fire.burntAt[c - fire.minCol] ?? -Infinity);
  const y = terrain.heightAt((best.x0 + best.x1) / 2);
  return {
    kind: 'meadow',
    id: refuges.peekRuntimeId(),
    x0: best.x0,
    x1: best.x1,
    bedY: y,
    waterY: y,
    burntAt: Number.isFinite(burntAt) ? burntAt : fire.time,
  };
}

export interface MeadowState {
  /** The one active (idle or sheltering) meadow, or null (A6: at most one). */
  activeId: number | null;
  sinceCheck: number;
}

export function createMeadowState(): MeadowState {
  return { activeId: null, sinceCheck: 0 };
}

/**
 * The meadow lifecycle, every DETECT_EVERY seconds: free the slot once the active meadow banks or
 * fails; retire an idle one nobody is heading to silently when the wildfire front passes `x1` or the fox is
 * RETIRE_BEHIND_FOX right of it (PM AC33); otherwise look for a new one.
 */
export function stepMeadows(
  s: MeadowState,
  refuges: RefugeRegistry,
  fire: FireGrid,
  terrain: Terrain,
  foxX: number,
  followers: Readonly<FollowerState>,
  dt: number,
  events: GameEvent[],
  front: number = wildFrontX(fire),
): void {
  s.sinceCheck += dt;
  if (s.sinceCheck < M.DETECT_EVERY - 1e-9) return;
  s.sinceCheck = 0;
  if (s.activeId !== null) {
    const r = refuges.get(s.activeId);
    if (!r || r.state === 'banked' || r.state === 'failed') s.activeId = null;
    else if (r.state === 'idle' && occupancy(followers, r.def.id) === 0 && (front >= r.def.x1 || foxX > r.def.x1 + M.RETIRE_BEHIND_FOX)) {
      refuges.remove(r.def.id);
      s.activeId = null;
    }
    return;
  }
  const def = findMeadow(fire, terrain, foxX, front, refuges);
  if (!def) return;
  refuges.add(def);
  s.activeId = def.id;
  events.push({ type: 'meadowQualified', refugeId: def.id, x0: def.x0, x1: def.x1 });
}
