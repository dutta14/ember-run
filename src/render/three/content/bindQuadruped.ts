import { type Bone, Quaternion, Vector3 } from 'three';
import { QUADRUPED_BONES } from '../../../content/contract';
import { FOX_BONE, FOX_TAIL_N } from '../species/foxSkeleton';
import type { ContentInstance } from './types';

/** Bends per pose: FOX_BONE order, the tail running on to `tail_9`. */
const N = FOX_BONE.tail + FOX_TAIL_N;
const Q = new Quaternion();
const V = new Vector3();

/** Contract name of fox bone `i` (the quadruped table, then `tail_1…`). */
export const foxBoneName = (i: number): string => QUADRUPED_BONES[i]?.[0] ?? `tail_${i - FOX_BONE.tail}`;

/** One frame of a quadruped's motion: a bend per bone (rad, about its lateral axis) and the body's lift (rig units). */
export interface QuadrupedPose {
  readonly bend: Float32Array;
  lift: number;
}

export const createPose = (): QuadrupedPose => ({ bend: new Float32Array(N), lift: 0 });

/**
 * A quadruped rig found by contract bone names (M8 criterion 20) through the instance's `bone` lookup, so a procedural
 * fox (unnamed bones) and an authored rig bind alike: the fox's 14 named bones map one-to-one, `tail_k` drives fox
 * tail bone k for k < min(rig tails, 10), and extra rig tail bones stay at rest.
 * Bends are written about the animal's lateral axis in the rig's own frame, read once from the instance at bind time:
 * a procedural fox bends about its local Z, an authored rig (faces +Z, turned +90° about Y on load) about its −X.
 */
export class QuadrupedBinding {
  private readonly bones: (Bone | undefined)[];
  private readonly axis = new Vector3();
  private readonly restY: number;
  /** The rig has every bone the gait drives (the 14 named ones and `tail_0`). */
  readonly ok: boolean;

  constructor(inst: ContentInstance) {
    const { root } = inst;
    this.bones = Array.from({ length: N }, (_, i) => inst.bone(foxBoneName(i)));
    this.ok = this.bones.slice(0, FOX_BONE.tail + 1).every((b) => b !== undefined);
    const body = this.bones[FOX_BONE.body];
    this.restY = body?.position.y ?? 0;
    // The bones' parent frame relative to the instance root, then game +Z (the animal's right) into it.
    root.updateMatrixWorld(true);
    Q.identity();
    if (body?.parent) body.parent.getWorldQuaternion(Q).premultiply(root.getWorldQuaternion(new Quaternion()).invert());
    this.axis.set(0, 0, 1).applyQuaternion(Q.invert()).normalize();
  }

  apply(p: QuadrupedPose): void {
    for (let i = 0; i < N; i++) this.bones[i]?.quaternion.setFromAxisAngle(this.axis, p.bend[i] ?? 0);
    const body = this.bones[FOX_BONE.body];
    if (body) body.position.y = this.restY + p.lift;
  }

  /** Bone `i`'s bend about the lateral axis (rad), or null when the rig lacks it. */
  bendOf(i: number): number | null {
    const q = this.bones[i]?.quaternion;
    if (!q) return null;
    V.set(q.x, q.y, q.z);
    return 2 * Math.atan2(V.dot(this.axis), q.w);
  }
}
