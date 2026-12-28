import { OWLET } from '../config/rules/animals';
import { LAYER } from '../config/rules/engine';
// FireGrid, not Hazard: owlets read layer history (canopy/ground cell states).
import { CELL_BURNT, CELL_UNBURNED, type FireGrid } from './fire';
import { addAnimal, type FollowerState } from './followers';
import type { Rng } from '../kernel/rng';
import { deriveRng } from './rng';
import { SCHEDULED_SPECIES, SPECIES } from './species';
import type { Terrain } from './terrain';
import type { GameEvent } from './types';

/**
 * A2: the caller scheduler. It places animals of every `SCHEDULED_SPECIES` row (today only owlets) and
 * lets a `idleThreat: 'parent'` animal be fetched. Owns its own RNG stream so existing seeds keep their fire.
 */
export interface OwletState {
  readonly rng: Rng;
  /** Sim time of the next placement attempt, or null before `OWLET.FROM_M`. */
  nextAt: number | null;
}

interface OwletContext {
  followers: FollowerState;
  terrain: Terrain;
  fire: FireGrid;
  /** Metres run (score distance). */
  distance: number;
  foxX: number;
  /** Rightmost column burning as wildfire (`wildFrontX`; backburns don't count), −Infinity when none. */
  wildFrontX: number;
  time: number;
  events: GameEvent[];
}


export function createOwletState(seed: number): OwletState {
  // Its own stream keeps every seed's fire and director unchanged.
  return { rng: deriveRng(seed, 'owlets'), nextAt: null };
}

/** Unburnt tree columns 8–30 m ahead of the front and ≥ 6 m behind the fox (left to right). */
export function owletCandidates(terrain: Terrain, fire: FireGrid, frontX: number, foxX: number): number[] {
  const out: number[] = [];
  if (!Number.isFinite(frontX)) return out;
  const lo = Math.ceil(frontX + OWLET.AHEAD_OF_FRONT_MIN);
  const hi = Math.min(Math.floor(frontX + OWLET.AHEAD_OF_FRONT_MAX), Math.floor(foxX - OWLET.BEHIND_FOX_MIN));
  for (let c = lo; c <= hi; c++) {
    if (!terrain.treeAtCol(c)) continue;
    if (fire.isBurning(c) || fire.cellState(c, LAYER.CANOPY) !== CELL_UNBURNED || fire.cellState(c, LAYER.GROUND) !== CELL_UNBURNED) continue;
    out.push(c);
  }
  return out;
}

/** Place calling owlets on schedule, and let parents fetch any the fire reaches first. */
export function stepOwlets(s: OwletState, ctx: OwletContext): void {
  const { followers: f, fire, time, events } = ctx;

  for (const a of f.rabbits) {
    if (a.state !== 'idle' || SPECIES[a.kind].idleThreat !== 'parent') continue;
    const col = Math.floor(a.x);
    const reached = fire.isBurning(col) || fire.cellState(col, LAYER.GROUND) === CELL_BURNT;
    if (reached || a.x < ctx.foxX - OWLET.FORGET_BEHIND) {
      a.state = 'fetched';
      a.stateT = time;
      events.push({ type: 'owletRescuedByParent', id: a.id, x: a.x, species: a.kind });
    }
  }

  if (s.nextAt === null) {
    if (ctx.distance < OWLET.FROM_M) return;
    s.nextAt = time;
  }
  if (time < s.nextAt) return;
  const cands = owletCandidates(ctx.terrain, fire, ctx.wildFrontX, ctx.foxX);
  if (cands.length === 0) return; // retry next tick
  const col = cands[s.rng.int(0, cands.length - 1)] ?? cands[0];
  if (col === undefined) return;
  const x = col + 0.5;
  // Only draw a species when there is a choice, so a one-row list keeps the stream (and seeds) unchanged.
  const kind = SCHEDULED_SPECIES.length > 1 ? SCHEDULED_SPECIES[s.rng.int(0, SCHEDULED_SPECIES.length - 1)] : SCHEDULED_SPECIES[0];
  if (kind === undefined) return;
  const a = addAnimal(f, kind, x, ctx.terrain.heightAt(x), time);
  events.push({ type: 'owletCalling', id: a.id, x, behind: ctx.foxX - x, species: kind });
  s.nextAt = time + s.rng.range(OWLET.EVERY_MIN_S, OWLET.EVERY_MAX_S);
}
