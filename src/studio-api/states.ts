import { OWLET } from '../config/rules/animals';
import { SIM } from '../config/rules/engine';
import { FOX } from '../config/rules/fox';
import { TERRAIN } from '../config/rules/world';
import { EXIT_3D } from '../config/look/actors/exit';
import { SHAKE_3D } from '../config/look/actors/shake';
import { FOLLOWERS_VIEW_3D } from '../config/look/actors/motion';
import { FOLLOWER_POSES_3D, FOLLOWER_STATES_3D } from '../config/look/actors/stage';
import { followerHz, foxGaitHz } from '../render/three/species/gait';
import { FOLLOWER_MOTION } from '../render/three/species/motion';
import { FOLLOWER_RIG } from '../render/three/species/followerRig';
import { gaitHz } from '../render/three/species/followerGait';
import { shakeSeconds } from '../render/three/species/followerShake';
import { RENDER3D } from '../config/look/camera';
import type { FoxPose } from '../render/shared/view3d';
import type { Rabbit, RabbitState } from '../sim/followers';
import type { Species } from '../sim/model';
import type { Animal } from './registry';
import { STUDIO_STAGE as S } from './settings';

/**
 * The row's state names (S1 decision 5, S1.1 decision 2) and, per animal, the game inputs that play each one: a fox
 * pose for the fox, a follower record in one of the game's sim states for the others. A state the animal never plays
 * in the game is listed unavailable, never faked. Picked up (the owlet) and Swoop (the parent owl) are one moment of the
 * game, its `fetched` swoop, seen from each of the two animals in it.
 */

export type StateId = 'run' | 'jump' | 'wade' | 'huddle' | 'fear' | 'climbOut' | 'cheer' | 'pickedUp' | 'swoop' | 'walk' | 'shakeDry' | 'walkOff' | 'shakeRun';
export const STATE_IDS: readonly StateId[] = ['run', 'jump', 'wade', 'huddle', 'fear', 'climbOut', 'cheer', 'pickedUp', 'swoop', 'walk', 'shakeDry', 'walkOff', 'shakeRun'];

export interface StateInfo {
  id: StateId;
  available: boolean;
  /** Loops (run, wade, huddle) or plays once. */
  loop: boolean;
  /** Length of one loop or of the whole move (s), from the game's own timings now. */
  duration: number;
}

/** The game inputs for one moment of a state. */
export interface Scene {
  pose: FoxPose;
  foxVisible: boolean;
  /** The follower drawn (none for the fox). */
  followers: Rabbit[];
  /** Ids riding the fox (the owlet in run, jump and wade). */
  carried: number[];
  /** A stream under the animal: columns [−streamHalf, streamHalf) are water. */
  stream: boolean;
  /** The stream is a refuge the follower shelters in (huddle, climb out, cheer). */
  refuge: boolean;
  /** Cheer: the refuge has just been banked. */
  banked: boolean;
}

const FOX_STATES: ReadonlySet<StateId> = new Set(['run', 'jump', 'wade']);
/** The seven S1 states every follower species has in the game. */
const FOLLOWER_STATES: ReadonlySet<StateId> = new Set(['run', 'jump', 'wade', 'huddle', 'fear', 'climbOut', 'cheer']);
const SWOOP_STATES: ReadonlySet<StateId> = new Set(['pickedUp', 'swoop']);
/** M9.99 (decision 12): a saved animal's exit after the climb out, played by the game's leaver. */
const EXIT_STATES: ReadonlySet<StateId> = new Set(['climbOut', 'shakeDry', 'walkOff']);
const LOOPS: ReadonlySet<StateId> = new Set(['run', 'wade', 'huddle', 'walk']);
/** M9.985 decision 12: the slow gait, for the species with a planted-feet gait (a deer walking, a rabbit hopping). */
const hasWalk = (a: Animal): boolean => a !== 'fox' && a !== 'parentOwl' && FOLLOWER_RIG[a]?.gait !== undefined;

/** Which game sim state plays the row state for a follower; the owlet rides the fox while it runs, jumps and wades. */
function simState(animal: Species, state: StateId): RabbitState {
  if (animal === 'owlet' && FOX_STATES.has(state)) return 'carried';
  switch (state) {
    case 'pickedUp':
    case 'swoop':
      return 'fetched';
    case 'run':
    case 'jump':
    case 'wade':
    case 'walk':
      return 'following';
    case 'huddle':
      return 'sheltered';
    case 'fear':
      return 'scattered';
    case 'climbOut':
    case 'shakeDry':
    case 'walkOff':
      return 'escaping';
    case 'cheer':
      return 'banked';
    case 'shakeRun':
      return 'following';
  }
}

