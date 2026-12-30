import { Box3, type Object3D, Vector3 } from 'three';
import type { RefugeDefOf } from '../../../sim/terrain';
import { ROCK_OUTCROP_3D } from '../../../config/look/three/refuges';

const box = new Box3();
const size = new Vector3();

/**
 * Fit an authored rock (`root`, unparented) to the refuge `def` it stands for (architecture §3.4): its bounding box is
 * stretched to the outcrop's span in x, its foot-to-top height (`mass.height`) and its depth (`mass.depth`), seated on
 * the trail with its front at `FACE_Z` (M9.98). The crack's slots are laid out from the def, so an authored rock with
 * its mouth over `shelter` shares them. The procedural rock needs no fit: it is built for `def`.
 */
export function fitRock(root: Object3D, def: RefugeDefOf<'rock'>): void {
  const { x0, x1 } = def;
  const foot = def.waterY;
  const top = def.waterY + def.mass.height;
  root.position.set(0, 0, 0);
  root.scale.set(1, 1, 1);
  root.updateMatrixWorld(true);
  box.setFromObject(root).getSize(size).max(new Vector3(1e-6, 1e-6, 1e-6));
  root.scale.set((x1 - x0) / size.x, (top - foot) / size.y, def.mass.depth / size.z);
  root.position.set((x0 + x1) / 2 - ((box.min.x + box.max.x) / 2) * root.scale.x, foot - box.min.y * root.scale.y, ROCK_OUTCROP_3D.FACE_Z - box.max.z * root.scale.z);
}
