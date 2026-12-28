import { ACTOR_ART } from '../../../config/look/actors/shared';
import { FIXED } from '../../shared/palette';
import type { Rabbit } from '../../../sim/followers';
import type { FoxPose } from '../../shared/view3d';
import type { ActorFx } from '../actorsFx';
import type { ActorWater } from '../actorsWater';
import type { Batch } from '../batch';
import type { Frame } from '../frame';
import type { Ember } from '../look';
import type { ActorUniforms } from '../materials';
import type { AirState } from '../species/gait';
import { lin } from '../species/kit';
import type { FollowerMotionSpec } from '../species/motion';

/** The fox's lane depth (its z in the world). */
export const FOX_Z = 0.15;
/** Most followers drawn at once (instanced caps, shadow and backdrop budgets). */
export const MAX_RABBITS = 48;

/** Smoothing of the followers' fire nearness (s). */
export const RABBIT_NEAR_TAU = 0.5;

export const uniformsOf = (ember: Ember): ActorUniforms => ({ uRim: { value: 0 }, uLift: { value: 0 }, uSoak: { value: 0 }, uEmber: ember.uEmber, uEmberCol: ember.uEmberCol });

/** Effect colours (linear). */
export const ACTOR_C = {
  streak: lin(0xfff3d6),
  shadow: lin(ACTOR_ART.LOOK.shadow.col),
  backdrop: lin(ACTOR_ART.LOOK.backdrop.col),
  sweep: lin(FIXED.sweep),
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
}

/** Per-animal render memory (hop phase, last drawn position, hop-in start). */
export interface FollowerMem extends AirState {
  phase: number;
  lastX: number;
  lastY: number;
  lastZ: number;
  fromX: number;
  fromY: number;
  fromZ: number;
  hasFrom: boolean;
  splashed: boolean;
  seen: boolean;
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