const isFox = (a: Animal): a is 'fox' => a === 'fox';

/** The follower the stage puts on the ground: the parent owl has no record of its own, it fetches an owlet. */
const speciesOf = (a: Exclude<Animal, 'fox'>): Species => (a === 'parentOwl' ? 'owlet' : a);

/** Gallop or hop cycle length at speed `v` (s); a planted-feet gait's at the stage's scale and, in water, the game's wading depth. */
function cycle(animal: Animal, v: number, water = false): number {
  const g = isFox(animal) || animal === 'parentOwl' ? undefined : FOLLOWER_RIG[animal]?.gait;
  const b = isFox(animal) || animal === 'parentOwl' ? undefined : FOLLOWER_MOTION[animal];
  const Sa = RENDER3D.ACTOR_SCALE * FOLLOWERS_VIEW_3D.update.sr * (b?.scale ?? 1);
  const wade = water && b ? Math.min(1, TERRAIN.WATER_DEPTH / (b.top * Sa)) : 0;
  const hz = g ? gaitHz(g, v / Sa, wade) : isFox(animal) || animal === 'owlet' || animal === 'parentOwl' ? foxGaitHz(v) : followerHz(FOLLOWER_MOTION[animal].cadence, v);
  return hz > 0 ? 1 / hz : 1;
}

const wadeSpeed = (): number => FOX.RUN_SPEED * FOX.WATER_SPEED_MULT;
const airTime = (): number => (2 * FOX.JUMP_VY) / FOX.GRAVITY;

/**
 * Fear and Climb out end one game step before the game culls the shrinking animal (its shrink falls to the view's
 * cut-off), so the stage is never empty and the last frame still shows it going (S1 decision 33).
 */
const goneAt = (t: number): number => t - SIM.DT;

function duration(animal: Animal, state: StateId): number {
  switch (state) {
    case 'run':
      return cycle(animal, FOX.RUN_SPEED);
    case 'wade':
      return cycle(animal, wadeSpeed(), true);
    case 'walk':
      return cycle(animal, S.walkSpeed);
    case 'jump':
      return airTime() + S.landHold;
    case 'huddle':
      return S.huddleLoop;
    case 'fear':
      return goneAt(FOLLOWER_POSES_3D.scatter.shrink + S.scatterFade * (1 - FOLLOWERS_VIEW_3D.update.n));
    // M9.99: the game's leaver from the escape's first frame (one step in): the climb, then its bank shake, then the
    // walk to the end of its fade.
    case 'climbOut':
      return SIM.DT + EXIT_3D.CLIMB_S;
    case 'shakeDry':
      // The fox: out of the water at 0, standing; its shake starts once it has stood `STAND_HOLD` (a step to spare).
      return isFox(animal) ? 2 * SIM.DT + SHAKE_3D.fox.STAND_HOLD + SHAKE_3D.fox.S : SIM.DT + EXIT_3D.CLIMB_S + shakeOf(animal);
    case 'walkOff':
      return goneAt(SIM.DT + EXIT_3D.CLIMB_S + shakeOf(animal) + EXIT_3D.WALK_S + EXIT_3D.FADE_S);
    case 'shakeRun':
      // The fox runs out of the water at 0; its shiver starts `DELAY_S` later.
      return 2 * SIM.DT + SHAKE_3D.fox.run.DELAY_S + SHAKE_3D.fox.run.S;
    case 'cheer':
      return FOLLOWER_STATES_3D.CHEER_S + S.tail;
    case 'pickedUp':
    case 'swoop':
      // The game stops drawing the swoop at its end, when both owls have faded out.
      return goneAt(OWLET.SWOOP_S);
  }
}

/** The bank shake a follower plays after a stream climb out (s); none for the fox, the owls or the owlet. */
const shakeOf = (a: Animal): number => (a === 'rabbit' || a === 'deer' ? shakeSeconds(a) : 0);

/** The row's states for `animal`, each with whether the game plays it for that animal. */
export function states(animal: Animal): StateInfo[] {
  return STATE_IDS.map((id) => ({ id, available: isAvailable(animal, id), loop: LOOPS.has(id), duration: duration(animal, id) }));
}

