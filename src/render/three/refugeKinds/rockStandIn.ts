import { BufferAttribute, BufferGeometry, type MeshLambertMaterial } from 'three';
import type { KitPartName } from '../../../content/contract';
import { lambert } from '../materials';
import { rockKitBlocks, type BlockSpan } from '../../shared/rockKitBlocks';
import type { RockFormation } from '../../shared/rockShelter';
import { type KitContext, kitPartShape, rockKitPlacer } from '../content/generators/kitRock';
import type { RockKitPlacer } from '../content/types';
import type { KitShapes } from './rockKit';
import { ROCK_KIT_3D } from '../../../config/look/three/refuges';

/** The six faces of a box: the axis it faces along, its sign, and its corners as [x, y, z] picks of min (0) or max (1). */
const FACES: readonly (readonly [axis: 0 | 1 | 2, sign: 1 | -1, corners: readonly (readonly [0 | 1, 0 | 1, 0 | 1])[]])[] = [
  [0, 1, [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]]],
  [0, -1, [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]]],
  [1, 1, [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]]],
  [1, -1, [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]]],
  [2, 1, [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]]],
  [2, -1, [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]]],
];

/** `spans` as one indexed geometry of flat-shaded boxes (4 vertices and 2 triangles a face, wound outward). */
export function blocksGeometry(spans: readonly BlockSpan[]): BufferGeometry {
  const pos = new Float32Array(spans.length * 24 * 3);
  const nrm = new Float32Array(spans.length * 24 * 3);
  const idx = new Uint16Array(spans.length * 36);
  let v = 0;
  let t = 0;
  for (const [x0, x1, y0, y1, z0, z1] of spans) {
    const lim = [
      [x0, x1],
      [y0, y1],
      [z0, z1],
    ] as const;
    for (const [axis, sign, corners] of FACES) {
      const base = v;
      for (const c of corners) {
        for (let k = 0 as 0 | 1 | 2; k < 3; k = (k + 1) as 0 | 1 | 2) {
          pos[v * 3 + k] = lim[k][c[k]];
          nrm[v * 3 + k] = k === axis ? sign : 0;
        }
        v++;
      }
      idx.set([base, base + 1, base + 2, base, base + 2, base + 3], t);
      t += 6;
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setAttribute('normal', new BufferAttribute(nrm, 3));
  g.setIndex(new BufferAttribute(idx, 1));
  return g;
}

/**
 * The code-built stand-in for a formation's rock kit (M9.982 decision 10, after the swap): `rockKitBlocks`' plain boxes
 * (no small stones), measured as an authored kit is, assembled by the same `rockKitPlacer` with the full dressing (worn
 * patch, veils, plants), untextured in the scenery's look. It draws while the formation's kit is missing, loading or
 * failed, so a refuge is never missing and still reads as shelter; every tier draws the same boxes, inside the Low
 * budget.
 */
export function rockStandIn(ctx: KitContext, formation: RockFormation): RockKitPlacer & { dispose(): void } {
  const blocks = rockKitBlocks(formation, 0);
  const geos: Partial<Record<KitPartName, BufferGeometry>> = {};
  const shapes: KitShapes = {};
  for (const [name, spans] of Object.entries(blocks.parts) as [KitPartName, readonly BlockSpan[]][]) {
    const g = blocksGeometry(spans);
    const at = (s: 'socket_mouth_l' | 'socket_mouth_r'): [number, number, number] | null => {
      const k = blocks.sockets.find((o) => o.parent === name && o.name === s);
      return k ? [k.at[0], k.at[1], k.at[2]] : null;
    };
    const l = at('socket_mouth_l');
    const r = at('socket_mouth_r');
    shapes[name] = kitPartShape(g, l && r ? { l, r } : null);
    geos[name] = g;
  }
  const material: MeshLambertMaterial = lambert(ctx.fog, { color: ROCK_KIT_3D.C_STAND_IN }, 'er-fog-rock-stand-in');
  const placer = rockKitPlacer(ctx, { geos, shapes, material });
  return {
    shapes,
    place: (slot, p) => placer.place(slot, p),
    dispose() {
      placer.dispose();
      for (const g of Object.values(geos)) g.dispose();
      material.dispose();
    },
  };
}
