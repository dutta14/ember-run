import { Box3, type Object3D, Vector3 } from 'three';
import type { RefugeDefOf } from '../../../sim/terrain';
import { ROCK_FIT_3D } from '../../../config/look/three/refuges';

const box = new Box3();
const size = new Vector3();

/**
 * Fit an authored rock (`root`, unparented) to the refuge `def` it stands for (architecture §3.4): its bounding box is
 * stretched to the boulders' span in x, their foot-to-top height and the outcrop's depth, seated on the lowest foot and
 * centred on the span and at `Z_MID`. The procedural rock needs no fit: it is built for `def`.
 */
export function fitRock(root: Object3D, def: RefugeDefOf<'rock'>): void {
  const bs = def.boulders;
  const x0 = Math.min(...bs.map((b) => b.x0));
  const x1 = Math.max(...bs.map((b) => b.x1));
  const foot = Math.min(...bs.map((b) => b.foot));
  const top = Math.max(...bs.map((b) => b.top));
  root.position.set(0, 0, 0);
  root.scale.set(1, 1, 1);
  root.updateMatrixWorld(true);
  box.setFromObject(root).getSize(size).max(new Vector3(1e-6, 1e-6, 1e-6));
  root.scale.set((x1 - x0) / size.x, (top - foot) / size.y, (2 * ROCK_FIT_3D.Z_HALF) / size.z);
  root.position.set((x0 + x1) / 2 - ((box.min.x + box.max.x) / 2) * root.scale.x, foot - box.min.y * root.scale.y, ROCK_FIT_3D.Z_MID - ((box.min.z + box.max.z) / 2) * root.scale.z);
}
