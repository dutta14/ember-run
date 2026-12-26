import { Group, Object3D } from 'three';
import { QUADRUPED_BONES, type GeneratorName, type SocketName } from '../../../content/contract';
import { createActorLook, DEFAULT_LOOK_SPEC } from '../look';
import { buildFoxRig, fox, FOX_BONE, FOX_TAIL_N, foxGeometry } from '../species/fox';
import type { ContentInstance, ContentModel, LookContext } from './types';

/**
 * Procedural generators (architecture §5): a manifest `source.generator` name → the builder behind it. Each returns
 * the same `ContentModel` an authored file gives, so the loader and the debug placement can't tell them apart.
 * M8 registers the fox; M9 moves the rest of the cast here.
 */

/** Contract name of fox bone `i` (FOX_BONE order; the tail continues `tail_1…`). */
const boneName = (i: number): string => QUADRUPED_BONES[i]?.[0] ?? `tail_${i - FOX_BONE.tail}`;

/** Where the fox's sockets ride: bone and position in that bone's frame (fox-local metres). */
const FOX_SOCKETS: Readonly<Record<SocketName, readonly [bone: number, x: number, y: number, z: number]>> = {
  socket_mouth: [FOX_BONE.head, 0.18, -0.03, 0],
  socket_back: [FOX_BONE.body, 0, 0.12, 0],
  socket_head: [FOX_BONE.head, 0, 0.07, 0],
};

function foxModel(ctx: LookContext): ContentModel {
  const look = createActorLook(ctx.fog, fox.look ?? DEFAULT_LOOK_SPEC, ctx.ember, 'fox');
  const hulls = look.contour ? [look.contour] : [];
  const shape = foxGeometry(hulls.length > 0);
  const instantiate = (): ContentInstance => {
    const root = new Group();
    const rig = buildFoxRig(root, look.lit, hulls, shape);
    rig.bones.forEach((b, i) => (b.name = boneName(i)));
    const sockets = new Map<SocketName, Object3D>();
    for (const [name, [bone, x, y, z]] of Object.entries(FOX_SOCKETS) as [SocketName, (typeof FOX_SOCKETS)[SocketName]][]) {
      const s = new Object3D();
      s.name = name;
      s.position.set(x, y, z);
      rig.bones[bone]?.add(s);
      sockets.set(name, s);
    }
    const skeleton = rig.meshes[0]?.skeleton;
    return { root, sockets, skeleton, dispose: () => skeleton?.dispose() };
  };
  const triangles = (shape.geo.index?.count ?? shape.geo.getAttribute('position').count) / 3;
  return {
    kind: 'procedural',
    stats: { triangles, bones: FOX_BONE.tail + FOX_TAIL_N, bytes: 0 },
    look,
    instantiate,
    dispose() {
      shape.geo.dispose();
      shape.hull?.dispose();
      look.dispose();
    },
  };
}

/** Typed against the contract's list, so a name with no builder (or the reverse) is a type error (decision 15). */
export const GENERATORS: Readonly<Record<GeneratorName, (ctx: LookContext) => ContentModel>> = { fox: foxModel };
