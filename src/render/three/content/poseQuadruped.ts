import { type Bone, type Object3D, Quaternion, Vector3 } from 'three';
import { airKey } from '../species/gait';
import type { FollowerMotionSpec } from '../species/motion';
import type { EarSet, FollowerRig } from '../species/followerRig';
import type { ShakeRolls } from '../species/followerShake';
import type { LimbPose } from '../species/types';
import type { ContentInstance } from './types';
import { solveGait, steadyHead, type GaitBind } from './legSolver';
import { POSE_QUADRUPED_3D } from '../../../config/look/actors/rig';

/** The bones a follower's pose drives; the body's lean and fold ride on the instance transform, the tail rests. */
const LEGS = ['fore_upper_r', 'fore_upper_l', 'hind_upper_r', 'hind_upper_l'] as const;
const SHINS = ['fore_lower_r', 'fore_lower_l', 'hind_lower_r', 'hind_lower_l'] as const;
const POSED = ['body', 'hind', 'head', 'ear_r', 'ear_l', 'tail_0', ...LEGS, ...SHINS] as const;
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
  /** The bone's rest offset from its parent (the shake shifts the hind and puts it back each frame). */
  readonly restPos: Vector3;
}

/** A rig's posed bones with their rest rotations and axes, read once at bind (rigs may face any way in their file). */
export type QuadrupedJoints = Readonly<Partial<Record<PosedBone, Joint>>>;

const A = new Quaternion();
const B = new Quaternion();
const C = new Quaternion();
const Q = new Quaternion();
const H = new Vector3();
const M = new Vector3();
const V = new Vector3();
const X = new Vector3();
/** Each leg's sole before the shake (LEGS order), in the body's parent frame. */
const SOLES = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];

