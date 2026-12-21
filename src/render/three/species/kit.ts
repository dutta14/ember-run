import { BufferAttribute, Color, Euler, IcosahedronGeometry, Matrix4, Quaternion, Vector3, type BufferGeometry } from 'three';
import { ART } from '../../../config';
import { mergeOwned, withOutlineNormals } from '../geometry';

/** Low-poly actor kit shared by the fox (actors.ts) and every species builder. */

export const DEG = Math.PI / 180;

export const lin = (hex: number): Color => new Color(hex);

export type Painter = (px: number, py: number, pz: number, nx: number, ny: number, nz: number) => Color;

/** Bake transform + per-vertex colour (chosen by position/normal) into a part. */
export function part(g: BufferGeometry, sx: number, sy: number, sz: number, x: number, y: number, z: number, paint: Color | Painter, rx = 0, ry = 0, rz = 0): BufferGeometry {
  const ng = g.index ? g.toNonIndexed() : g;
  if (ng !== g) g.dispose();
  const m = new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromEuler(new Euler(rx, ry, rz)), new Vector3(sx, sy, sz));
  // Colour from the unscaled local shape so "lower 35%" etc. are independent of size.
  const pos = ng.getAttribute('position');
  const nor = ng.getAttribute('normal');
  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const c = typeof paint === 'function' ? paint(pos.getX(i), pos.getY(i), pos.getZ(i), nor.getX(i), nor.getY(i), nor.getZ(i)) : paint;
    col[i * 3] = c.r;
    col[i * 3 + 1] = c.g;
    col[i * 3 + 2] = c.b;
  }
  ng.setAttribute('color', new BufferAttribute(col, 3));
  ng.applyMatrix4(m);
  return ng;
}

export const ico = (d = 1): BufferGeometry => new IcosahedronGeometry(1, d);

/** Stable 0..1 hash of a position (shared vertices get the same value, so jitter never cracks a mesh). */
export function hash3(x: number, y: number, z: number, salt = 0): number {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + salt * 19.19) * 43758.5453;
  return s - Math.floor(s);
}

/**
 * Down or fur: pushes each vertex of a unit shape in or out along its radius by ±`amt` (hashed), and
 * widens it by `taper`·(−y) so a sphere becomes an egg, wider at the bottom.
 */
export function fluff(g: BufferGeometry, amt: number, taper = 0, salt = 0): BufferGeometry {
  const pos = g.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const k = 1 + (hash3(x, y, z, salt) - 0.5) * 2 * amt;
    const w = k * (1 - taper * y);
    pos.setXYZ(i, x * w, y * k, z * w);
  }
  g.computeVertexNormals();
  return g;
}

/** A body part and its outline hull. */
export interface Shape {
  geo: BufferGeometry;
  /** Silhouette parts only (eyes and nose get no hull of their own), with smoothed extrusion normals. */
  hull: BufferGeometry;
}

export function shape(parts: BufferGeometry[]): Shape {
  const big = parts.filter((p) => {
    p.computeBoundingSphere();
    return (p.boundingSphere?.radius ?? 0) >= ART.OUTLINE.minPart;
  });
  const hull = withOutlineNormals(mergeOwned(big.map((p) => p.clone())));
  return { geo: mergeOwned(parts), hull };
}
