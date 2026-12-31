import { Color, Vector4, type BufferGeometry } from 'three';
import { MATERIALS_3D } from '../../../../config/look/three/scene';
import { createActorLook, type ActorLook } from '../../look';
import { FOLLOWER_MOTION, type FollowerId } from '../../species/motion';
import type { FollowerParts } from '../../species/types';
import { rigidInstance, rigTriangles, type RigidBody } from '../rigidSkin';
import type { ContentModel, LookContext } from '../types';
import { deerRig } from './procedural/deer/body';
import { owletRig } from './procedural/owlet/body';
import { parentOwl } from './procedural/parent-owl/body';
import { rabbitRig } from './procedural/rabbit/body';

/** Followers still on the instanced `batch` path: the parent owl (until M16 A2, decision 5). */
type BatchId = Exclude<FollowerId, SkinnedId>;
/** Followers drawn as rigid-skinned models on a standard skeleton (decision 3): the owlet on the bird's (WP-4). */
export type SkinnedId = 'rabbit' | 'deer' | 'owlet';

const FOLLOWER_PARTS: Readonly<Record<BatchId, FollowerParts>> = { 'parent-owl': parentOwl };
const FOLLOWER_RIGS: Readonly<Record<SkinnedId, () => RigidBody>> = { rabbit: rabbitRig, deer: deerRig, owlet: owletRig };

/**
 * A follower as a rigid-skinned procedural `model` (decision 3): one merged body and hull per species, one copy per
 * drawn animal, posed through its bones. Its look is the family's 'animal' program with no ember light of its own,
 * as the batch look was (the followers never took the fox's ember).
 */
export function followerModel(id: SkinnedId, ctx: LookContext): ContentModel {
  const rig = FOLLOWER_RIGS[id]();
  let look: ActorLook | null = null;
  const lookOf = (): ActorLook => (look ??= createActorLook(ctx.fog, FOLLOWER_MOTION[id].look ?? MATERIALS_3D.DEFAULT_LOOK_SPEC, { uEmber: { value: new Vector4() }, uEmberCol: { value: new Color() } }, 'animal'));
  return {
    form: 'model',
    kind: 'procedural',
    stats: { triangles: rigTriangles(rig), bones: rig.bones.length, bytes: 0 },
    get look() {
      return lookOf();
    },
    instantiate: () => {
      const l = lookOf();
      return rigidInstance(rig, l.lit, l.contour ? [l.contour] : []);
    },
    dispose() {
      rig.geo.dispose();
      rig.hull?.dispose();
      look?.dispose();
    },
  };
}

const tris = (g: BufferGeometry): number => (g.index?.count ?? g.getAttribute('position').count) / 3;

/**
 * A follower (`batch` form, architecture §3.2): its body and limb geometry, the same at every tier. How it moves is
 * `FOLLOWER_MOTION[id]`, never part of the handle. Disposes in the order `SpeciesInstances` freed them before M9.
 */
export function followerBatch(id: BatchId): ContentModel {
  const p = FOLLOWER_PARTS[id];
  const parts = { body: p.body(), limbs: p.limbs() };
  const geos: BufferGeometry[] = [];
  const own = (...g: (BufferGeometry | null)[]): void => {
    for (const x of g) if (x) geos.push(x);
  };
  own(parts.body.geo, parts.body.hull);
  for (const l of parts.limbs) own(l.geo, l.hull, l.lower?.geo ?? null, l.lower?.hull ?? null);
  const triangles = tris(parts.body.geo) + parts.limbs.reduce((n, l) => n + tris(l.geo) * l.anchors.length + (l.lower ? tris(l.lower.geo) * l.anchors.length * l.lower.anchors.length : 0), 0);
  return {
    form: 'batch',
    kind: 'procedural',
    stats: { triangles, bones: 0, bytes: 0 },
    parts,
    dispose() {
      for (const g of geos) g.dispose();
    },
  };
}
