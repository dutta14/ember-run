import { Mesh, Vector3, type Matrix4, type Object3D } from 'three';
import type { Tier } from '../../../content/contract';
import type { ContentDrawn, SkinnedCopy } from '../../diagnostics';
import { bindJoints, poseQuadruped, type QuadrupedJoints } from '../content/poseQuadruped';
import type { ContentHandle, ContentInstance } from '../content/types';
import type { FollowerMotionSpec } from '../species/motion';
import type { LimbPose } from '../species/types';

type ModelHandle = Extract<ContentHandle, { form: 'model' }>;

/** What one content id's gameplay view drew this frame, and the tier it draws (debug `content.drawn`). */
export type DrawnOf = Pick<ContentDrawn, 'instances' | 'copies'> & { tier?: Tier | undefined };

/**
 * How one follower species is drawn (architecture §3.5): the instanced `batch` path (`SpeciesInstances`) or a pool of
 * skinned `model` copies (`SkinnedFollowers`). `FollowerMotion` pushes each animal's world transform and pose; it never
 * knows which.
 */
export interface FollowerDraw {
  /** Every mesh drawn for the species; the first is the body (diagnostics). */
  readonly meshes: readonly Mesh[];
  /** Animals pushed since `begin`. */
  readonly count: number;
  begin(): void;
  /** Add one animal at `world` (its feet; scale and yaw included). False when the species is at its cap. */
  push(world: Matrix4, pose: LimbPose): boolean;
  end(): void;
  dispose(): void;
  /** The copies drawn this frame (skinned draws only; debug `content.drawn`). */
  copies?(): SkinnedCopy[];
}

interface Copy {
  readonly inst: ContentInstance;
  readonly joints: QuadrupedJoints;
  /** Where `FollowerMotion` placed the animal this frame (parent space). */
  readonly twin: Vector3;
}

/**
 * A follower drawn from a skinned `model` handle (a `?swap=` fixture today, authored art later): one instance per drawn
 * animal, made on first need up to `cap` and hidden when unused, each posed by `poseQuadruped` from the same
 * `LimbPose` the batch path reads. The copy is scaled so its height is the motion spec's `top` (animal units). A tier
 * swap (`retarget`) drops the pool; the next frame's pushes grow it again from the new handle.
 */
export class SkinnedFollowers implements FollowerDraw {
  readonly meshes: Mesh[] = [];
  private readonly pool: Copy[] = [];
  private readonly fit: number;
  private n = 0;

  constructor(
    private handle: ModelHandle,
    private readonly spec: FollowerMotionSpec,
    private readonly cap: number,
    private readonly parent: Object3D,
    heightM: number,
  ) {
    this.fit = spec.top / heightM;
  }

  get count(): number {
    return this.n;
  }

  begin(): void {
    this.n = 0;
  }

  push(world: Matrix4, pose: LimbPose): boolean {
    if (this.n >= this.cap) return false;
    const copy = this.pool[this.n] ?? this.grow();
    this.n++;
    const r = copy.inst.root;
    copy.twin.setFromMatrixPosition(world);
    world.decompose(r.position, r.quaternion, r.scale);
    r.scale.multiplyScalar(this.fit);
    r.visible = true;
    poseQuadruped(pose, this.spec, copy.joints);
    return true;
  }

  end(): void {
    for (let i = this.n; i < this.pool.length; i++) {
      const c = this.pool[i];
      if (c) c.inst.root.visible = false;
    }
  }

  copies(): SkinnedCopy[] {
    return this.pool.slice(0, this.n).map(({ inst, joints, twin }) => {
      const leg = joints.fore_upper_r;
      const twinX = this.parent.localToWorld(twin.clone()).x;
      return { x: inst.root.getWorldPosition(new Vector3()).x, twinX, sampleBone: leg ? leg.bone.quaternion.angleTo(leg.rest) : null };
    });
  }

  /** Draw from `next` (the same entry at a new tier, so the same fit) from the next frame on (M9 decision 31). */
  retarget(next: ModelHandle): void {
    this.dispose();
    this.pool.length = 0;
    this.meshes.length = 0;
    this.handle = next;
  }

  dispose(): void {
    for (const c of this.pool) {
      c.inst.root.removeFromParent();
      c.inst.dispose();
    }
  }

  private grow(): Copy {
    const inst = this.handle.instantiate();
    this.parent.add(inst.root);
    inst.root.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      o.frustumCulled = false;
      this.meshes.push(o);
    });
    const copy = { inst, joints: bindJoints(inst), twin: new Vector3() };
    this.pool.push(copy);
    return copy;
  }
}