export function bindJoints(inst: ContentInstance): QuadrupedJoints {
  const { root } = inst;
  root.updateMatrixWorld(true);
  const toRoot = root.getWorldQuaternion(new Quaternion()).invert();
  const out: Partial<Record<PosedBone, Joint>> = {};
  for (const name of POSED) {
    const bone = inst.bone(name);
    if (!bone) continue;
    const local = bone.getWorldQuaternion(new Quaternion()).premultiply(toRoot).invert();
    out[name] = { bone, rest: bone.quaternion.clone(), pitch: new Vector3(0, 0, 1).applyQuaternion(local), yaw: new Vector3(0, 1, 0).applyQuaternion(local), roll: new Vector3(1, 0, 0).applyQuaternion(local), restPos: bone.position.clone() };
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
    poseShake(p.shake, joints, gait);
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
  poseShake(p.shake, joints, null);
}

/**
 * M9.99's shake-dry on top of the pose: each spine bone rolls about the animal's long axis ahead of its own pitch, the
 * head and tail pitch, the ears flick; each upper leg rolls so its sole stays where it stood (feet planted). The tail
 * rests otherwise. Bones only: the root and the instance transform never move.
 */
function poseShake(s: ShakeRolls, joints: QuadrupedJoints, gait: GaitBind | null): void {
  set(joints.tail_0, s.tailPitch);
  const { body, hind } = joints;
  if (hind) hind.bone.position.copy(hind.restPos);
  const legs = s.body !== 0 || s.hind !== 0 ? gait?.legs : undefined;
  const top = body?.bone.parent ?? null;
  // Where each sole and the hind hips stand before the spine rolls (all in the body's parent frame).
  if (legs && top) {
    for (let i = 0; i < 4; i++) {
      const L = legs[i];
      if (L) soleIn(L.lower.bone, L.soleLocal, top, SOLES[i] as Vector3);
    }
    hipsIn(legs, top, M);
  }
  preRoll(body, s.body);
  preRoll(hind, s.hind);
  // The hind swings round its hips, not its own origin: shift it back so the hips stay over the hind feet.
  if (legs && top && hind && body) {
    hipsIn(legs, top, X);
    X.subVectors(M, X);
    V.copy(body.roll).applyQuaternion(body.rest);
    X.addScaledVector(V, -X.dot(V));
    chain(hind.bone.parent, top, H, Q);
    hind.bone.position.add(X.applyQuaternion(Q.invert()));
  }
  preRoll(joints.head, s.head);
  preRoll(joints.tail_0, s.tail);
  if (s.headPitch !== 0) turn(joints.head, 'pitch', s.headPitch);
  for (let i = 0; i < LEGS.length; i++) {
    const leg = LEGS[i];
    if (!leg) continue;
    const L = legs?.[i];
    if (L && top && body) preRoll(L.upper, plantedRoll(L.upper.bone, L.lower.bone, L.soleLocal, top, body, SOLES[i] as Vector3));
    else preRoll(joints[leg], -(s.body + (leg.startsWith('hind') ? s.hind : 0)));
  }
  turn(joints.ear_r, 'roll', s.earR);
  turn(joints.ear_l, 'roll', -s.earL);
  turn(joints.ear_r, 'pitch', s.earPitch);
  turn(joints.ear_l, 'pitch', s.earPitch);
}

/** Bone `b`'s origin (into `p`) and turn (into `q`) in `top`'s frame, from the bones' local transforms. */
function chain(b: Object3D | null, top: Object3D, p: Vector3, q: Quaternion): void {
  p.set(0, 0, 0);
  q.identity();
  for (let x = b; x && x !== top; x = x.parent) {
    p.applyQuaternion(x.quaternion).add(x.position);
    q.premultiply(x.quaternion);
  }
}

/** The sole at `local` in `lower`'s frame, in `top`'s frame, into `out`. */
function soleIn(lower: Bone, local: Vector3, top: Object3D, out: Vector3): Vector3 {
  chain(lower, top, out, Q);
  return out.add(X.copy(local).applyQuaternion(Q));
}

/** The midpoint of the legs' hips that hang from the hind, in `top`'s frame, into `out` (0 with none). */
function hipsIn(legs: GaitBind['legs'], top: Object3D, out: Vector3): void {
  out.set(0, 0, 0);
  let n = 0;
  for (const L of legs) {
    if (!L?.underHind) continue;
    chain(L.upper.bone, top, H, Q);
    out.add(H);
    n++;
  }
  if (n > 0) out.divideScalar(n);
}

/**
 * The roll (rad, about the long axis) that brings a leg's sole back over `sole`, where it stood before the spine rolled:
 * in the plane across the animal (up, lateral), from the bones as now posed. What is left is a hair of height, which the
 * planted-feet test measures horizontally.
 */
function plantedRoll(upper: Bone, lower: Bone, local: Vector3, top: Object3D, body: Joint, sole: Vector3): number {
  chain(upper, top, H, Q);
  soleIn(lower, local, top, V).sub(H);
  X.copy(body.pitch).applyQuaternion(body.rest);
  const vz = V.dot(X);
  const want = sole.dot(X) - H.dot(X);
  const vy = V.dot(X.copy(body.yaw).applyQuaternion(body.rest));
  const r = Math.hypot(vy, vz);
  if (r === 0) return 0;
  const c = Math.max(-1, Math.min(1, want / r));
  const beta = Math.atan2(vz, vy);
  const a = wrap(Math.asin(c) - beta);
  const b = wrap(Math.PI - Math.asin(c) - beta);
  return Math.abs(a) <= Math.abs(b) ? a : b;
}

const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/** Roll `j` by `a` about the animal's long axis before the rest of its posed turn: rest · roll · (rest⁻¹ · posed). */
function preRoll(j: Joint | undefined, a: number): void {
  if (!j || a === 0) return;
  C.copy(j.rest).invert().multiply(j.bone.quaternion);
  j.bone.quaternion.copy(j.rest).multiply(A.setFromAxisAngle(j.roll, a)).multiply(C);
}

/** One more turn of `j` by `a` about its rest-frame `axis`, after its posed turn. */
function turn(j: Joint | undefined, axis: 'pitch' | 'roll', a: number): void {
  if (!j || a === 0) return;
  j.bone.quaternion.multiply(A.setFromAxisAngle(j[axis], a));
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
