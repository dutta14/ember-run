import type { Object3D } from 'three';
import type { SocketName } from '../../../content/contract';
import type { ContentRegistry } from '../../../content/registry';
import { createPose, QuadrupedBinding, type QuadrupedPose } from '../content/bindQuadruped';
import type { ContentHandle, ContentInstance } from '../content/types';

type ModelHandle = Extract<ContentHandle, { form: 'model' }>;

/**
 * An authored model drawn as the fox (`?swap=fox:<id>`): one instance under the fox root, fitted to the fox's height,
 * the snout (the carried ember's anchor) on its `socket_mouth`, and its rig driven through `QuadrupedBinding` from the
 * fox's pose. A tier swap builds the next one before this one is disposed (M9 decision 31).
 */
export class AuthoredFox {
  private readonly inst: ContentInstance;
  private readonly rig: QuadrupedBinding | null;
  private readonly pose: QuadrupedPose = createPose();

  constructor(registry: ContentRegistry, handle: ModelHandle, root: Object3D, snout: Object3D) {
    const inst = (this.inst = handle.instantiate(root));
    inst.root.scale.setScalar((registry.get('fox')?.heightM ?? 1) / (registry.get(handle.id)?.heightM ?? 1));
    const rig = new QuadrupedBinding(inst);
    this.rig = rig.ok ? rig : null;
    (inst.socket('socket_mouth') ?? inst.bone('head') ?? inst.root).add(snout);
  }

  /** The model's socket `name`, if it has one (riders sit on `socket_back`, P15). */
  socket(name: SocketName): Object3D | undefined {
    return this.inst.socket(name);
  }

  /** Pose the model from the fox's contract-bone bends (`sample` fills them). */
  apply(sample: (out: QuadrupedPose) => void): void {
    if (!this.rig) return;
    sample(this.pose);
    this.rig.apply(this.pose);
  }

  dispose(): void {
    this.inst.root.removeFromParent();
    this.inst.dispose();
  }
}
