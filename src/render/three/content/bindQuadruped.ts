import { type Bone, type Object3D, Quaternion, Vector3 } from 'three';
import { QUADRUPED_BONES } from '../../../content/contract';
import { FOX_BONE, FOX_LEGS, FOX_TAIL_N } from '../species/fox';
import { foxGait, foxGaitHz, foxLegTarget, type GaitFrame, type LegAngles, type PawPath } from '../species/gait';

const DEG = Math.PI / 180;
/** Bends per pose: FOX_BONE order, the tail running on to `tail_9`. */
const N = FOX_BONE.tail + FOX_TAIL_N;
const Q = new Quaternion();
const V = new Vector3();

/** Contract name of fox bone `i` (the quadruped table, then `tail_1…`). */
const boneName = (i: number): string => QUADRUPED_BONES[i]?.[0] ?? `tail_${i - FOX_BONE.tail}`;

/** One frame of a quadruped's motion: a bend per bone (rad, about its lateral axis) and the body's lift (rig units). */
interface QuadrupedPose {
  readonly bend: Float32Array;
  lift: number;
}

export const createPose = (): QuadrupedPose => ({ bend: new Float32Array(N), lift: 0 });

/**
 * Today's fox gait as plain bends (architecture §5, criterion 20): body nod, haunch flex, the stabilised head, the four
 * two-bone legs and a swinging tail, from the same gait solver `actors.ts` drives the fox with. Each driver owns its
 * clock, so placed animals can run out of phase; nothing is allocated per frame.
 */
export class FoxGaitDriver {
  private readonly g: GaitFrame = { moving: false, u: 0, duty: 0, travel: 0, bob: 0, crouch: 0, hipH: 0, gaitPitch: 0, pitch: 0, flex: 0, calm: 1, air: 0, jump: 0.5 };
  private readonly paw: PawPath = { x: 0, lift: 0, swing: 0, stance: true };
  private readonly leg: LegAngles = { a: 0, k: 0 };

  /** `phase` is the cycle offset (0..1). */
  constructor(private phase: number) {}

  sample(out: QuadrupedPose, speed: number, scale: number, dt: number, calm: number): void {
    const G = this.g;
    const v = Math.abs(speed);
    const hz = foxGaitHz(v);
    this.phase = (this.phase + dt * hz) % 1;
    G.moving = v > 0.2;
    G.calm = calm;
    foxGait(G, FOX_LEGS, v, scale, hz, this.phase, 0, true, Math.min(1, v / 4));
    G.pitch = G.gaitPitch;
    G.air = 0;
    const b = out.bend;
    b[FOX_BONE.body] = G.gaitPitch;
    b[FOX_BONE.hind] = G.flex;
    b[FOX_BONE.head] = -G.gaitPitch * 0.7 - G.flex * 0.3;
    b[FOX_BONE.earN] = b[FOX_BONE.earF] = -6 * DEG * Math.max(-1, Math.min(1, G.bob * 60)) * calm;
    for (let i = 0; i < 4; i++) {
      const leg = FOX_LEGS[i];
      if (!leg) continue;
      foxLegTarget(leg, G, this.paw, this.leg);
      b[FOX_BONE.leg + i] = this.leg.a;
      b[FOX_BONE.shin + i] = this.leg.k;
    }
    const swing = G.moving ? 4 * DEG * calm : 0;
    for (let i = 0; i < FOX_TAIL_N; i++) b[FOX_BONE.tail + i] = -((i === 0 ? 10 * DEG : 0) + swing * Math.sin(2 * Math.PI * this.phase - 0.55 * i));
    out.lift = G.hipH;
  }
}

/**
 * A quadruped rig found by contract bone names (criterion 20) under an instance root: the fox's 14 named bones map
 * one-to-one, `tail_k` drives fox tail bone k for k < min(rig tails, 10), and extra rig tail bones stay at rest.
 * Bends are written about the animal's lateral axis in the rig's own frame, read once from the instance at bind time:
 * a procedural fox bends about its local Z, an authored rig (faces +Z, turned +90° about Y on load) about its −X.
 */
export class QuadrupedBinding {
  private readonly bones: (Object3D | undefined)[];
  private readonly axis = new Vector3();
  private readonly restY: number;
  /** The rig has every bone the gait drives (the 14 named ones and `tail_0`). */
  readonly ok: boolean;

  constructor(root: Object3D) {
    const named = new Map<string, Object3D>();
    root.traverse((o) => void ((o as Bone).isBone && !named.has(o.name) && named.set(o.name, o)));
    this.bones = Array.from({ length: N }, (_, i) => named.get(boneName(i)));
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
