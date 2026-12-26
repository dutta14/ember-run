import { BufferAttribute, BufferGeometry } from 'three';
import { buildTree } from '../../treeKit';
import type { Species } from '../../treeSpecies';
import { proceduralKit } from '../kit';
import type { KitContent } from '../types';

/**
 * A tree species (`kit` form, architecture §3.2): its unit-height geometry at the three distance LODs `Forest` draws,
 * the same at every quality tier. Attributes per vertex: `aPart` (part, y, rim, whorl), `aAnchor` (where burnt foliage
 * collapses to) and `aCard` (leaf card corner).
 */
export function treeKit(species: Species): KitContent {
  return proceduralKit(
    ([0, 1, 2] as const).map((lod) => {
      const d = buildTree(species, lod);
      const g = new BufferGeometry();
      g.setAttribute('position', new BufferAttribute(d.position, 3));
      g.setAttribute('normal', new BufferAttribute(d.normal, 3));
      g.setAttribute('aPart', new BufferAttribute(d.part, 4));
      g.setAttribute('aAnchor', new BufferAttribute(d.anchor, 3));
      g.setAttribute('aCard', new BufferAttribute(d.card, 4));
      return g;
    }),
  );
}
