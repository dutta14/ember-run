import { LAYERS } from '../config/rules/engine';
import { EMBER } from '../config/rules/fox';
import { drop, take, type HandSlot } from '../kernel/carry';
// FireGrid, not Hazard: embers ignite cells and read their fuel and state.
import { CELL_UNBURNED, KIND_BACKBURN, type FireGrid } from './fire';
import type { FoxState } from './fox';
import type { Terrain } from './terrain';
import type { GameEvent } from './types';

export interface Drift {
  id: number;
  x: number;
  y: number;
  groundY: number;
  landed: boolean;
  /** Seconds spent smouldering on the ground. */
  smolderT: number;
  bornT: number;
}

export interface CarriedEmber {
  life: number;
  fadingAnnounced: boolean;
}

export interface Backburn {
  x: number;
  t: number;
}

/** The fox's mouth is a `HandSlot`: `carried` is the ember held, or null. */
export interface EmberState extends HandSlot<CarriedEmber> {
  drifts: Drift[];
  backburns: Backburn[];
  nextDriftId: number;
  /** Seconds until another "no ember in reach" may be emitted. */
  noEmberCooldown: number;
  /** Seconds after a drop before auto-pickup re-arms, so the fox doesn't re-grab its own backburn. */
  repickLock: number;
}

export function createEmbers(): EmberState {
  return { carried: null, drifts: [], backburns: [], nextDriftId: 1, noEmberCooldown: 0, repickLock: 0 };
}

export const FOX_MOUTH_Y = 0.45;

/**
 * Index of a drift the fox is touching, or −1. The reach is a column: up to DRIFT_REACH_ABOVE over the
 * fox's mouth, and DRIFT_REACH_BELOW under it, so jumping over a landed drift still takes it (M4.9).
 */
function touchingDrift(state: EmberState, fox: FoxState): number {
  for (let i = 0; i < state.drifts.length; i++) {
    const d = state.drifts[i];
    if (!d) continue;
    const dy = d.y - (fox.y + FOX_MOUTH_Y);
    if (Math.abs(d.x - fox.x) <= EMBER.DRIFT_TOUCH && dy <= EMBER.DRIFT_REACH_ABOVE && dy >= -EMBER.DRIFT_REACH_BELOW) return i;
  }
  return -1;
}

/** What the fox would pick up right now on contact, if anything. Pickup is automatic (M4.9); E only drops. */
function emberSource(state: EmberState, fox: FoxState, terrain: Terrain, fire: FireGrid): 'fire' | 'drift' | null {
  if (state.carried || terrain.isWater(Math.floor(fox.x))) return null;
  if (touchingDrift(state, fox) >= 0) return 'drift';
  if (fire.burningWithin(fox.x, EMBER.PICKUP_RADIUS)) return 'fire';
  return null;
}

function removeDrift(state: EmberState, i: number): void {
  const last = state.drifts.length - 1;
  if (i !== last) state.drifts[i] = state.drifts[last] as Drift;
  state.drifts.length = last;
}

/** Lowest layer at `col` that is unburned and has fuel, or −1. */
function lowestFuelLayer(fire: FireGrid, col: number): number {
  for (let l = 0; l < LAYERS; l++) {
    if (fire.cellState(col, l) === CELL_UNBURNED && fire.cellFuel(col, l) > 0) return l;
  }
  return -1;
}

export function spawnDrift(state: EmberState, x: number, terrain: Terrain, time: number): Drift | null {
  if (state.drifts.length >= EMBER.MAX_DRIFTS) return null;
  let col = Math.floor(x);
  let guard = 0;
  while (terrain.isWater(col) && guard++ < 20) col--;
  if (terrain.isWater(col)) return null;
  const dx = col + 0.5;
  const groundY = terrain.heightAt(dx);
  const drift: Drift = {
    id: state.nextDriftId++,
    x: dx,
    y: groundY + EMBER.DRIFT_START_HEIGHT,
    groundY,
    landed: false,
    smolderT: 0,
    bornT: time,
  };
  state.drifts.push(drift);
  return drift;
}

export function stepEmbers(
  state: EmberState,
  fox: FoxState,
  emberPressed: boolean,
  terrain: Terrain,
  fire: FireGrid,
  time: number,
  dt: number,
  events: GameEvent[],
): void {
  state.noEmberCooldown = Math.max(0, state.noEmberCooldown - dt);
  state.repickLock = Math.max(0, state.repickLock - dt);

  if (emberPressed) {
    if (state.carried) {
      const col = Math.floor(fox.x);
      if (!fire.isBurning(col)) {
        const layer = lowestFuelLayer(fire, col);
        // The drop is accepted only if the backburn lights; a refused drop keeps the ember.
        if (drop(state, layer >= 0 && fire.ignite(col, layer, KIND_BACKBURN)) !== null) {
          state.repickLock = EMBER.REPICK_LOCK;
          state.backburns.push({ x: fox.x, t: time });
          events.push({ type: 'emberDropped', x: fox.x });
        } else {
          events.push({ type: 'nothingToBurn' });
        }
      }
    } else if (state.noEmberCooldown <= 0) {
      state.noEmberCooldown = EMBER.NO_EMBER_TOAST_EVERY;
      events.push({ type: 'noEmber' });
    }
  }

  // Auto-pickup: running or jumping through a drift, or passing close to flames, takes an ember.
  if (!state.carried && state.repickLock <= 0) {
    const src = emberSource(state, fox, terrain, fire);
    if (src) {
      if (src === 'drift') removeDrift(state, touchingDrift(state, fox));
      take(state, { life: EMBER.LIFE, fadingAnnounced: false });
      events.push({ type: 'emberPicked', source: src });
    }
  }

  const carried = state.carried;
  if (carried) {
    if (fox.inWater) {
      state.carried = null;
      events.push({ type: 'emberOut', reason: 'water' });
    } else {
      carried.life -= dt;
      if (carried.life <= 0) {
        state.carried = null;
        events.push({ type: 'emberOut', reason: 'expired' });
      } else if (carried.life <= EMBER.FADING_AT && !carried.fadingAnnounced) {
        carried.fadingAnnounced = true;
        events.push({ type: 'emberFading' });
      }
    }
  }

  for (let i = state.drifts.length - 1; i >= 0; i--) {
    const d = state.drifts[i];
    if (!d) continue;
    if (!d.landed) {
      d.y -= EMBER.DRIFT_FALL * dt;
      if (d.y <= d.groundY) {
        d.y = d.groundY;
        d.landed = true;
      }
    } else {
      d.smolderT += dt;
      if (d.smolderT >= EMBER.DRIFT_SMOLDER) removeDrift(state, i);
    }
  }
}
