import { BufferAttribute, BufferGeometry, CircleGeometry, Color, Euler, IcosahedronGeometry, Matrix4, Quaternion, Vector3 } from 'three';
import { ART } from '../../../config';
import { smoothstep } from '../colorMath';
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

// ───────────── M4.5 A2: anatomical geometry helpers (spec §3.1–§3.3, §7) ─────────────

/** Hermite smoothstep(a, b, v): the shared colorMath helper under the kit's historical name. */
export const smooth = smoothstep;

/** A loft painter also gets `t`, the spine parameter 0 (first ring) … 1 (last ring), for markings along the body. */
export type LoftPainter = (px: number, py: number, pz: number, nx: number, ny: number, nz: number, t: number) => Color;

/** One ring of a loft: centre on the spine, vertical and lateral radius (an ellipse). */
export type Ring = readonly [x: number, y: number, z: number, ry: number, rz: number];

/** Fur faceting (spec §3.2): ±`v` value jitter from a hash of the rest position (shared vertices agree, no cracks). */
export function furJitter(c: Color, x: number, y: number, z: number, v = 0.04): Color {
  return c.multiplyScalar(1 + (hash3(x, y, z, 7) - 0.5) * 2 * v);
}

/**
 * A lofted mass along a spine (spec §7): elliptical rings perpendicular to the spine's tangent in the x–y plane,
 * closed with a cone to a point at each end. Normals for painting are the smooth ring normals; the mesh itself
 * renders flat-shaded (painterly facets, D8). Returns a non-indexed geometry with a `color` attribute, like `part`.
 */
