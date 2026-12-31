import { DEER_POSE_3D } from '../../../config/look/actors/deer';
import { RABBIT_POSE_3D } from '../../../config/look/actors/rabbit';
import { FOLLOWER_GAIT_3D, POSE_QUADRUPED_3D } from '../../../config/look/actors/rig';
import type { GaitProfile } from './followerGait';
import { DEG } from './kit';
import type { FollowerId } from './motion';

/**
 * How a skinned body's ears sit (rad), near (`ear_r`) then far: `pitch` about the animal's lateral axis (− lays the
 * ear back), `roll` about its forward axis (+ tips it toward +z). `gain` scales the pose's ear channel (default 1);
 * `layBack` is added per unit of stride (ears trailing at a run; default 0).
 */
export interface EarSet {
  readonly pitch: readonly [number, number];
  readonly roll: readonly [number, number];
  readonly gain?: number;
  readonly layBack?: number;
  /** A twitch out to the side (`roll`, rad) for `dur` s every `period` s, the far ear `period2` s slower and `offset` s later. */
  readonly flick?: { readonly roll: number; readonly period: number; readonly period2: number; readonly offset: number; readonly dur: number };
}

/** The head's pitch (rad) on top of the pose's look: `bob` twice per stride, raised by `alert` (the ear channel), lowered by `fold`. */
export interface HeadKeys {
  readonly bob: number;
  readonly alert: number;
  readonly fold: number;
}

/**
 * A body's leg keys (rad, rest-relative): `fold` lying down (upper and lower bones, fore and hind), `step` the lower
 * bone's bend at the top of a swing (the fore knee back, the hind hock up).
 */
export interface LegKeys {
  readonly fold: { readonly fore: number; readonly hind: number; readonly foreLo: number; readonly hindLo: number };
  readonly step: { readonly fore: number; readonly hind: number };
  /** The hind leg's standing bend (rad): the upper bone back, the lower forward by as much. */
  readonly hock?: number;
}

/** A skinned follower's pose data beyond its motion spec (M9.985 decision 16); every field optional. */
export interface FollowerRig {
  readonly ears?: EarSet;
  readonly legs?: LegKeys;
  readonly head?: HeadKeys;
  /** The planted-feet gait (M9.985 WP-3); without one the legs swing on the pose's sine. */
  readonly gait?: GaitProfile;
  /** The standard skeleton the body is bound to (asset contract §5, §6); the quadruped's when absent. */
  readonly skeleton?: 'bird';
}

/** The pose data per follower; values read live from each species' pose config (the studio keys keep their names). */
export const FOLLOWER_RIG: Readonly<Partial<Record<FollowerId, FollowerRig>>> = {
  owlet: { skeleton: 'bird' },
  rabbit: {
    gait: FOLLOWER_GAIT_3D.rabbit,
    // Upright and a little back at rest; laid back along the spine at a run, the far ear trailing more.
    ears: {
      get pitch(): readonly [number, number] {
        return [-RABBIT_POSE_3D.ears.restNearDeg * DEG, -RABBIT_POSE_3D.ears.restFarDeg * DEG];
      },
      get roll(): readonly [number, number] {
        return [RABBIT_POSE_3D.ears.splayNear, RABBIT_POSE_3D.ears.splayFar];
      },
      get layBack(): number {
        return -RABBIT_POSE_3D.ears.runLayBackDeg * DEG;
      },
    },
  },
  deer: {
    gait: FOLLOWER_GAIT_3D.deer,
    // Large ears set out to each side and tipped back; alert (the ear channel) lifts them by a fraction.
    ears: {
      get pitch(): readonly [number, number] {
        const z = DEER_POSE_3D.neck.lower.pose.setZ * DEG;
        return [z, z];
      },
      get roll(): readonly [number, number] {
        const x = DEER_POSE_3D.neck.lower.pose.setX * DEG;
        return [x, -x];
      },
      get gain(): number {
        return DEER_POSE_3D.neck.lower.pose.setZ2;
      },
      flick: {
        get roll(): number {
          return POSE_QUADRUPED_3D.EAR_FLICK;
        },
        get period(): number {
          return DEER_POSE_3D.neck.lower.pose.period;
        },
        get period2(): number {
          return DEER_POSE_3D.neck.lower.pose.period2;
        },
        get offset(): number {
          return DEER_POSE_3D.neck.lower.pose.flick;
        },
        get dur(): number {
          return DEER_POSE_3D.neck.lower.pose.flick2;
        },
      },
    },
    head: {
      get bob(): number {
        return DEER_POSE_3D.neck.setZ;
      },
      get alert(): number {
        return DEER_POSE_3D.neck.setZ2;
      },
      get fold(): number {
        return DEER_POSE_3D.neck.setZ3;
      },
    },
    legs: {
      get fold(): LegKeys['fold'] {
        const L = DEER_POSE_3D.legs;
        return { fore: L.fold, hind: L.fold2, foreLo: L.lower.pose.fold, hindLo: L.lower.pose.fold2 };
      },
      get step(): LegKeys['step'] {
        return { fore: DEER_POSE_3D.legs.lower.pose.step, hind: DEER_POSE_3D.legs.lower.pose.step2 };
      },
      get hock(): number {
        return DEER_POSE_3D.hockDeg * DEG;
      },
    },
  },
};
