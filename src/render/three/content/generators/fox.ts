import { Group, Object3D } from 'three';
import type { SocketName } from '../../../../content/contract';
import { foxBoneName } from '../bindQuadruped';
import { createActorLook, type ActorLook } from '../../look';
import { buildFoxRig, foxGeometry } from './procedural/fox/body';
import { FOX_BONE, FOX_TAIL_N } from '../../species/foxSkeleton';
import { FOX_LOOK } from '../../species/motion';
import type { ContentInstance, ContentModel, LookContext } from '../types';

/** Fox bone index by contract name (FOX_BONE order; the tail continues `tail_1…`). */
const BONE_INDEX: ReadonlyMap<string, number> = new Map(Array.from({ length: FOX_BONE.tail + FOX_TAIL_N }, (_, i) => [foxBoneName(i), i]));

/** Where the fox's sockets ride: bone and position in that bone's frame (fox-local metres). */
export const FOX_SOCKETS: Readonly<Record<SocketName, readonly [bone: number, x: number, y: number, z: number]>> = {
  socket_mouth: [FOX_BONE.head, 0.18, -0.03, 0],
  socket_back: [FOX_BONE.body, 0, 0.12, 0],
  socket_head: [FOX_BONE.head, 0, 0.07, 0],
};

/**
 * The fox (`model` form): the same skinned rig at every tier. The look is made on first read, where the gameplay
 * fox's look always was (after the scene's first actor objects, before the followers'), so material ids keep their
 * order (M9 decision 20); the geometry has no id the scene digest sees.
 */
export function foxModel(ctx: LookContext): ContentModel {
  let look: ActorLook | null = null;
  const lookOf = (): ActorLook => (look ??= createActorLook(ctx.fog, FOX_LOOK, ctx.ember, 'fox'));
  const shape = foxGeometry(true);
  const instantiate = (parent?: Object3D): ContentInstance => {
    const root = parent ?? new Group();
    const l = lookOf();
    const rig = buildFoxRig(root, l.lit, l.contour ? [l.contour] : [], shape);
    const sockets = new Map<SocketName, Object3D>();
    const skeleton = rig.meshes[0]?.skeleton;
    return {
      root,
      skeleton,
      bone: (name) => {
        const i = BONE_INDEX.get(name);
        return i === undefined ? undefined : rig.bones[i];
      },
      socket: (name) => {
        let s = sockets.get(name);
        if (!s) {
          const [bone, x, y, z] = FOX_SOCKETS[name];
          s = new Object3D();
          s.name = name;
          s.position.set(x, y, z);
          rig.bones[bone]?.add(s);
          sockets.set(name, s);
        }
        return s;
      },
      dispose: () => skeleton?.dispose(),
    };
  };
  const triangles = (shape.geo.index?.count ?? shape.geo.getAttribute('position').count) / 3;
  return {
    form: 'model',
    kind: 'procedural',
    stats: { triangles, bones: FOX_BONE.tail + FOX_TAIL_N, bytes: 0 },
    get look() {
      return lookOf();
    },
    instantiate,
    dispose() {
      shape.geo.dispose();
      shape.hull?.dispose();
      look?.dispose();
    },
  };
}
