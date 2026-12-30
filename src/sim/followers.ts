import { FOLLOWER, FOLLOWER_SPAWN } from '../config/rules/animals';
import { SIM } from '../config/rules/engine';
import { FOX } from '../config/rules/fox';
import { join, leave, type BackSlot, type Line } from '../kernel/carry';
import { wadingAt } from '../kernel/ground';
import { inZone } from '../kernel/zone';
import type { Hazard } from '../kernel/hazard';
import type { FoxState } from './fox';
import type { Terrain } from './terrain';
import { canJoin, perSpecies, scoreWeight, SPECIES, SPECIES_ORDER, waterSpeedMult, type Species, type SpeciesRules } from './species';
import type { FollowerSummary, RabbitState } from './model';
import type { GameEvent } from './types';

export type { FollowerSummary, RabbitState };

/** One follower of any species (the name predates M4 and is kept to avoid churn). */
export interface Rabbit {
  id: number;
  kind: Species;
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
  line: Line;
  /** Ids of animals riding on the fox (A3), in pickup order. */
  carried: BackSlot;
  /** Terrain spawn-list entries consumed, per species. */
  spawned: Record<Species, number>;
  nextId: number;
  crumbX: Float32Array;
  crumbY: Float32Array;
  crumbHead: number;
  crumbCount: number;
}

/** Room on the fox's back: every carried species at its own max at once (`canJoin` enforces each species' max). */
function backCapacity(): number {
  let n = 0;
  for (const k of SPECIES_ORDER) if (SPECIES[k].carried) n += SPECIES[k].max;
  return n;
}

export function createFollowers(): FollowerState {
  const crumbs = Math.ceil(FOLLOWER.CRUMB_SECONDS / SIM.DT);
  return {
    rabbits: [],
    line: [],
    carried: [],
    spawned: perSpecies(0),
    nextId: 1,
    crumbX: new Float32Array(crumbs),
    crumbY: new Float32Array(crumbs),
    crumbHead: 0,
    crumbCount: 0,
  };
}

function pushCrumb(f: FollowerState, x: number, y: number): void {
  const cap = f.crumbX.length;
  f.crumbHead = (f.crumbHead + 1) % cap;
  f.crumbX[f.crumbHead] = x;
  f.crumbY[f.crumbHead] = y;
  if (f.crumbCount < cap) f.crumbCount++;
}

function crumbIndex(f: FollowerState, stepsAgo: number): number {
  const n = Math.min(stepsAgo, f.crumbCount - 1);
  return (f.crumbHead - n + f.crumbX.length) % f.crumbX.length;
}

function delayStepsForSlot(slot: number): number {
  return Math.round(((slot + 1) * FOLLOWER.DELAY_PER_SLOT) / SIM.DT);
}

function rabbitById(f: FollowerState, id: number): Rabbit | undefined {
  for (const r of f.rabbits) if (r.id === id) return r;
  return undefined;
}

/** Add an idle animal (spawn lists and the owlet scheduler). */
export function addAnimal(f: FollowerState, kind: Species, x: number, y: number, time: number): Rabbit {
  const a: Rabbit = {
    id: f.nextId++,
    kind,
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
  };
  f.rabbits.push(a);
  return a;
}

/** Spawn idle animals for terrain spawn points within reach ahead of the fox. */
function spawnRabbits(f: FollowerState, terrain: Terrain, foxX: number, time: number): void {
  for (const kind of SPECIES_ORDER) {
    const rules: SpeciesRules = SPECIES[kind];
    const list = rules.spawns ? rules.spawns(terrain) : null;
    if (!list) continue;
    while (f.spawned[kind] < list.length) {
      const x = list[f.spawned[kind]];
      if (x === undefined || x > foxX + FOLLOWER_SPAWN.SPAWN_AHEAD) break;
      addAnimal(f, kind, x, terrain.heightAt(x), time);
      f.spawned[kind]++;
    }
  }
}

/** Anything to shelter: the line or the fox's back (AC 11). */
export function hasAnimals(f: FollowerState): boolean {
  return f.line.length > 0 || f.carried.length > 0;
}

/** A3: carried animals dismount into the refuge the line commits to (no capacity needed). */
export function dismountCarried(f: FollowerState, refugeId: number, time: number): number {
  const n = f.carried.length;
  for (const id of f.carried) {
    const r = rabbitById(f, id);
    if (!r) continue;
    r.state = 'committed';
    r.refugeId = refugeId;
    r.delaySteps = 0;
    r.stateT = time;
  }
  f.carried.length = 0;
  return n;
}

/** Commit every rabbit in the line to a refuge. Returns how many were committed. */
export function commitLine(f: FollowerState, refugeId: number, time: number, max = Infinity): number {
  // M4 A5: a refuge with a capacity takes the front `max`; the rest keep following.
  const n = Math.min(f.line.length, max);
  for (const id of f.line.slice(0, n)) {
    const r = rabbitById(f, id);
    if (!r) continue;
    r.state = 'committed';
    r.refugeId = refugeId;
    r.stateT = time;
  }
  f.line.splice(0, n);
  return n;
}

