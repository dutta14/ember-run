import type { Euler } from 'three';
import type { Shape } from './kit';
import type { LookSpec } from '../look/types';
import type { AirPose, Cadence } from './gait';

/** Per-frame facts the shared follower motion (actors.ts) hands to a species' limbs. */
export interface LimbPose {
  /** Ear offset (rad) from the shared motion: alert, flinch, blink. */
  ear: number;
  /** Gait phase (rad). */
  phase: number;
  /** Stride amplitude 0..1 (0 standing still). */
  stride: number;
  /** 0 standing … 1 folded (lying down in a refuge). */
  fold: number;
  /** Seconds with a per-animal offset (idle ear flicks). */
  t: number;
  /** Head pitch (rad, + tips the face up) on top of the gait: a call's head-lift, or holding the head level. */
  headPitch: number;
  /** Head yaw (rad, − turns the face toward the camera): look-arounds. */
  headYaw: number;
  /** 0 beak/mouth shut … 1 wide open (a call). */
  call: number;
  /** Wing stroke (rad, + raises the wings); 0 folded or gliding level. */
  flap: number;
  /** M4.9 airborne blend 0 on the gait … 1 in the airborne pose (eased). */
  air: number;
  /** M4.9 jump phase 0 take-off … 0.5 apex … 1 landing. */
  jump: number;
}

/** A pose with every channel at rest. */
export const restPose = (): LimbPose => ({ ear: 0, phase: 0, stride: 0, fold: 0, t: 0, headPitch: 0, headYaw: 0, call: 0, flap: 0, air: 0, jump: 0.5 });

/** A segment chained to every instance of its parent limb (a cannon below a forearm, ears on a head). */
export interface LimbSegment {
  geo: Shape['geo'];
  hull: Shape['hull'] | null;
  /** Pivots in the parent limb's local space. */
  anchors: readonly (readonly [number, number, number])[];
  /** Rotation of segment `j` on parent limb `i`, relative to the parent. */
  pose(i: number, j: number, p: LimbPose, out: Euler): void;
}

export interface Limb {
  /** One limb mesh, instanced `anchors.length` times per animal; `hull` null means no outline (rabbit ears). */
  geo: Shape['geo'];
  hull: Shape['hull'] | null;
  /** Animal-local pivot of each limb. */
  anchors: readonly (readonly [number, number, number])[];
  /** Rotation of limb `i` for this pose. */
  pose(i: number, p: LimbPose, out: Euler): void;
  /** Optional jointed segment (e.g. a deer's cannon bone below the forearm). */
  lower?: LimbSegment;
}

/**
 * How one species looks and moves on screen. Everything the shared follower motion needs to
 * differ by species lives here, so actors.ts never switches on `kind` (architecture §Code).
 */
export interface ActorBuilder {
  body(): Shape;
  /** Moving parts (legs, ears, neck), each one instanced set; empty for a rigid body. */
  limbs(): readonly Limb[];
  /** The decorative adult that swoops in to fetch this species (A2); absent when none does. */
  parent?: ActorBuilder;
  /** Size relative to the rabbit's render scale. */
  scale: number;
  /** Hop height (× scale) at full gait: rabbits bound, deer glide. */
  hop: number;
  /** M4.9 follower leg-cycle cadence vs ground speed (ACTOR_ART.MOTION.cadence; hoppers bounce twice per cycle); the fox's rig is driven by gait.ts instead. */
  cadence?: Cadence;
  /** M4.9 airborne pose keys (ACTOR_ART.MOTION.air): replaces the gait while the animal is off the ground. */
  air: AirPose;
  /** Ground a hoof covers per leg cycle at full swing (animal units), for jointed walkers; absent for hoppers. */
  strideM?: number;
  /** Squash-and-stretch on the hop (rabbits only; heavy bodies stay rigid). */
  squash: boolean;
  /** z lanes while following (deer walk behind the gameplay plane, design spec §1). */
  lanes: readonly number[];
  /** Top of the head above the feet (animal units; debug contrast probe). */
  top: number;
  /** Body lowered by this much (animal units) when lying down in a refuge. */
  foldDrop: number;
  /** M4.5 A1: contour class, mid-coat and body length for the shared actor look (look/types.ts). */
  look?: LookSpec;
}
