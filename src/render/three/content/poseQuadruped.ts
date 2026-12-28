import { type Bone, Quaternion, Vector3 } from 'three';
import { airKey } from '../species/gait';
import type { FollowerMotionSpec } from '../species/motion';
import type { LimbPose } from '../species/types';
import type { ContentInstance } from './types';

/** The bones a follower's pose drives; the body's lean and fold ride on the instance transform, the tail rests. */
const LEGS = ['fore_upper_r', 'fore_upper_l', 'hind_upper_r', 'hind_upper_l'] as const;
const SHINS = ['fore_lower_r', 'fore_lower_l', 'hind_lower_r', 'hind_lower_l'] as const;
const POSED = ['head', 'ear_r', 'ear_l', ...LEGS, ...SHINS] as const;
type PosedBone = (typeof POSED)[number];

/** Leg phase offsets (rad, LEGS order): a walker trots on diagonal pairs, a hopper bounds with each pair together. */
const TROT = [0, Math.PI, Math.PI, 0] as const;
const BOUND = [0, 0, Math.PI, Math.PI] as const;
/** Peak hip swing (rad) at stride 1; a hopper's reach and tuck in the air where its spec has no leg keys. */
export const SWING = 0.42;
export const REACH = { fore: -0.6, hind: 0.6 } as const;
/** Lying down: forearms fold back under the chest, thighs swing forward under the belly; the lower legs fold flat. */
export const FOLD = { fore: -0.25, hind: 1.25, foreLo: -2.5, hindLo: 2.5 } as const;

interface Joint {
  readonly bone: Bone;
  readonly rest: Quaternion;
  /** The animal's lateral (+Z) and up (+Y) axes in the bone's own rest frame. */
  readonly pitch: Vector3;
  readonly yaw: Vector3;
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
    out[name] = { bone, rest: bone.quaternion.clone(), pitch: new Vector3(0, 0, 1).applyQuaternion(local), yaw: new Vector3(0, 1, 0).applyQuaternion(local) };
  }
  return out;
}

function set(j: Joint | undefined, pitch: number, yaw = 0): void {
  if (!j) return;
  j.bone.quaternion.copy(j.rest).multiply(A.setFromAxisAngle(j.pitch, pitch)).multiply(B.setFromAxisAngle(j.yaw, yaw));
}

/**
 * A follower's `LimbPose` on a skinned quadruped (architecture §3.5): rest-relative pitch (about the animal's lateral
 * axis) and yaw (about its up axis) per bone. Gait swings the legs from the phase and stride (walkers with `strideM`
 * trot, hoppers bound), the air blend takes the spec's airborne keys, the fold tucks the legs, and the head and ears
 * take the pose's look and ear channels. Allocates nothing.
 */
export function poseQuadruped(p: LimbPose, spec: FollowerMotionSpec, joints: QuadrupedJoints): void {
  const phases = spec.strideM === undefined ? BOUND : TROT;
  const keys = spec.air.legs;
  for (let i = 0; i < 4; i++) {
    const leg = LEGS[i];
    const shin = SHINS[i];
    if (!leg || !shin) continue;
    const fore = i < 2;
    const ph = p.phase + (phases[i] ?? 0);
    const gait = Math.sin(ph) * SWING * p.stride;
    const airUp = keys ? airKey(fore ? keys.foreUp : keys.hindUp, p.jump) : fore ? REACH.fore : REACH.hind;
    const up = gait + (airUp - gait) * p.air;
    const lift = Math.max(0, Math.cos(ph)) * Math.min(1, p.stride);
    const step = fore ? -1.1 * lift : 0.8 * lift;
    const lo = step + ((keys ? airKey(fore ? keys.foreLo : keys.hindLo, p.jump) : 0) - step) * p.air;
    set(joints[leg], up * (1 - p.fold) + (fore ? FOLD.fore : FOLD.hind) * p.fold);
    set(joints[shin], lo * (1 - p.fold) + (fore ? FOLD.foreLo : FOLD.hindLo) * p.fold);
  }
  set(joints.head, p.headPitch, p.headYaw);
  set(joints.ear_r, p.ear);
  set(joints.ear_l, p.ear);
}
