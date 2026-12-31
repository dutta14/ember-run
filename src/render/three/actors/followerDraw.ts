import { Matrix4, Mesh, SkinnedMesh, Vector3, type Material, type Object3D } from 'three';
import type { Tier } from '../../../content/contract';
import type { ContentDrawn, SkinnedCopy } from '../../diagnostics';
import { onScreen } from '../content/onScreen';
import { BirdBinding, poseBird } from '../content/bindBird';
import { bindGait } from '../content/legSolver';
import { bindJoints, poseQuadruped } from '../content/poseQuadruped';
import type { FollowerRig } from '../species/followerRig';
import type { ContentHandle, ContentInstance } from '../content/types';
import type { FollowerMotionSpec } from '../species/motion';
import type { LimbPose } from '../species/types';
import { addHalo } from './fox';

type ModelHandle = Extract<ContentHandle, { form: 'model' }>;

/** What one content id's gameplay view drew this frame, and the tier it draws (debug `content.drawn`). */
export type DrawnOf = Pick<ContentDrawn, 'instances' | 'missingFrames' | 'copies'> & { tier?: Tier | undefined };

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
  /** Of those, the animals the renderer drew (reached from the scene with a visible mesh; debug `content.drawn`). */
  readonly shown: number;
  begin(): void;
  /** Add one animal at `world` (its feet; scale and yaw included). False when the species is at its cap. */
  push(world: Matrix4, pose: LimbPose): boolean;
  end(): void;
  dispose(): void;
  /** The copies drawn this frame (skinned draws only; debug `content.drawn`). */
  copies?(): SkinnedCopy[];
}

/** A follower draw's `content.drawn` counts (`ContentUse`): the animals drawn, of those pushed; none without a draw. */
export function drawnUse(draw: FollowerDraw | undefined): { count: () => number; wanted: () => number } | undefined {
  return draw && { count: () => draw.shown, wanted: () => draw.count };
}

/** How a copy is posed on its skeleton, and the bone the diagnostics sample (its turn from rest, rad; null without it). */
interface Poser {
  pose(p: LimbPose): void;
  sample(): number | null;
}

interface Copy {
  readonly inst: ContentInstance;
  readonly poser: Poser;
  /** The rig's `body` bone (its root when the rig has none): what the copy's drawn position is read from. */
  readonly body: Object3D;
  /** `body`'s rest point in the copy's own frame, read once at bind, before any placement. */
  readonly rest: Vector3;
  /** This frame's matrix from `FollowerMotion` (parent space): the batch path draws the animal's body at it. */
  readonly at: Matrix4;
}

/**
 * A follower drawn from a skinned `model` handle (a `?swap=` fixture today, authored art later): one instance per drawn
 * animal, made on first need up to `cap` and hidden when unused, each posed by `poseQuadruped` (or `poseBird` on a bird
 * rig) from the same `LimbPose` the batch path reads. An authored copy is scaled so its height is the motion spec's `top` (animal units);
 * a procedural rig is already in those units. A tier swap (`retarget`) drops the pool; the next frame's pushes grow it
 * again from the new handle.
 */
export class SkinnedFollowers implements FollowerDraw {
  readonly meshes: Mesh[] = [];
  private readonly pool: Copy[] = [];
  private fit: number;
  private n = 0;

  constructor(
    private handle: ModelHandle,
    private readonly spec: FollowerMotionSpec,
    private readonly cap: number,
    private readonly parent: Object3D,
    private readonly heightM: number,
    private readonly rig: FollowerRig = {},
    /** The legacy animal halo (`?halo=1`), drawn on each copy's hull; null otherwise. */
    private readonly halo: Material | null = null,
  ) {
    this.fit = this.fitOf(handle);
  }

  /** A procedural rig is built in the animal's own units (fit 1); an authored one is scaled so its height is `top`. */
  private fitOf(h: ModelHandle): number {
    return h.kind === 'procedural' ? 1 : this.spec.top / this.heightM;
  }

  get count(): number {
    return this.n;
  }

  get shown(): number {
    let k = 0;
    for (let i = 0; i < this.n; i++) if (onScreen((this.pool[i] as Copy).inst.root)) k++;
    return k;
  }

  begin(): void {
    this.n = 0;
  }

  push(world: Matrix4, pose: LimbPose): boolean {
    if (this.n >= this.cap) return false;
    const copy = this.pool[this.n] ?? this.grow();
    this.n++;
    const r = copy.inst.root;
    copy.at.copy(world);
    world.decompose(r.position, r.quaternion, r.scale);
    r.scale.multiplyScalar(this.fit);
    r.visible = true;
    copy.poser.pose(pose);
    return true;
  }

  end(): void {
    for (let i = this.n; i < this.pool.length; i++) {
      const c = this.pool[i];
      if (c) c.inst.root.visible = false;
    }
  }

  /**
   * Each copy drawn this frame (M9 decisions 30, 51): `x` is where the scene graph put its `body` bone (the drawn result),
   * `twinX` where the batch path's matrix puts the same rest point, fitted (`at` · fit · rest), never read back from
   * the copy's own transform.
   */
  copies(): SkinnedCopy[] {
    return this.pool.slice(0, this.n).map(({ poser, body, rest, at }) => {
      const twinX = this.parent.localToWorld(rest.clone().multiplyScalar(this.fit).applyMatrix4(at)).x;
      return { x: body.getWorldPosition(new Vector3()).x, twinX, sampleBone: poser.sample() };
    });
  }

  /** Draw from `next` (the same entry at a new tier) from the next frame on (M9 decision 31). */
  retarget(next: ModelHandle): void {
    this.dispose();
    this.pool.length = 0;
    this.meshes.length = 0;
    // The swap lands between frames: until the next `begin`, nothing is drawn, so a diagnostics read sees no copies.
    this.n = 0;
    this.handle = next;
    this.fit = this.fitOf(next);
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
    const hull = inst.root.children.filter((c): c is SkinnedMesh => c instanceof SkinnedMesh)[1];
    if (this.halo && hull) addHalo(inst.root, hull, this.halo);
    inst.root.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      o.frustumCulled = false;
      this.meshes.push(o);
    });
    const body = inst.bone('body') ?? inst.root;
    const copy = { inst, poser: this.bind(inst), body, rest: inst.root.worldToLocal(body.getWorldPosition(new Vector3())), at: new Matrix4() };
    this.pool.push(copy);
    return copy;
  }

  /** A bird rig (the owlet, decision 11) or a quadruped one, with its planted-feet gait when the species has one. */
  private bind(inst: ContentInstance): Poser {
    if (this.rig.skeleton === 'bird') {
      const b = new BirdBinding(inst);
      const { head } = b;
      return { pose: (p) => poseBird(p, b), sample: () => head.bone.quaternion.angleTo(head.rest) };
    }
    const joints = bindJoints(inst);
    const gait = this.rig.gait ? bindGait(inst, joints) : null;
    const leg = joints.fore_upper_r;
    return { pose: (p) => poseQuadruped(p, this.spec, joints, this.rig, gait), sample: () => (leg ? leg.bone.quaternion.angleTo(leg.rest) : null) };
  }
}