export function loft(rings: readonly Ring[], sides: number, paint: Color | LoftPainter, jitter = 0.04): BufferGeometry {
  const n = rings.length;
  const pos: number[] = [];
  const nor: number[] = [];
  const ts: number[] = [];
  const tan = new Vector3();
  const up = new Vector3();
  const side = new Vector3(0, 0, 1);
  for (let i = 0; i < n; i++) {
    const r = rings[i];
    const a = rings[Math.max(0, i - 1)];
    const b = rings[Math.min(n - 1, i + 1)];
    if (!r || !a || !b) continue;
    tan.set(b[0] - a[0], b[1] - a[1], 0).normalize();
    up.crossVectors(side, tan).normalize();
    for (let s = 0; s < sides; s++) {
      const th = (s / sides) * Math.PI * 2;
      const cu = Math.cos(th);
      const sz = Math.sin(th);
      pos.push(r[0] + up.x * cu * r[3], r[1] + up.y * cu * r[3], r[2] + sz * r[4]);
      // Ellipse normal: scale by the inverse radii, then normalise.
      const ex = (up.x * cu) / Math.max(1e-4, r[3]);
      const ey = (up.y * cu) / Math.max(1e-4, r[3]);
      const ez = sz / Math.max(1e-4, r[4]);
      const l = Math.hypot(ex, ey, ez) || 1;
      nor.push(ex / l, ey / l, ez / l);
      ts.push(n > 1 ? i / (n - 1) : 0);
    }
  }
  // End points (cone caps) pushed slightly past the end rings along the spine.
  const cap = (i: number, j: number, t: number): number => {
    const r = rings[i];
    const q = rings[j];
    if (!r || !q) return 0;
    tan.set(r[0] - q[0], r[1] - q[1], r[2] - q[2]).normalize();
    const k = Math.min(r[3], r[4]) * 0.6;
    pos.push(r[0] + tan.x * k, r[1] + tan.y * k, r[2] + tan.z * k);
    nor.push(tan.x, tan.y, tan.z);
    ts.push(t);
    return pos.length / 3 - 1;
  };
  const c0 = cap(0, 1, 0);
  const c1 = cap(n - 1, n - 2, 1);
  const idx: number[] = [];
  for (let i = 0; i < n - 1; i++)
    for (let s = 0; s < sides; s++) {
      const s1 = (s + 1) % sides;
      const a = i * sides + s;
      const b = i * sides + s1;
      const c = (i + 1) * sides + s;
      const d = (i + 1) * sides + s1;
      idx.push(a, b, c, b, d, c);
    }
  for (let s = 0; s < sides; s++) {
    const s1 = (s + 1) % sides;
    idx.push(c0, s1, s);
    idx.push(c1, (n - 1) * sides + s, (n - 1) * sides + s1);
  }
  const col = new Float32Array(pos.length);
  const tmpC = new Color();
  for (let v = 0; v < pos.length / 3; v++) {
    const x = pos[v * 3] ?? 0;
    const y = pos[v * 3 + 1] ?? 0;
    const z = pos[v * 3 + 2] ?? 0;
    const c = typeof paint === 'function' ? paint(x, y, z, nor[v * 3] ?? 0, nor[v * 3 + 1] ?? 0, nor[v * 3 + 2] ?? 0, ts[v] ?? 0) : tmpC.copy(paint);
    furJitter(tmpC.copy(c), x, y, z, jitter);
    col[v * 3] = tmpC.r;
    col[v * 3 + 1] = tmpC.g;
    col[v * 3 + 2] = tmpC.b;
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('color', new BufferAttribute(col, 3));
  g.setIndex(idx);
  const ng = g.toNonIndexed();
  g.dispose();
  ng.computeVertexNormals();
  return ng;
}

/** Catchlight colour (spec §3.3, `#fff8ec`). */
export const GLINT = 0xfff8ec;

/**
 * An eye on the side of a head (spec §3.3): a dark almond disc (`len` × `h`), an optional ring and iris, and a
 * catchlight upper-front. `side` +1 is the +z (camera) side. Returns the parts to add to a shape.
 */
export function eye(x: number, y: number, z: number, side: 1 | -1, len: number, h: number, dark: Color, opts: { ring?: Color; iris?: Color; tilt?: number } = {}): BufferGeometry[] {
  const ry = side > 0 ? 0 : Math.PI;
  const tilt = opts.tilt ?? 0;
  const out: BufferGeometry[] = [];
  const disc = (r: number, sx: number, sy: number, dz: number, c: Color, seg = 10, dx = 0, dy = 0): void => {
    out.push(part(new CircleGeometry(r, seg), sx, sy, 1, x + dx, y + dy, z + dz * side, c, 0, ry, tilt));
  };
  const r = len / 2;
  if (opts.ring) disc(r * 1.25, 1, (h / len) * 1.05, 0, opts.ring);
  if (opts.iris) {
    disc(r, 1, h / len, 0.001, opts.iris);
    disc(r * 0.42, 1, (h / len) * 1.1, 0.002, dark, 8);
  } else disc(r, 1, h / len, 0.001, dark);
  // Catchlight: upper-front, 0.012–0.016 u.
  disc(Math.max(0.006, Math.min(0.008, len * 0.15)), 1, 1, 0.003, new Color(GLINT), 6, r * 0.3, h * 0.22);
  return out;
}

/** Result of `plantedLeg`: hip angle (rad, + swings the paw forward) and swing lift 0..1. */
export interface LegSwing {
  a: number;
  lift: number;
}

/**
 * Spec §3.4 "no foot slide": the hip angle of a straight leg of length `reach` at cycle phase `u` (0..1, footfall
 * at 0). In stance (u < duty) the paw's offset from the hip falls linearly by `travel` (the distance the body
 * moves during stance, local units), so the paw holds still on the ground; in the swing it eases forward again.
 */
export function plantedLeg(u: number, duty: number, travel: number, reach: number, out: LegSwing): LegSwing {
  const k = u - Math.floor(u);
  let x: number;
  if (k < duty) {
    x = travel * (0.5 - k / duty);
    out.lift = 0;
  } else {
    const s = (k - duty) / (1 - duty);
    x = travel * (smooth(0, 1, s) - 0.5);
    out.lift = Math.sin(Math.PI * s);
  }
  out.a = Math.asin(Math.max(-0.9, Math.min(0.9, x / reach)));
  return out;
}
