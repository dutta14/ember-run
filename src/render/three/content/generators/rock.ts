import { Group, Mesh, type Object3D } from 'three';
import { createActorLook, type ActorLook } from '../../look';
import { rockOutcropGeometry } from '../../refugeKinds/rockOutcrop';
import type { ContentInstance, LookContext, ModelContent } from '../types';
import { MATERIALS_3D } from '../../../../config/look/three/scene';

const none = (): undefined => undefined;

/**
 * The rock refuge (`model` form, architecture §3.3): each placement's outcrop is built for its refuge definition, so
 * the procedural rock keeps its per-definition shape. `RefugeGround` passes a `Mesh` slot carrying its own material;
 * with no placement (the debug placement) the copy is empty. The look exists for the debug placement only, made on
 * first read.
 */
export function rockModel(ctx: LookContext): ModelContent {
  let look: ActorLook | null = null;
  return {
    form: 'model',
    kind: 'procedural',
    stats: { triangles: 0, bones: 0, bytes: 0 },
    get look() {
      return (look ??= createActorLook(ctx.fog, { ...MATERIALS_3D.DEFAULT_LOOK_SPEC, contour: 'large' }, ctx.ember, 'content'));
    },
    instantiate(slot?: Object3D, placement?): ContentInstance {
      if (!placement) return { root: slot ?? new Group(), bone: none, socket: none, dispose: none };
      if (!(slot instanceof Mesh)) throw new Error('refuge-rock: a placed outcrop is built into a Mesh slot');
      const geo = rockOutcropGeometry(placement.def, placement.detail, (x) => placement.footAt(x));
      slot.geometry = geo;
      return { root: slot, bone: none, socket: none, dispose: () => geo.dispose() };
    },
    dispose() {
      look?.dispose();
    },
  };
}
