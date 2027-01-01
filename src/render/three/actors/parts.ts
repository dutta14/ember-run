import type { Color } from 'three';
import { ACTOR_ART } from '../../../config/look/actors/shared';
import type { Rabbit } from '../../../sim/followers';
import type { FoxPose } from '../../shared/view3d';
import type { ActorFx } from '../actorsFx';
import type { ActorWater } from '../actorsWater';
import type { Batch } from '../batch';
import type { Frame } from '../frame';
import type { Ember } from '../look';
import type { ActorUniforms } from '../materials';
import type { GaitMem } from '../species/followerGait';
import type { ShakeRolls } from '../species/followerShake';
import type { FootPlant } from '../species/types';
import type { AirState } from '../species/gait';
import type { FollowerMotionSpec } from '../species/motion';
import { PALETTE } from '../../../config/look/palette';
import { ACTOR_COLORS_3D } from '../../../config/look/actors/stage';
import { liveColor } from '../liveColor';

/** Most followers drawn at once (instanced caps, shadow and backdrop budgets). */
export const MAX_RABBITS = 48;

export const uniformsOf = (ember: Ember): ActorUniforms => ({ uRim: { value: 0 }, uLift: { value: 0 }, uSoak: { value: 0 }, uEmber: ember.uEmber, uEmberCol: ember.uEmberCol });

/** Effect colours (linear). */
const streakC = liveColor(() => ACTOR_COLORS_3D.streak);
const shadowC = liveColor(() => ACTOR_ART.LOOK.shadow.col);
const backdropC = liveColor(() => ACTOR_ART.LOOK.backdrop.col);
const sweepC = liveColor(() => PALETTE.FIXED.sweep);
export const ACTOR_C = {
  get streak(): Color {
    return streakC();
  },
  get shadow(): Color {
    return shadowC();
  },
  get backdrop(): Color {
    return backdropC();
  },
  get sweep(): Color {
    return sweepC();
  },
};

/** The shared per-frame batches and effects every actor module pushes into (owned by `ActorsView`). */
export interface ActorParts {
  readonly glows: Batch;
  readonly shadows: Batch;
  readonly rings: Batch;
  readonly water: ActorWater;
  readonly fxs: ActorFx;
}

export interface ActorInput {
  pose: FoxPose;
  foxVisible: boolean;
  /** Remaining life of the carried ember, or −1. */
  carried: number;
  /** Render scale for the fox (actor scale × wide boost). */
  scale: number;
  /** The actor base scale (no wide boost) the rock outcrops are built at, so the rock slots fit their opening. */
  base: number;
}

/** Per-animal render memory (hop phase, last drawn position, hop-in start). */
export interface FollowerMem extends AirState, GaitMem {
  phase: number;
  lastX: number;
  lastY: number;
  lastZ: number;
  /** Yaw last drawn (M9.99: a leaver starts from it). */
  lastYaw: number;
  fromX: number;
  fromY: number;
  fromZ: number;
  hasFrom: boolean;
  splashed: boolean;
  seen: boolean;
  /** The state blend (criterion 29): the pose group last drawn ('' before any), seconds into the blend and its length, and the limb channels it eases from and last drew (`POSE_CHANNELS` order). */
  group: string;
  blendT: number;
  blendS: number;
  from: number[];
  last: number[];
}

/** One animal's placement this frame: where it stands and the pose channels its state sets (reset per animal). */
export interface Placement {
  x: number;
  y: number;
  z: number;
  yaw: number;
  hop: number;
  sq: number;
  ear: number;
  shrink: number;
  sink: number;
  stride: number;
  fold: number;
  lean: number;
  headPitch: number;
  headYaw: number;
  beak: number;
  airK: number;
  jumpK: number;
  /** M9.985 planted-feet gaits: ground speed (the animal's units per second), the slow/fast and flat-out blends, wading depth 0..1. */
  speed: number;
  mode: number;
  top: number;
  wade: number;
  /** M9.99: a leaver's shake-dry (`followerShake`), reset to rest per animal; and its planted feet (null for the rest). */
  shake: ShakeRolls;
  plant: FootPlant | null;
  /** M9.99: a body roll about its own length (rad; the owlet's waddle) and a bird's wing-stub spread (rad). */
  roll: number;
  flap: number;
}

/** What every state reads: the frame, the animal, its memory and motion spec, and its scales. */
export interface StateCtx {
  f: Frame;
  r: Rabbit;
  m: FollowerMem;
  b: FollowerMotionSpec;
  /** The followers' base render scale, and this animal's. */
  Sr: number;
  Sa: number;
  calm: number;
  dt: number;
}
