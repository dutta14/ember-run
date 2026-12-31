import { Quaternion, Vector3, type Bone } from 'three';
import { BIRD_BONES } from '../../../content/contract';
import { OWLET_POSE_3D } from '../../../config/look/actors/owlet';
import { DEG } from '../species/kit';
import type { LimbPose } from '../species/types';
import type { ContentInstance } from './types';

/** A bound bone: its rest rotation and the game's lateral (pitch), up (yaw) and forward (roll) axes in its own frame. */
interface BirdJoint {
  readonly bone: Bone;
  readonly rest: Quaternion;
  readonly restY: number;
  readonly pitch: Vector3;
  readonly yaw: Vector3;
  readonly roll: Vector3;
}

const A = new Quaternion();
const B = new Quaternion();

function joint(bone: Bone, toRoot: Quaternion): BirdJoint {
  const local = bone.getWorldQuaternion(new Quaternion()).premultiply(toRoot).invert();
  return { bone, rest: bone.quaternion.clone(), restY: bone.position.y, pitch: new Vector3(0, 0, 1).applyQuaternion(local), yaw: new Vector3(0, 1, 0).applyQuaternion(local), roll: new Vector3(1, 0, 0).applyQuaternion(local) };
}

/**
 * A bird rig bound by contract bone names (asset contract §6, M9.985 criterion 33): every `BIRD_BONES` bone is
 * required, and a missing one throws naming it; `beak_lower` is optional (decision 11). Turns are written about the
 * game's axes read in each bone's own frame at bind, so a procedural owlet and an authored rig (faces +Z) bind alike.
 */
export class BirdBinding {
  readonly body: BirdJoint;
  readonly head: BirdJoint;
  /** Upper wing bones, near (`_r`) then far. */
  readonly wings: readonly [BirdJoint, BirdJoint];
  readonly legs: readonly [BirdJoint, BirdJoint];
  readonly beak: BirdJoint | null;

  constructor(inst: ContentInstance) {
    const { root } = inst;
    root.updateMatrixWorld(true);
    const toRoot = root.getWorldQuaternion(new Quaternion()).invert();
    const all = new Map<string, BirdJoint>();
    for (const [name] of BIRD_BONES) {
      const bone = inst.bone(name);
      if (!bone) throw new Error(`bindBird: the rig has no bone "${name}" (asset contract §6)`);
      all.set(name, joint(bone, toRoot));
    }
    const need = (name: string): BirdJoint => all.get(name) as BirdJoint;
    this.body = need('body');
    this.head = need('head');
    this.wings = [need('wing_upper_r'), need('wing_upper_l')];
    this.legs = [need('leg_r'), need('leg_l')];
    const beak = inst.bone('beak_lower');
    this.beak = beak ? joint(beak, toRoot) : null;
  }
}

/** Turn `j` from rest by `pitch` (+ tips forward end up), then `yaw` and `roll` about the game's axes. */
function turn(j: BirdJoint, pitch: number, yaw = 0, roll = 0): void {
  j.bone.quaternion.copy(j.rest).multiply(A.setFromAxisAngle(j.yaw, yaw)).multiply(B.setFromAxisAngle(j.pitch, pitch));
  if (roll) j.bone.quaternion.multiply(A.setFromAxisAngle(j.roll, roll));
}

/**
 * One frame of the owlet on its bones (criterion 34): the head turns by `headYaw` and pitches by `headPitch`
 * (look-around, call, ride steadying); the lower beak opens with `call`; the wing stubs raise with `flap` and close
 * as it perches (`fold`); the legs fold under a body sunk over them.
 */
export function poseBird(p: LimbPose, b: BirdBinding): void {
  const P = OWLET_POSE_3D.perch;
  turn(b.head, p.headPitch, p.headYaw);
  if (b.beak) turn(b.beak, OWLET_POSE_3D.headLimb.lower.pose.setZ * DEG * p.call);
  const wing = p.flap - P.wingIn * DEG * p.fold;
  turn(b.wings[0], 0, 0, -wing);
  turn(b.wings[1], 0, 0, wing);
  const leg = P.legFold * DEG * p.fold;
  turn(b.legs[0], leg);
  turn(b.legs[1], leg);
  b.body.bone.position.y = b.body.restY - P.sink * p.fold;
}
