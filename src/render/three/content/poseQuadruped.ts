import { type Bone, Quaternion, Vector3 } from 'three';
import { airKey } from '../species/gait';
import type { FollowerMotionSpec } from '../species/motion';
import type { EarSet, FollowerRig } from '../species/followerRig';
import type { LimbPose } from '../species/types';
import type { ContentInstance } from './types';
import { solveGait, steadyHead, type GaitBind } from './legSolver';
import { POSE_QUADRUPED_3D } from '../../../config/look/actors/rig';

/** The bones a follower's pose drives; the body's lean and fold ride on the instance transform, the tail rests. */
const LEGS = ['fore_upper_r', 'fore_upper_l', 'hind_upper_r', 'hind_upper_l'] as const;
const SHINS = ['fore_lower_r', 'fore_lower_l', 'hind_lower_r', 'hind_lower_l'] as const;
const POSED = ['body', 'hind', 'head', 'ear_r', 'ear_l', ...LEGS, ...SHINS] as const;
type PosedBone = (typeof POSED)[number];

/** Leg phase offsets (rad, LEGS order): a walker trots on diagonal pairs, a hopper bounds with each pair together. */
const TROT = [0, Math.PI, Math.PI, 0] as const;
const BOUND = [0, 0, Math.PI, Math.PI] as const;
/** The lower legs' swing bend where the rig has no leg keys. */
const STEP = POSE_QUADRUPED_3D.STEP;

export interface Joint {
  readonly bone: Bone;
  readonly rest: Quaternion;
  /** The animal's lateral (+Z), up (+Y) and forward (+X) axes in the bone's own rest frame. */
  readonly pitch: Vector3;
  readonly yaw: Vector3;
  readonly roll: Vector3;
}

/** A rig's posed bones with their rest rotations and axes, read once at bind (rigs may face any way in their file). */
export type QuadrupedJoints = Readonly<Partial<Record<PosedBone, Joint>>>;

const A = new Quaternion();
const B = new Quaternion();

export function bindJoints(inst: ContentInstance): QuadrupedJoints {
  const { root } = inst;
  root.updateMatrixWorld(true);
  const toRoot = root.getWorldQuaternion(new Quaternion()).invert();
  const out: Partial<Record<PosedBone, Joint>> = {};
  for (const name of POSED) {
    const bone = inst.bone(name);
    if (!bone) continue;
    const local = bone.getWorldQuaternion(new Quaternion()).premultiply(toRoot).invert();
    out[name] = { bone, rest: bone.quaternion.clone(), pitch: new Vector3(0, 0, 1).applyQuaternion(local), yaw: new Vector3(0, 1, 0).applyQuaternion(local), roll: new Vector3(1, 0, 0).applyQuaternion(local) };
  }
  return out;
}

function set(j: Joint | undefined, pitch: number, yaw = 0): void {
  if (!j) return;
  j.bone.quaternion.copy(j.rest).multiply(A.setFromAxisAngle(j.pitch, pitch)).multiply(B.setFromAxisAngle(j.yaw, yaw));
}

/** An ear: roll then pitch (the batch ears' Euler order), rest-relative. */
function setEar(j: Joint | undefined, pitch: number, roll: number): void {
  if (!j) return;
  j.bone.quaternion.copy(j.rest).multiply(A.setFromAxisAngle(j.roll, roll)).multiply(B.setFromAxisAngle(j.pitch, pitch));
}

/**
 * A follower's `LimbPose` on a skinned quadruped (architecture §3.5): rest-relative pitch (about the animal's lateral
 * axis) and yaw (about its up axis) per bone. Gait swings the legs from the phase and stride (walkers with `strideM`
 * trot, hoppers bound), the air blend takes the spec's airborne keys, the fold tucks the legs, and the head and ears
 * take the pose's look and ear channels (on the rig's ear set, where it has one). Allocates nothing.
 */
export function poseQuadruped(p: LimbPose, spec: FollowerMotionSpec, joints: QuadrupedJoints, rig: FollowerRig = {}, gait: GaitBind | null = null): void {
  if (rig.gait && gait) {
    const body = solveGait(p, rig.gait, gait, spec.air.legs, rig.legs?.fold ?? POSE_QUADRUPED_3D.FOLD, rig.legs?.hock ?? 0, set);
    const h = rig.head;
    set(joints.head, steadyHead(rig.gait, body, p) + p.headPitch + (h ? h.alert * p.ear - h.fold * p.fold : 0), p.headYaw);
    poseEars(p, joints, rig);
    return;
  }
  const phases = spec.strideM === undefined ? BOUND : TROT;
  const keys = spec.air.legs;
  const legs = rig.legs;
  const fold = legs?.fold ?? POSE_QUADRUPED_3D.FOLD;
  const hock = legs?.hock ?? 0;
  for (let i = 0; i < 4; i++) {
    const leg = LEGS[i];
    const shin = SHINS[i];
    if (!leg || !shin) continue;
    const fore = i < 2;
    const ph = p.phase + (phases[i] ?? 0);
    const gait = (fore ? 0 : -hock) + Math.sin(ph) * POSE_QUADRUPED_3D.SWING * p.stride;
    const airUp = keys ? airKey(fore ? keys.foreUp : keys.hindUp, p.jump) : fore ? POSE_QUADRUPED_3D.REACH.fore : POSE_QUADRUPED_3D.REACH.hind;
    const up = gait + (airUp - gait) * p.air;
    const lift = Math.max(0, Math.cos(ph)) * Math.min(1, p.stride);
    const step = fore ? (legs?.step.fore ?? STEP.fore) * lift : hock + (legs?.step.hind ?? STEP.hind) * lift;
    const lo = step + ((keys ? airKey(fore ? keys.foreLo : keys.hindLo, p.jump) : 0) - step) * p.air;
    set(joints[leg], up * (1 - p.fold) + (fore ? fold.fore : fold.hind) * p.fold);
    set(joints[shin], lo * (1 - p.fold) + (fore ? fold.foreLo : fold.hindLo) * p.fold);
  }
  const h = rig.head;
  set(joints.head, p.headPitch + (h ? h.bob * Math.sin(2 * p.phase) * p.stride + h.alert * p.ear - h.fold * p.fold : 0), p.headYaw);
  poseEars(p, joints, rig);
}

/** The ears on the rig's ear set (or the pose's ear channel where it has none), with their twitch. */
function poseEars(p: LimbPose, joints: QuadrupedJoints, rig: FollowerRig): void {
  const e = rig.ears;
  if (!e) {
    set(joints.ear_r, p.ear);
    set(joints.ear_l, p.ear);
    return;
  }
  const ear = p.ear * (e.gain ?? 1) + (e.layBack ?? 0) * p.stride;
  setEar(joints.ear_r, e.pitch[0] + ear, e.roll[0] + flick(e, 0, p.t));
  setEar(joints.ear_l, e.pitch[1] + ear, e.roll[1] - flick(e, 1, p.t));
}

/** Ear `j`'s twitch at time `t` (s): out to its side for `dur` s on its own rhythm, else 0. */
function flick(e: EarSet, j: 0 | 1, t: number): number {
  const f = e.flick;
  if (!f) return 0;
  return (t + j * f.offset) % (f.period + j * f.period2) < f.dur ? f.roll : 0;
}