export function isAvailable(animal: Animal, state: StateId): boolean {
  switch (animal) {
    case 'fox':
      return FOX_STATES.has(state) || state === 'shakeDry' || state === 'shakeRun';
    case 'parentOwl':
      return state === 'swoop';
    case 'owlet':
      return FOLLOWER_STATES.has(state) || state === 'pickedUp' || state === 'walkOff';
    default:
      return FOLLOWER_STATES.has(state) || (state === 'walk' && hasWalk(animal)) || state === 'shakeDry' || state === 'walkOff';
  }
}

/** The state an animal starts in: its first available one. */
export function firstState(animal: Animal): StateId {
  return STATE_IDS.find((id) => isAvailable(animal, id)) ?? 'run';
}

/** The swoop states, where the parent owl fetches the owlet (no fox, no stream). */
export const isSwoop = (state: StateId): boolean => SWOOP_STATES.has(state);

/** Ground height at x: flat, with the stream bed below the surface (y = 0) when there is a stream. */
export function groundAt(stream: boolean, x: number): number {
  return stream && inStream(Math.floor(x)) ? -TERRAIN.WATER_DEPTH : 0;
}

export const inStream = (col: number): boolean => col >= -S.streamHalf && col < S.streamHalf;

/** Height of the jump arc at time t (m above the ground) and its vertical speed. */
function arc(t: number): [y: number, vy: number] {
  const T = airTime();
  if (t <= 0 || t >= T) return [0, 0];
  return [FOX.JUMP_VY * t - 0.5 * FOX.GRAVITY * t * t, FOX.JUMP_VY - FOX.GRAVITY * t];
}

function foxPoseAt(state: StateId, t: number, out: FoxPose): FoxPose {
  const stream = state === 'wade';
  // M9.99: the fox's shakes start in the water at 0 and step out of it, wet (the sim's soak clock running down).
  const wet = state === 'shakeDry' || state === 'shakeRun';
  out.x = 0;
  out.facing = 1;
  out.slope = 0;
  out.dashing = false;
  out.leaveT = -1;
  out.inWater = stream || (wet && t <= 0);
  out.soakT = wet ? Math.max(0, FOX.SOAK_TIME - Math.max(0, t)) : 0;
  out.landImpact = 0;
  out.vx = stream ? wadeSpeed() : state === 'shakeDry' ? 0 : FOX.RUN_SPEED;
  const [y, vy] = state === 'jump' ? arc(t) : [0, 0];
  out.y = groundAt(stream, 0) + y;
  out.vy = vy;
  out.grounded = y <= 0;
  if (state === 'jump' && t >= airTime()) out.landImpact = FOX.JUMP_VY;
  return out;
}

/**
 * The game inputs at time `t` (s) into the state. Callers step the game's actor code through every frame from 0 to t,
 * since the actors keep their own memory (gait phase, landing squash, hop-in).
 */
export function sceneAt(animal: Animal, state: StateId, t: number, pose: FoxPose): Scene {
  if (isFox(animal)) {
    return { pose: foxPoseAt(state, t, pose), foxVisible: true, followers: [], carried: [], stream: state === 'wade', refuge: false, banked: false };
  }
  const kind = speciesOf(animal);
  // M9.99: an exit starts from the animal sheltered (the game draws a leaver only from where it was drawn).
  const st = EXIT_STATES.has(state) && t <= 0 ? 'sheltered' : simState(kind, state);
  const refuge = st === 'sheltered' || st === 'banked' || st === 'escaping';
  const stream = refuge || state === 'wade';
  foxPoseAt(state === 'fear' || refuge ? 'run' : state, t, pose);
  const [y, vy] = state === 'jump' ? arc(t) : [0, 0];
  const [yPrev] = state === 'jump' ? arc(t - SIM.DT) : [0];
  const g = groundAt(stream, 0);
  const vx = state === 'wade' ? wadeSpeed() : state === 'walk' ? S.walkSpeed : st === 'following' ? FOX.RUN_SPEED : 0;
  const r: Rabbit = {
    id: S.followerId,
    kind,
    x: 0,
    y: g + y,
    prevX: 0,
    prevY: g + (vy === 0 && y === 0 ? 0 : yPrev),
    vx,
    state: st,
    delaySteps: 0,
    refugeId: refuge ? S.refugeId : -1,
    scareT: 0,
    lineFullNotified: false,
    stateT: st === 'sheltered' ? -S.huddleSettled : EXIT_STATES.has(state) ? SIM.DT : 0,
  };
  const carried = st === 'carried' ? [r.id] : [];
  return { pose, foxVisible: st === 'carried', followers: [r], carried, stream, refuge, banked: st === 'banked' };
}
