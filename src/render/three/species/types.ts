import type { Euler } from 'three';
import { restShake, type ShakeRolls } from './followerShake';
import type { Shape } from './kit';

/** Per-frame facts the shared follower motion (actors/followers.ts) hands to a species' limbs. */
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
  /** M9.985: ground speed in the animal's own units per second (planted-feet gaits). */
  speed: number;
  /** M9.985: 0 the slow gait (hop, walk) … 1 the fast one (bound, trot), and 0 at the switch … 1 flat out. */
  mode: number;
  top: number;
  /** M9.985: 0 dry … 1 wading at full depth. */
  wade: number;
  /** M9.99: a leaver's shake-dry on the bank (all 0 otherwise). */
  shake: ShakeRolls;
  /** M9.99: a leaver's feet, held where they touched down (null: the stateless gait, every live follower). */
  plant: FootPlant | null;
}

/**
 * M9.99 criterion 12: a leaver's planted feet along its heading. `odo` is how far it has walked (m) and `unit` its drawn
 * copy's root scale (m per root unit, set by the draw: an authored copy is fitted, so it isn't the animal's scale); each
 * foot latches its contact (`at`, on the odometer) at touch-down and holds it through its stance, so a start, a stop
 * or a hold never drags it; it lifts off from where it stood (`lift`, at swing share `from`), easing back onto the gait's
 * path over the rest of its swing (at least `LEG_SOLVE_3D.plantEase` of one), landing wherever it has got to.
 */
export interface FootPlant {
  odo: number;
  unit: number;
  readonly at: Float64Array;
  /** Per foot: 0 not yet drawn, 1 planted, 2 in its swing. */
  readonly on: Uint8Array;
  readonly lift: Float64Array;
  readonly from: Float64Array;
  /** Where each foot was last drawn, on the odometer (a foot lands where it is, never where its path says). */
  readonly was: Float64Array;
}

/** One slot per foot. */
const perFoot = (): Float64Array => new Float64Array(4);

export const footPlant = (): FootPlant => ({ odo: 0, unit: 1, at: perFoot(), on: new Uint8Array(perFoot().length), lift: perFoot(), from: perFoot(), was: perFoot() });

/** A pose with every channel at rest. */
export const restPose = (): LimbPose => ({ ear: 0, phase: 0, stride: 0, fold: 0, t: 0, headPitch: 0, headYaw: 0, call: 0, flap: 0, air: 0, jump: 0.5, speed: 0, mode: 0, top: 0, wade: 0, shake: restShake(), plant: null });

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
 * One follower's geometry (the `batch` form's parts): a body and its moving limbs. How it moves on screen is its
 * `FollowerMotionSpec` (motion.ts), so the draw path never decides the motion.
 */
export interface FollowerParts {
  body(): Shape;
  /** Moving parts (legs, ears, neck), each one instanced set; empty for a rigid body. */
  limbs(): readonly Limb[];
}

/** Built follower geometry: what a `batch` handle holds and `SpeciesInstances` draws. */
export interface FollowerGeometry {
  readonly body: Shape;
  readonly limbs: readonly Limb[];
}
