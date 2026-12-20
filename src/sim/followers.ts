import { FOLLOWER, SIM } from '../config';
import type { FireGrid } from './fire';
import type { FoxState } from './fox';
import type { Terrain } from './terrain';
import type { GameEvent } from './types';

export type RabbitState = 'idle' | 'following' | 'committed' | 'sheltered' | 'banked' | 'escaping' | 'scattered' | 'fled';

export interface Rabbit {
  id: number;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  state: RabbitState;
  /** Breadcrumb delay in steps (set while following / committed). */
  delaySteps: number;
  refugeId: number;
  scareT: number;
  lineFullNotified: boolean;
  /** Sim time of the last state change (render uses it for flourishes). */
  stateT: number;
}

export interface FollowerState {
  rabbits: Rabbit[];
  /** Ids of rabbits in the line, front first. */
  line: number[];
  spawned: number;
  crumbX: Float32Array;
  crumbY: Float32Array;
  crumbHead: number;
  crumbCount: number;
}

const CRUMB_CAP = Math.ceil(FOLLOWER.CRUMB_SECONDS / SIM.DT);
const SPAWN_AHEAD = 120;

export function createFollowers(): FollowerState {
  return {
    rabbits: [],
    line: [],
    spawned: 0,
    crumbX: new Float32Array(CRUMB_CAP),
    crumbY: new Float32Array(CRUMB_CAP),
    crumbHead: 0,
    crumbCount: 0,
  };
}

export function pushCrumb(f: FollowerState, x: number, y: number): void {
  f.crumbHead = (f.crumbHead + 1) % CRUMB_CAP;
  f.crumbX[f.crumbHead] = x;
  f.crumbY[f.crumbHead] = y;
  if (f.crumbCount < CRUMB_CAP) f.crumbCount++;
}

function crumbIndex(f: FollowerState, stepsAgo: number): number {
  const n = Math.min(stepsAgo, f.crumbCount - 1);
  return (f.crumbHead - n + CRUMB_CAP) % CRUMB_CAP;
}

export function delayStepsForSlot(slot: number): number {
  return Math.round(((slot + 1) * FOLLOWER.DELAY_PER_SLOT) / SIM.DT);
}

function rabbitById(f: FollowerState, id: number): Rabbit | undefined {
  for (const r of f.rabbits) if (r.id === id) return r;
  return undefined;
}

export function followingCount(f: FollowerState): number {
  return f.line.length;
}

/** Spawn idle rabbits for terrain spawn points within reach ahead of the fox. */
export function spawnRabbits(f: FollowerState, terrain: Terrain, foxX: number, time: number): void {
  while (f.spawned < terrain.rabbitSpawns.length) {
    const x = terrain.rabbitSpawns[f.spawned];
    if (x === undefined || x > foxX + SPAWN_AHEAD) break;
    const y = terrain.heightAt(x);
    f.rabbits.push({
      id: f.spawned + 1,
      x,
      y,
      prevX: x,
      prevY: y,
      vx: 0,
      state: 'idle',
      delaySteps: 0,
      refugeId: -1,
      scareT: 0,
      lineFullNotified: false,
      stateT: time,
    });
    f.spawned++;
  }
}

/** Commit every rabbit in the line to a refuge. Returns how many were committed. */
export function commitLine(f: FollowerState, refugeId: number, time: number): number {
  const n = f.line.length;
  for (const id of f.line) {
    const r = rabbitById(f, id);
    if (!r) continue;
    r.state = 'committed';
    r.refugeId = refugeId;
    r.stateT = time;
  }
  f.line.length = 0;
  return n;
}

function inDanger(r: Rabbit, fire: FireGrid, wind: number): boolean {
  return (
    fire.intensityAt(r.x) > FOLLOWER.SCARE_INTENSITY ||
    fire.exposureAt(r.x, FOLLOWER.SCARE_RADIUS, wind) > FOLLOWER.SCARE_EXPOSURE
  );
}

export interface ShelterArrival {
  refugeId: number;
  rabbit: Rabbit;
}

/**
 * Recruit, follow breadcrumbs, scatter on danger. Committed rabbits that reach their
 * refuge's water are reported via `onArrive` (the world updates the refuge).
 */
