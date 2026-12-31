import { Group, InstancedMesh, Mesh, type Object3D } from 'three';
import { createActorLook, type ActorLook } from '../../look';
import { rockOutcropBuild } from '../../refugeKinds/rockOutcrop';
import type { ContentInstance, LookContext, ModelContent } from '../types';
import { MATERIALS_3D } from '../../../../config/look/three/scene';
import { addPlants, kitOf, type Kit } from './kitRock';

const none = (): undefined => undefined;

/**
 * The rock refuge (`model` form, architecture §3.3): each placement's outcrop is built for its refuge definition, so
 * the procedural rock keeps its per-definition shape. `RefugeGround` passes a `Mesh` slot carrying its own material;
 * this adds the worn patch, the interior's veils and the plants (the forest's own tuft and shrub kits, shared by
 * every rock) as its children. With no placement (the debug placement) the copy is empty. The look exists for the
 * debug placement only, made on first read.
 */
export function rockModel(ctx: LookContext): ModelContent {
  let look: ActorLook | null = null;
  let kit: Kit | null = null;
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
      const k = (kit ??= kitOf(ctx));
      const b = rockOutcropBuild(placement.def, placement.detail, (x) => placement.footAt(x), undefined, placement.actorBase);
      slot.geometry = b.geometry;
      const worn = new Mesh(b.worn, k.worn);
      const veil = new Mesh(b.veil, k.veil);
      worn.userData.noShadow = veil.userData.noShadow = true;
      worn.renderOrder = 1;
      veil.renderOrder = 2;
      slot.add(worn, veil);
      addPlants(slot, k, b.plants);
      return {
        root: slot,
        bone: none,
        socket: none,
        dispose: () => {
          b.geometry.dispose();
          b.worn.dispose();
          b.veil.dispose();
          for (const o of slot.children) if (o instanceof InstancedMesh) o.dispose();
          slot.clear();
        },
      };
    },
    dispose() {
      look?.dispose();
      if (!kit) return;
      for (const g of [kit.tuft, kit.shrub]) g.dispose();
      for (const m of [kit.plant, kit.worn, kit.veil, kit.veilSoft]) m.dispose();
      kit = null;
    },
  };
}
