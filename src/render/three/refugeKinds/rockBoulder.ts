import { Vector3 } from 'three';
import { ROCK_OUTCROP_3D } from '../../../config/look/three/refuges';
import { h01 } from '../frame';

/**
 * The rock refuge's pieces (M9.98 decisions 57, 64–67): smooth, egg-shaped or plane-cut icospheres with low-frequency
 * radial noise, sharing their vertices so the normals are smooth (rounded stone, never crystal facets). Each piece keeps
 * out of the mouth's opening (`Gap`) and the props run band. Colour is not chosen here: `rockShade` paints every vertex
 * from its position and smooth normal afterwards, and bakes the occlusion from the pieces' solids.
 */

/** What a vertex is painted as. */
export const TAG_ROCK = 0;
export const TAG_TURF = 1;
export const TAG_FRINGE = 2;
export const TAG_INSIDE = 3;
export const TAG_DIRT = 4;

export interface Out {
  pos: number[];
  idx: number[];
  /** Per vertex: `TAG_*` and the piece's value (a multiplier on the rock's grey, ~0.85–1.1). */
  tag: number[];
  tone: number[];
}

export const newOut = (): Out => ({ pos: [], idx: [], tag: [], tone: [] });

/** The mouth's opening, kept clear of rock: `edge(side, y)` is its left (−1) or right (+1) side at height `y`. */
export interface Gap {
  edge: (side: -1 | 1, y: number) => number;
  /** The opening's top at `x` (its sloping roof; the floor outside the opening). */
  roof: (x: number) => number;
  /** The apex's height (the opening is closed above it) and the floor. */
  apex: number;
  floor: number;
  /** Rock in front of `zBack` is carved; behind it the crack's back wall hides it. */
  zBack: number;
  /** The props run band: below `bandY`, nothing comes forward of `bandZ`; above it, nothing forward of `lipZ`. */
  bandY: number;
  bandZ: number;
  lipZ: number;
  xMin: number;
  xMax: number;
  footAt: (x: number) => number;
}

export interface Piece {
  x: number;
  y: number;
  z: number;
  rx: number;
  ry: number;
  rz: number;
  /** Tilt about z (radians, + leans the top toward −x). */
  lean: number;
  sub: number;
  salt: number;
  /** −1 / +1: a flank, kept to its side of the opening; 0: over the opening, lifted onto its roof. */
  side: -1 | 0 | 1;
  /** The piece's value (a multiplier on the grey), so neighbouring boulders read apart. */
  tone: number;
  /** Egg taper: the top this much narrower than the middle (0 an ellipsoid). */
  egg?: number;
  /** Plane cuts: flattened faces for an angular mass (0 a rounded boulder). */
  cuts?: number;
  /** Radial noise (share of the radius); the config's `ROUGH` when left out. */
  rough?: number;
}

/** A piece's solid for the baked occlusion: its ellipsoid, leaned. */
export interface Solid {
  x: number;
  y: number;
  z: number;
  rx: number;
  ry: number;
  rz: number;
  cos: number;
  sin: number;
}

interface Mesh {
  v: number[];
  f: number[];
}

const ICO: Mesh[] = [];

/** The unit icosphere at `sub` subdivisions (20 · 4^sub triangles), shared vertices, outward winding. */
function icosphere(sub: number): Mesh {
  const hit = ICO[sub];
  if (hit) return hit;
  const t = (1 + Math.sqrt(5)) / 2;
  const v: number[] = [];
  const put = (a: number, b: number, c: number): number => {
    const l = Math.hypot(a, b, c);
    v.push(a / l, b / l, c / l);
    return v.length / 3 - 1;
  };
  const corners = [
    [-1, t],
    [1, t],
    [-1, -t],
    [1, -t],
  ] as const;
  for (const [a, b] of corners) put(a, b, 0);
  for (const [a, b] of corners) put(0, a, b);
  for (const [a, b] of corners) put(b, 0, a);
  let f = [
    0, 11, 5, 0, 5, 1, 0, 1, 7, 0, 7, 10, 0, 10, 11, 1, 5, 9, 5, 11, 4, 11, 10, 2, 10, 7, 6, 7, 1, 8, 3, 9, 4, 3, 4, 2,
    3, 2, 6, 3, 6, 8, 3, 8, 9, 4, 9, 5, 2, 4, 11, 6, 2, 10, 8, 6, 7, 9, 8, 1,
  ];
  for (let s = 0; s < sub; s++) {
    const mid = new Map<number, number>();
    const half = (a: number, b: number): number => {
      const key = Math.min(a, b) * 65536 + Math.max(a, b);
      const got = mid.get(key);
      if (got !== undefined) return got;
      const m = put(
        (v[a * 3] ?? 0) + (v[b * 3] ?? 0),
        (v[a * 3 + 1] ?? 0) + (v[b * 3 + 1] ?? 0),
        (v[a * 3 + 2] ?? 0) + (v[b * 3 + 2] ?? 0),
      );
      mid.set(key, m);
      return m;
    };
    const next: number[] = [];
    for (let i = 0; i < f.length; i += 3) {
      const a = f[i] ?? 0;
      const b = f[i + 1] ?? 0;
      const c = f[i + 2] ?? 0;
      const ab = half(a, b);
      const bc = half(b, c);
      const ca = half(c, a);
      next.push(a, ab, ca, b, bc, ab, c, ca, bc, ab, bc, ca);
    }
    f = next;
  }
  const m = { v, f };
  ICO[sub] = m;
  return m;
}

/** Hash of lattice point (x, y, z) with `salt`, 0..1. */
function lattice(x: number, y: number, z: number, salt: number): number {
  return h01(Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791), salt);
}