export function stepFollowers(
  f: FollowerState,
  fox: FoxState,
  terrain: Terrain,
  fire: FireGrid,
  wind: number,
  time: number,
  dt: number,
  events: GameEvent[],
  refugeSpan: (id: number) => { x0: number; x1: number; waterY: number } | null,
  onArrive: (refugeId: number) => void,
): void {
  pushCrumb(f, fox.x, fox.y);
  spawnRabbits(f, terrain, fox.x, time);

  for (const r of f.rabbits) {
    r.prevX = r.x;
    r.prevY = r.y;
    if (r.state === 'idle') {
      if (inDanger(r, fire, wind)) {
        r.state = 'fled';
        r.stateT = time;
        events.push({ type: 'idleFled', id: r.id });
        continue;
      }
      if (Math.abs(r.x - fox.x) <= FOLLOWER.RECRUIT_RADIUS && Math.abs(r.y - fox.y) <= 2) {
        if (f.line.length < FOLLOWER.MAX_LINE) {
          r.state = 'following';
          r.stateT = time;
          r.delaySteps = delayStepsForSlot(f.line.length);
          f.line.push(r.id);
          events.push({ type: 'followerJoined', id: r.id });
        } else if (!r.lineFullNotified) {
          r.lineFullNotified = true;
          events.push({ type: 'lineFull', id: r.id });
        }
      }
      continue;
    }
    if (r.state !== 'following' && r.state !== 'committed') continue;

    if (r.state === 'following') r.delaySteps = delayStepsForSlot(f.line.indexOf(r.id));
    const ci = crumbIndex(f, r.delaySteps);
    const tx = f.crumbX[ci] ?? r.x;
    const ty = f.crumbY[ci] ?? r.y;
    const maxStep = FOLLOWER.MAX_SPEED * dt;
    const dx = tx - r.x;
    const step = dx > maxStep ? maxStep : dx < -maxStep ? -maxStep : dx;
    r.x += step;
    r.vx = step / dt;
    r.y = Math.abs(tx - r.x) < 0.5 ? ty : terrain.heightAt(r.x);

    if (r.state === 'committed') {
      const span = refugeSpan(r.refugeId);
      if (span && r.x >= span.x0 && r.x < span.x1) {
        r.state = 'sheltered';
        r.stateT = time;
        r.vx = 0;
        r.y = span.waterY;
        onArrive(r.refugeId);
        continue;
      }
    }

    if (inDanger(r, fire, wind)) r.scareT += dt;
    else r.scareT = Math.max(0, r.scareT - dt);
    if (r.scareT > FOLLOWER.SCARE_TIME) {
      if (r.state === 'following') f.line.splice(f.line.indexOf(r.id), 1);
      r.state = 'scattered';
      r.stateT = time;
      events.push({ type: 'followerScattered', id: r.id });
    }
  }
}

/** Resolve every rabbit sheltering in a refuge to `banked` or `scattered`. */
export function resolveSheltered(f: FollowerState, refugeId: number, outcome: 'banked' | 'scattered', time: number): number {
  let n = 0;
  for (const r of f.rabbits) {
    if (r.state === 'sheltered' && r.refugeId === refugeId) {
      r.state = outcome;
      r.stateT = time;
      n++;
    }
  }
  return n;
}

/**
 * D6: banked rabbits huddle for ESCAPE_DELAY, then escape downstream for ESCAPE_S and are
 * removed. Scoring already happened at the bank moment. `onEscape` is called once per refuge
 * per step with the number of rabbits that started escaping.
 */
export function stepEscapes(f: FollowerState, time: number, onEscape: (refugeId: number, n: number) => void): void {
  const rs = f.rabbits;
  let w = 0;
  for (let i = 0; i < rs.length; i++) {
    const r = rs[i];
    if (!r) continue;
    if (r.state === 'escaping' && time - r.stateT >= FOLLOWER.ESCAPE_S - 1e-9) continue;
    rs[w++] = r;
  }
  rs.length = w;
  for (;;) {
    let refugeId = -1;
    for (const r of rs) {
      if (r.state === 'banked' && time - r.stateT >= FOLLOWER.ESCAPE_DELAY - 1e-9) {
        refugeId = r.refugeId;
        break;
      }
    }
    if (refugeId < 0) return;
    let n = 0;
    for (const r of rs) {
      if (r.state === 'banked' && r.refugeId === refugeId && time - r.stateT >= FOLLOWER.ESCAPE_DELAY - 1e-9) {
        r.state = 'escaping';
        r.stateT = time;
        r.vx = 0;
        n++;
      }
    }
    onEscape(refugeId, n);
  }
}