function inDanger(r: Rabbit, fire: Hazard, wind: number): boolean {
  return (
    fire.intensityAt(r.x) > SPECIES[r.kind].scareIntensity ||
    fire.exposureAt(r.x, FOLLOWER.SCARE_RADIUS, wind) > FOLLOWER.SCARE_EXPOSURE
  );
}

/**
 * Recruit, follow breadcrumbs, scatter on danger. Committed rabbits that reach their
 * refuge's water are reported via `onArrive` (the world updates the refuge).
 */
export function stepFollowers(
  f: FollowerState,
  fox: FoxState,
  terrain: Terrain,
  fire: Hazard,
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
    const rules: SpeciesRules = SPECIES[r.kind];
    if (r.state === 'idle') {
      if (rules.idleThreat === 'flee' && inDanger(r, fire, wind)) {
        r.state = 'fled';
        r.stateT = time;
        events.push({ type: 'idleFled', id: r.id });
        continue;
      }
      if (Math.abs(r.x - fox.x) <= FOLLOWER.RECRUIT_RADIUS && Math.abs(r.y - fox.y) <= 2) recruit(f, r, rules, time, events);
      continue;
    }
    if (r.state === 'carried') {
      r.x = fox.x;
      r.y = fox.y;
      r.vx = fox.vx;
      continue;
    }
    if (r.state !== 'following' && r.state !== 'committed') continue;

    if (r.state === 'following') r.delaySteps = delayStepsForSlot(f.line.indexOf(r.id));
    const ci = crumbIndex(f, r.delaySteps);
    const tx = f.crumbX[ci] ?? r.x;
    const ty = f.crumbY[ci] ?? r.y;
    const maxStep = FOLLOWER.MAX_SPEED * waterSpeedMult(r.kind, wadingAt(terrain, r.x, r.y, FOX.WADE_TOLERANCE)) * dt;
    const dx = tx - r.x;
    const step = dx > maxStep ? maxStep : dx < -maxStep ? -maxStep : dx;
    r.x += step;
    r.vx = step / dt;
    r.y = Math.abs(tx - r.x) < 0.5 ? ty : terrain.heightAt(r.x);

    if (r.state === 'committed') {
      const span = refugeSpan(r.refugeId);
      if (span && inZone(span, r.x)) {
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
    if (r.scareT > rules.scareTime) {
      if (r.state === 'following') leave(f.line, r.id);
      r.state = 'scattered';
      r.stateT = time;
      events.push({ type: 'followerScattered', id: r.id, species: r.kind });
    }
  }
}

function recruit(f: FollowerState, r: Rabbit, rules: SpeciesRules, time: number, events: GameEvent[]): void {
  const verdict = canJoin(f, r.kind);
  if (verdict !== 'ok') {
    if (!r.lineFullNotified) {
      r.lineFullNotified = true;
      events.push({ type: 'lineFull', id: r.id, species: r.kind, cap: verdict === 'lineFull' ? 'line' : 'species' });
    }
    return;
  }
  r.stateT = time;
  if (rules.carried) {
    r.state = 'carried';
    join(f.carried, r.id, backCapacity());
    events.push({ type: 'followerCarried', id: r.id, species: r.kind });
    return;
  }
  r.state = 'following';
  r.delaySteps = delayStepsForSlot(f.line.length);
  join(f.line, r.id, FOLLOWER.MAX_LINE);
  events.push({ type: 'followerJoined', id: r.id, species: r.kind });
}

/** A4: rabbit-equivalent score weight of everything sheltering in a refuge (call before resolving). */
export function shelteredWeight(f: FollowerState, refugeId: number): number {
  const kinds: Species[] = [];
  for (const r of f.rabbits) if (r.state === 'sheltered' && r.refugeId === refugeId) kinds.push(r.kind);
  return scoreWeight(kinds);
}

/** When the latest animal sheltered at `refugeId` arrived (its `stateT`); -Infinity with none there. */
export function latestShelterT(f: FollowerState, refugeId: number): number {
  let t = -Infinity;
  for (const r of f.rabbits) if (r.state === 'sheltered' && r.refugeId === refugeId && r.stateT > t) t = r.stateT;
  return t;
}

/** Read-only counts for the snapshot/HUD/hints. */
export function summarize(f: FollowerState, foxX: number): FollowerSummary {
  const line = perSpecies(0);
  const carried = perSpecies(0);
  const nearestIdle = perSpecies<number | null>(null);
  for (const r of f.rabbits) {
    if (r.state === 'following') line[r.kind]++;
    else if (r.state === 'carried') carried[r.kind]++;
    else if (r.state === 'idle') {
      const d = r.x - foxX;
      const cur = nearestIdle[r.kind];
      if (cur === null || Math.abs(d) < Math.abs(cur)) nearestIdle[r.kind] = d;
    }
  }
  return { line, carried, nearestIdle };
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