/** Smooth 3D value noise, 0..1 (trilinear over a hashed lattice with a smoothstep fade). */
export function vnoise3(x: number, y: number, z: number, salt: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fy = y - iy;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const uz = fz * fz * (3 - 2 * fz);
  const at = (dx: number, dy: number, dz: number): number => lattice(ix + dx, iy + dy, iz + dz, salt);
  const x00 = at(0, 0, 0) + (at(1, 0, 0) - at(0, 0, 0)) * ux;
  const x10 = at(0, 1, 0) + (at(1, 1, 0) - at(0, 1, 0)) * ux;
  const x01 = at(0, 0, 1) + (at(1, 0, 1) - at(0, 0, 1)) * ux;
  const x11 = at(0, 1, 1) + (at(1, 1, 1) - at(0, 1, 1)) * ux;
  const y0 = x00 + (x10 - x00) * uy;
  const y1 = x01 + (x11 - x01) * uy;
  return y0 + (y1 - y0) * uz;
}

/** Keeps a point out of the opening, behind the run band, above the buried foot and inside the span. */
export function keep(g: Gap, side: -1 | 0 | 1, p: Vector3): void {
  const O = ROCK_OUTCROP_3D;
  if (p.z > g.zBack) {
    const l = g.edge(-1, p.y) - 0.06;
    const r = g.edge(1, p.y) + 0.06;
    if (side < 0) p.x = Math.min(p.x, l);
    else if (side > 0) p.x = Math.max(p.x, r);
    else p.y = Math.max(p.y, g.roof(p.x) + 0.06);
  }
  p.x = Math.min(g.xMax, Math.max(g.xMin, p.x));
  p.y = Math.max(p.y, g.footAt(p.x) - O.BURY);
  p.z = Math.min(p.z, p.y < g.bandY ? g.bandZ : g.lipZ);
}

/** Adds a vertex; returns its index. */
export function vert(o: Out, p: Vector3, tag: number, tone: number): number {
  o.pos.push(p.x, p.y, p.z);
  o.tag.push(tag);
  o.tone.push(tone);
  return o.pos.length / 3 - 1;
}

const p = new Vector3();
const u = new Vector3();
const cut = new Vector3();

/** A boulder or rock mass: a smooth, noisy, egg-shaped or plane-cut, scaled, leaning icosphere. Returns its solid. */
export function boulder(o: Out, g: Gap, b: Piece): Solid {
  const O = ROCK_OUTCROP_3D;
  const m = icosphere(b.sub);
  const rough = b.rough ?? O.ROUGH;
  const egg = b.egg ?? 0;
  const cuts = b.cuts ?? 0;
  const cos = Math.cos(b.lean);
  const sin = Math.sin(b.lean);
  const count = m.v.length / 3;
  // A per-piece turn of the unit sphere, so the noise and the cuts differ from rock to rock.
  const yaw = h01(b.salt, 997) * Math.PI * 2;
  const tilt = (h01(b.salt, 998) - 0.5) * Math.PI;
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const ct = Math.cos(tilt);
  const st = Math.sin(tilt);
  const base = o.pos.length / 3;
  // Only a piece that beds into the ground gets a flattened underside (a perched one stays round underneath).
  const bed = b.y - b.ry * 0.7 < g.footAt(b.x) + 0.4;
  for (let i = 0; i < count; i++) {
    const vx = m.v[i * 3] ?? 0;
    const vy0 = m.v[i * 3 + 1] ?? 0;
    const vz0 = m.v[i * 3 + 2] ?? 0;
    const vy = vy0 * ct - vz0 * st;
    const vz = vy0 * st + vz0 * ct;
    u.set(vx * cy + vz * sy, vy, vz * cy - vx * sy);
    // Plane cuts: sideways and frontal planes (never the top), so a mass reads as broken rock with flat faces.
    for (let c = 0; c < cuts; c++) {
      const a = h01(b.salt, 40 + c) * Math.PI * 2;
      const up = (h01(b.salt, 50 + c) - 0.6) * 0.8;
      cut.set(Math.cos(a), up, Math.sin(a)).normalize();
      const off = 0.62 + 0.22 * h01(b.salt, 60 + c);
      const d = u.dot(cut);
      if (d > off) u.addScaledVector(cut, off - d);
    }
    // A flattened underside where it beds into the ground.
    if (bed && u.y < -0.55) u.y = -0.55 + (u.y + 0.55) * 0.35;
    const r = 1 + rough * (vnoise3(u.x * O.ROUGH_FREQ, u.y * O.ROUGH_FREQ, u.z * O.ROUGH_FREQ, b.salt) * 2 - 1);
    const t = 1 - egg * u.y;
    const ux = u.x * b.rx * r * t;
    const uy = u.y * b.ry * r;
    const uz = u.z * b.rz * r * t;
    p.set(b.x + ux * cos - uy * sin, b.y + ux * sin + uy * cos, b.z + uz);
    keep(g, b.side, p);
    vert(o, p, TAG_ROCK, b.tone);
  }
  for (const i of m.f) o.idx.push(base + i);
  return { x: b.x, y: b.y, z: b.z, rx: b.rx, ry: b.ry, rz: b.rz, cos, sin };
}

/** How deep point (x, y, z) sits inside solid `s` (0 outside, toward 1 at its centre). */
export function inside(s: Solid, x: number, y: number, z: number): number {
  const dx = x - s.x;
  const dy = y - s.y;
  // Undo the lean (a rotation about z) before scaling to the unit sphere.
  const lx = (dx * s.cos + dy * s.sin) / s.rx;
  const ly = (-dx * s.sin + dy * s.cos) / s.ry;
  const lz = (z - s.z) / s.rz;
  return Math.max(0, 1 - Math.hypot(lx, ly, lz));
}
