import { type BufferGeometry, ConeGeometry, CylinderGeometry } from 'three';
import { fgTrunkRadius } from './fgTrunk';
import { mergeOwned } from './geometry';
import { FG_TRUNK_3D, FG_TRUNK_GEOMETRY_3D } from '../../config/look/three/trees';

/** Tapered trunk with bark-ready normals and a few self-pruned branch stubs (metres). */
export function fgTrunkGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  const rings = [-FG_TRUNK_3D.FG_TRUNK_ROOT, 0, 0.4, 1.2, 3, 6, 10, 16, 24, 40, FG_TRUNK_3D.FG_TRUNK_H];
  for (let i = 0; i < rings.length - 1; i++) {
    const y0 = rings[i] as number;
    const y1 = rings[i + 1] as number;
    const c = new CylinderGeometry(fgTrunkRadius(y1), fgTrunkRadius(y0), y1 - y0, 14, 1, true);
    c.translate(0, (y0 + y1) / 2, 0);
    parts.push(c);
  }
  for (const b of FG_TRUNK_GEOMETRY_3D.BRANCHES) {
    const r0 = fgTrunkRadius(b.y);
    const c = new ConeGeometry(b.r, b.len, 6, 1, true);
    // Cone points +y; lay it along +x, tilt up, yaw a little toward/away from the camera.
    c.translate(0, b.len / 2, 0);
    c.rotateZ(-Math.PI / 2 + b.up);
    c.rotateY(b.yaw);
    c.translate(r0 * 0.8, b.y, 0);
    parts.push(c);
  }
  return mergeOwned(parts);
}
