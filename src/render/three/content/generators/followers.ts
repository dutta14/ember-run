import type { BufferGeometry } from 'three';
import { deer } from './procedural/deer/body';
import type { FollowerId } from '../../species/motion';
import { owlet } from './procedural/owlet/body';
import { parentOwl } from './procedural/parent-owl/body';
import { rabbit } from './procedural/rabbit/body';
import type { FollowerParts } from '../../species/types';
import type { ContentModel } from '../types';

const FOLLOWER_PARTS: Readonly<Record<FollowerId, FollowerParts>> = { rabbit, deer, owlet, 'parent-owl': parentOwl };

const tris = (g: BufferGeometry): number => (g.index?.count ?? g.getAttribute('position').count) / 3;

/**
 * A follower (`batch` form, architecture §3.2): its body and limb geometry, the same at every tier. How it moves is
 * `FOLLOWER_MOTION[id]`, never part of the handle. Disposes in the order `SpeciesInstances` freed them before M9.
 */
export function followerBatch(id: FollowerId): ContentModel {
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
