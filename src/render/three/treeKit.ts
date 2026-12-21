import { h01 } from './frame';

/**
 * Procedural tree kit (M3.5 design spec §B.2): unit-height, non-indexed low-poly trees for
 * three species at three LODs. Pure (no three.js objects) so the triangle budgets and
 * determinism are unit-testable. Charred branch stubs are built into the same geometry and
 * scaled by `branchK` in the shader, so live and charred trees share one instanced draw.
 *
 * Per vertex:
 *  - `part` (0 trunk, 1 crown, 2 stub), `h` (local y), `rimK` (0 at the collar → 1 at the rim),
 *    `id` (whorl / clump index, for gaps and flutter phase) → `aPart` vec4
 *  - `anchor` (xyz): the point a crown piece collapses toward (its whorl/clump base) or a stub
 *    grows from (its attachment on the trunk) → `aAnchor` vec3
 */
export const SPECIES = ['pine', 'fir', 'aspen'] as const;
export type Species = (typeof SPECIES)[number];
export type Lod = 0 | 1 | 2;

/** Triangle budgets per species [LOD0, LOD1, LOD2] (design spec §B.1). */
export const TRI_BUDGET: Record<Species, readonly [number, number, number]> = {
  pine: [620, 220, 60],
  fir: [620, 220, 60],
  // M4.5 W3: ico(1) leaf lobes (80 tris each) at LOD0.
  aspen: [820, 220, 60],
};

/** Trunk diameter as a fraction of tree height (sim trunkW ≈ 0.22 + 0.025·H → ≈ 0.047 at 10 m). */
export const TRUNK_W = 0.05;
/** Crown band (id = floor(y·7)) that "gap" pines (1 in 3) hide, so sky shows through (§B.2). */
export const GAP_WHORL = 4;

export interface TreeGeometryData {
  position: Float32Array;
  normal: Float32Array;
  part: Float32Array;
  anchor: Float32Array;
  triangles: number;
}

type V3 = readonly [number, number, number];
interface VAttr {
  part: number;
  rimK: number;
  id: number;
  anchor: V3;
}

class Builder {
  private readonly pos: number[] = [];
  private readonly nrm: number[] = [];
  private readonly prt: number[] = [];
  private readonly anc: number[] = [];

  /** One triangle; winding is flipped so its normal points along `out`. */
  /** Smooth per-vertex normals for crown (part 1) triangles (volume shading); null = face normal. */
  vn: ((p: V3) => V3) | null = null;

  tri(a: V3, b: V3, c: V3, aa: VAttr, ab: VAttr, ac: VAttr, out: V3): void {
    const ux = b[0] - a[0];
    const uy = b[1] - a[1];
    const uz = b[2] - a[2];
    const vx = c[0] - a[0];
    const vy = c[1] - a[1];
    const vz = c[2] - a[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len;
    ny /= len;
    nz /= len;
    let p: [V3, VAttr][] = [
      [a, aa],
      [b, ab],
      [c, ac],
    ];
    if (nx * out[0] + ny * out[1] + nz * out[2] < 0) {
      p = [
        [a, aa],
        [c, ac],
        [b, ab],
      ];
      nx = -nx;
      ny = -ny;
      nz = -nz;
    }
    for (const [v, at] of p) {
      this.pos.push(v[0], v[1], v[2]);
      if (this.vn && at.part === 1) {
        const n = this.vn(v);
        this.nrm.push(n[0], n[1], n[2]);
      } else this.nrm.push(nx, ny, nz);
      this.prt.push(at.part, v[1], at.rimK, at.id);
      this.anc.push(at.anchor[0], at.anchor[1], at.anchor[2]);
    }
  }

  quad(a: V3, b: V3, c: V3, d: V3, at: VAttr, bt: VAttr, ct: VAttr, dt: VAttr, out: V3): void {
    this.tri(a, b, c, at, bt, ct, out);
    this.tri(a, c, d, at, ct, dt, out);
  }

  build(): TreeGeometryData {
    return {
      position: new Float32Array(this.pos),
      normal: new Float32Array(this.nrm),
      part: new Float32Array(this.prt),
      anchor: new Float32Array(this.anc),
      triangles: this.pos.length / 9,
    };
  }
}

type Rng = (k: number) => number;

function ring(n: number, r: number, y: number, yaw: number, jr: (i: number) => number = () => 1, jy: (i: number) => number = () => 0, cx = 0, cz = 0): V3[] {
  const out: V3[] = [];
  for (let i = 0; i < n; i++) {
    const a = yaw + (i / n) * Math.PI * 2;
    const rr = r * jr(i);
    out.push([cx + Math.cos(a) * rr, y + jy(i), cz + Math.sin(a) * rr]);
  }
  return out;
}

const at = (part: number, rimK: number, id: number, anchor: V3): VAttr => ({ part, rimK, id, anchor });

/** Open tube along a polyline of (point, radius) with `sides` facets. */
function tube(b: Builder, pts: readonly { p: V3; r: number }[], sides: number, part: number, anchorOf: (k: number) => V3, id = 0): void {
  const rings: V3[][] = [];
  for (let k = 0; k < pts.length; k++) {
    const cur = pts[k];
    if (!cur) continue;
    const prev = pts[Math.max(0, k - 1)] ?? cur;
    const next = pts[Math.min(pts.length - 1, k + 1)] ?? cur;
    // Frame perpendicular to the local axis.
    let ax = next.p[0] - prev.p[0];
    let ay = next.p[1] - prev.p[1];
    let az = next.p[2] - prev.p[2];
    const al = Math.hypot(ax, ay, az) || 1;
    ax /= al;
    ay /= al;
    az /= al;
    // u = normalize(axis × ref), v = axis × u
    const rx = Math.abs(ay) < 0.9 ? 0 : 1;
    const ry = Math.abs(ay) < 0.9 ? 1 : 0;
    let ux = ay * 0 - az * ry;
    let uy = az * rx - ax * 0;
    let uz = ax * ry - ay * rx;
    const ul = Math.hypot(ux, uy, uz) || 1;
    ux /= ul;
    uy /= ul;
    uz /= ul;
    const vx = ay * uz - az * uy;
    const vy = az * ux - ax * uz;
    const vz = ax * uy - ay * ux;
    const rg: V3[] = [];
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2;
      const c = Math.cos(a) * cur.r;
      const s = Math.sin(a) * cur.r;
      rg.push([cur.p[0] + ux * c + vx * s, cur.p[1] + uy * c + vy * s, cur.p[2] + uz * c + vz * s]);
    }
    rings.push(rg);
  }
  for (let k = 0; k + 1 < rings.length; k++) {
    const r0 = rings[k];
    const r1 = rings[k + 1];
    const c0 = pts[k];
    const c1 = pts[k + 1];
    if (!r0 || !r1 || !c0 || !c1) continue;
    const mid: V3 = [(c0.p[0] + c1.p[0]) / 2, (c0.p[1] + c1.p[1]) / 2, (c0.p[2] + c1.p[2]) / 2];
    const a0 = at(part, 0, id, anchorOf(k));
    const a1 = at(part, 0, id, anchorOf(k + 1));
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      const p00 = r0[i] as V3;
      const p01 = r0[j] as V3;
      const p11 = r1[j] as V3;
      const p10 = r1[i] as V3;
      const out: V3 = [(p00[0] + p11[0]) / 2 - mid[0], (p00[1] + p11[1]) / 2 - mid[1], (p00[2] + p11[2]) / 2 - mid[2]];
      b.quad(p00, p01, p11, p10, a0, a0, a1, a1, out);
    }
  }
}

/** Closed cone (base ring + apex), `capped` adds the base fan. */
function cone(b: Builder, base: V3[], apex: V3, centre: V3, a: VAttr, rim: VAttr, capped: boolean): void {
  const n = base.length;
  for (let i = 0; i < n; i++) {
    const p = base[i] as V3;
    const q = base[(i + 1) % n] as V3;
    const out: V3 = [(p[0] + q[0]) / 2 - centre[0], 0.3, (p[2] + q[2]) / 2 - centre[2]];
    b.tri(p, q, apex, rim, rim, a, out);
    if (capped) b.tri(p, q, centre, rim, rim, a, [0, -1, 0]);
  }
}

/** Icosahedron (detail 0, 20 tris) or octahedron (8 tris), scaled and jittered. */
function blob(b: Builder, c: V3, r: number, sy: number, rng: Rng, seed: number, id: number, ico: boolean, anchor: V3): void {
  const t = (1 + Math.sqrt(5)) / 2;
  const V: V3[] = ico
    ? [
        [-1, t, 0],
        [1, t, 0],
        [-1, -t, 0],
        [1, -t, 0],
        [0, -1, t],
        [0, 1, t],
        [0, -1, -t],
        [0, 1, -t],
        [t, 0, -1],
        [t, 0, 1],
        [-t, 0, -1],
        [-t, 0, 1],
      ]
    : [
        [1, 0, 0],
        [-1, 0, 0],
        [0, 1, 0],
        [0, -1, 0],
        [0, 0, 1],
        [0, 0, -1],
      ];
  const F: readonly (readonly [number, number, number])[] = ico
    ? [
        [0, 11, 5],
        [0, 5, 1],
        [0, 1, 7],
        [0, 7, 10],
        [0, 10, 11],
        [1, 5, 9],
        [5, 11, 4],
        [11, 10, 2],
        [10, 7, 6],
        [7, 1, 8],
        [3, 9, 4],
        [3, 4, 2],
        [3, 2, 6],
        [3, 6, 8],
        [3, 8, 9],
        [4, 9, 5],
        [2, 4, 11],
        [6, 2, 10],
        [8, 6, 7],
        [9, 8, 1],
      ]
    : [
        [0, 2, 4],
        [4, 2, 1],
        [1, 2, 5],
        [5, 2, 0],
        [0, 4, 3],
        [4, 1, 3],
        [1, 5, 3],
        [5, 0, 3],
      ];
  const P = V.map((v, i): V3 => {
    const l = Math.hypot(v[0], v[1], v[2]);
    const j = 1 + (rng(seed * 31 + i) - 0.5) * 0.36;
    return [c[0] + (v[0] / l) * r * j, c[1] + (v[1] / l) * r * sy * j, c[2] + (v[2] / l) * r * j];
  });
  for (const f of F) {
    const pa = P[f[0]] as V3;
    const pb = P[f[1]] as V3;
    const pc = P[f[2]] as V3;
    const rk = (p: V3): number => Math.min(1, 0.4 + 0.6 * Math.max(0, (p[1] - c[1]) / (r * sy) + 0.5));
    const out: V3 = [(pa[0] + pb[0] + pc[0]) / 3 - c[0], (pa[1] + pb[1] + pc[1]) / 3 - c[1], (pa[2] + pb[2] + pc[2]) / 3 - c[2]];
    b.tri(pa, pb, pc, at(1, rk(pa), id, anchor), at(1, rk(pb), id, anchor), at(1, rk(pc), id, anchor), out);
  }
}

/** A small branch stub from `p` (on the trunk) outward along yaw `a`, angled `down` rad below horizontal. */
function stub(b: Builder, p: V3, a: number, len: number, down: number, r: number, sides: number): void {
  const d: V3 = [Math.cos(a) * Math.cos(down), -Math.sin(down), Math.sin(a) * Math.cos(down)];
  const e: V3 = [p[0] + d[0] * len, p[1] + d[1] * len, p[2] + d[2] * len];
  tube(
    b,
    [
      { p, r },
      { p: e, r: r * 0.45 },
    ],
    sides,
    2,
    () => p,
  );
}

/** Trunk polyline from y0 to y1 with `seg` segments; `xOff(h)` bends it (aspen S-curve). */
function trunk(b: Builder, sides: number, seg: number, y1: number, r0: number, r1: number, flare: number, xOff: (h: number) => number = () => 0): void {
  const pts: { p: V3; r: number }[] = [];
  for (let k = 0; k <= seg; k++) {
    const h = (k / seg) * y1;
    const r = r0 + (r1 - r0) * (k / seg);
    pts.push({ p: [xOff(h), h, 0], r: k === 0 ? r * flare : r });
  }
  tube(b, pts, sides, 0, (k) => [0, ((pts[k]?.p[1] ?? 0) as number), 0]);
}

/** Crown form: `spire` (tall slender spruce, sparser see-through top, ref #2) or `skirt` (broad dense fir skirt, ref #1). */
interface SpruceForm {
  /** Max crown radius (unit height) and the height of the widest point. */
  rMax: number;
  yWide: number;
  /** Lowest whorl (the bare trunk base below it stays visible) and the leader start. */
  y0: number;
  yLeader: number;
  /** Taper exponent above the widest point (< 1 = convex, fuller top). */
  taper: number;
  /** Whorls at LOD0 / LOD1 and the spacing bias (> 1 = whorls closer together near the top). */
  w0: number;
  w1: number;
  bias: number;
  /** Branch-tip droop (fraction of length) at the bottom / top. */
  droopLo: number;
  droopHi: number;
  /** Trunk top: always inside the crown (never a bare pole above it). */
  trunkTop: number;
  stubs: readonly number[];
}

const SPIRE: SpruceForm = { rMax: 0.115, yWide: 0.2, y0: 0.09, yLeader: 0.9, taper: 0.9, w0: 12, w1: 7, bias: 0.85, droopLo: 0.55, droopHi: 0.2, trunkTop: 0.82, stubs: [0.4, 0.55, 0.7] };
const SKIRT: SpruceForm = { rMax: 0.145, yWide: 0.16, y0: 0.06, yLeader: 0.9, taper: 0.85, w0: 12, w1: 7, bias: 0.9, droopLo: 0.7, droopHi: 0.25, trunkTop: 0.8, stubs: [0.3, 0.48, 0.66] };

export function spruceR(f: SpruceForm, y: number): number {
  if (y <= f.yWide) return f.rMax * (0.78 + 0.22 * (y / f.yWide));
  const t = (y - f.yWide) / (1 - f.yWide);
  return f.rMax * Math.max(0.06, Math.pow(Math.max(0, 1 - t), f.taper));
}

/**
 * Spruce/fir crown (owner references #1/#2 and the "weird tree" report): irregular whorls of 4–6
 * drooping branch MASSES around the trunk. Each branch is a small closed lobe (lit upper surface
 * with two ragged tips, darker belly) so the crown has depth from any angle; a dark inner core cone
 * hides the trunk and gives interior darkness; the crown runs from the lowest whorl to a thin green
 * leader at the very top, so the trunk never protrudes. ~8% missing branches, one-sided lean,
 * droop ∝ d^1.6, and normals bent outward from the axis (volume shading, not facets).
 */
function spruce(b: Builder, lod: Lod, rng: Rng, f: SpruceForm): void {
  const tw = TRUNK_W;
  if (lod === 2) {
    trunk(b, 3, 1, 0.35, tw / 2, tw / 4, 1);
    // Three serrated, drooping-rim cones (silhouette only).
    const ys = [f.y0 + 0.02, 0.38, 0.62];
    ys.forEach((y0, k) => {
      const y1 = k === 2 ? 1 : (ys[k + 1] ?? 1) + 0.18;
      const r = spruceR(f, y0 + 0.02) * 1.05;
      const base = ring(6, r, y0, k * 0.7, (i) => (i % 2 ? 0.72 : 1.05), (i) => (i % 2 ? 0.02 : -0.025));
      cone(b, base, [0, y1, 0], [0, y0 + 0.03, 0], at(1, 0.6, k * 2, [0, y0, 0]), at(1, 1, k * 2, [0, y0, 0]), true);
    });
    return;
  }
  const lod0 = lod === 0;
  trunk(b, lod0 ? 6 : 3, lod0 ? 3 : 1, f.trunkTop, tw / 2, tw / 6, lod0 ? 1.35 : 1.2);
  // Dark inner core: interior darkness, hides the trunk between branch masses.
  const coreAt = at(1, 0, 3, [0, 0.5, 0]);
  cone(b, ring(lod0 ? 6 : 4, spruceR(f, f.y0 + 0.08) * 0.42, f.y0 + 0.06, 0.4), [0, f.yLeader + 0.02, 0], [0, f.y0 + 0.06, 0], coreAt, coreAt, false);
  // M3.7 B: the mid LOD gets more, broken whorls (per-branch height jitter, looser angles, more
  // gaps, varied lengths) so mid-distance spruces stop reading as stacked tiers.
  const W = lod0 ? f.w0 : f.w1 + 2;
  const wGap = (f.yLeader - 0.04 - f.y0) / Math.max(1, W - 1);
  const lean = rng(5) * Math.PI * 2;
  let yaw0 = rng(6) * Math.PI * 2;
  for (let w = 0; w < W; w++) {
    // Irregular whorl spacing (bias < 1 packs whorls toward the top, where branches are short).
    const u = Math.min(1, (w + 0.35 * (rng(900 + w) - 0.5)) / (W - 0.6));
    const y = f.y0 + (f.yLeader - 0.04 - f.y0) * Math.pow(Math.max(0, u), f.bias);
    const t = (y - f.y0) / (f.yLeader - f.y0);
    const m = t > 0.8 ? 3 : lod0 ? 4 + Math.floor(rng(950 + w) * 2.99) : 3 + Math.floor(rng(950 + w) * 1.99);
    yaw0 += 0.9 + rng(960 + w) * 1.2;
    const R = spruceR(f, y);
    const id = Math.min(6, Math.floor(y * 7));
    for (let k = 0; k < m; k++) {
      if (w > 0 && rng(1000 + w * 10 + k) < (lod0 ? 0.08 : 0.16)) continue;
      const a = yaw0 + (k / m) * Math.PI * 2 + (rng(1200 + w * 10 + k) - 0.5) * (lod0 ? 0.7 : 1.3);
      const side = 1 + 0.18 * Math.cos(a - lean);
      const len = Math.max(0.03, R * (lod0 ? 0.85 + 0.35 * rng(1300 + w * 10 + k) : 0.7 + 0.6 * rng(1300 + w * 10 + k)) * side);
      const droop = (f.droopLo + (f.droopHi - f.droopLo) * t) * (0.75 + 0.5 * rng(1400 + w * 10 + k));
      const yk = lod0 || w === 0 ? y : Math.min(f.yLeader - 0.05, y + (rng(1450 + w * 10 + k) - 0.5) * 0.7 * wGap);
      lobe(b, rng, yk, a, len, droop, id, lod0, tw, 1500 + w * 10 + k);
    }
  }
  // Thin green leader to the very top (above the trunk top).
  const lt = at(1, 1, 6, [0, f.yLeader, 0]);
  cone(b, ring(lod0 ? 4 : 3, 0.014, f.yLeader - 0.04, 0), [0, 1, 0], [0, f.yLeader - 0.04, 0], lt, at(1, 0.7, 6, [0, f.yLeader, 0]), false);
  // Charred stubs, angled 20° down.
  const levels = lod0 ? f.stubs : f.stubs.slice(0, 2);
  levels.forEach((h, k) => {
    const rk = spruceR(f, h);
    const a = rng(800 + k) * Math.PI * 2;
    for (const s2 of [0, Math.PI]) stub(b, [0, h, 0], a + s2, 0.6 * rk, (20 * Math.PI) / 180, tw * 0.2, 3);
  });
}

/** One drooping branch mass: lit upper surface with two ragged tips over a darker belly (6 tris; 4 at LOD1). */
function lobe(b: Builder, rng: Rng, y: number, a: number, len: number, droop: number, id: number, lod0: boolean, tw: number, sd: number): void {
  const ca = Math.cos(a);
  const sa = Math.sin(a);
  const root: V3 = [ca * tw * 0.3, y + len * 0.1, sa * tw * 0.3];
  const along = (d: number, lat: number, dy: number): V3 => {
    const sag = -droop * len * Math.pow(d, 1.6);
    return [root[0] + ca * len * d - sa * lat, Math.max(0.004, root[1] + sag + dy), root[2] + sa * len * d + ca * lat];
  };
  const w = len * (0.5 + 0.2 * rng(sd));
  const anchor: V3 = [0, y, 0];
  const rA = at(1, 1, id, anchor);
  const mA = at(1, 0.55, id, anchor);
  const cA = at(1, 0.05, id, anchor);
  const bA = at(1, 0.25, id, anchor);
  const up: V3 = [ca, 0.8, sa];
  const dn: V3 = [ca, -0.6, sa];
  const s1 = along(0.5, w, 0.12 * w);
  const s2 = along(0.5, -w, 0.12 * w);
  const belly = along(0.45, 0, -0.45 * w);
  if (lod0) {
    const t1 = along(1, w * 0.3, 0);
    const t2 = along(0.8 + 0.15 * rng(sd + 7), -w * 0.45, -0.05 * w);
    b.tri(root, s1, t1, cA, mA, rA, up);
    b.tri(root, t1, t2, cA, rA, rA, up);
    b.tri(root, t2, s2, cA, rA, mA, up);
    b.tri(s1, belly, t1, mA, bA, rA, dn);
    b.tri(t1, belly, t2, rA, bA, rA, dn);
    b.tri(t2, belly, s2, rA, bA, mA, dn);
  } else {
    const t1 = along(1, 0, 0);
    b.tri(root, s1, t1, cA, mA, rA, up);
    b.tri(root, t1, s2, cA, rA, mA, up);
    b.tri(s1, belly, t1, mA, bA, rA, dn);
    b.tri(t1, belly, s2, rA, bA, mA, dn);
  }
}

/** Crown normals bent outward from the trunk axis (+ up): volume shading instead of facets. */
const crownNormal =
  (cy: number, up: number) =>
  (p: V3): V3 => {
    const dx = p[0];
    const dz = p[2];
    const dy = (p[1] - cy) * 0.6 + up;
    const l = Math.hypot(dx, dy, dz) || 1;
    return [dx / l, dy / l, dz / l];
  };

function pine(b: Builder, lod: Lod, rng: Rng): void {
  b.vn = lod < 2 ? crownNormal(0.35, 0.04) : null;
  spruce(b, lod, rng, SPIRE);
  b.vn = null;
}

function fir(b: Builder, lod: Lod, rng: Rng): void {
  b.vn = lod < 2 ? crownNormal(0.3, 0.04) : null;
  spruce(b, lod, rng, SKIRT);
  b.vn = null;
}

/**
 * M4.5 W3 aspen: a white trunk forking into 4–6 thin branch cylinders (part 0, so they stay as the
 * burnt skeleton), carrying lobed leaf masses: per crown 5–8 jittered ico(1) lobes (±25% size), each
 * a soft volume with normals bent out from the crown centre. Two lobes are "survivors" (id ≥
 * ASPEN_SURVIVOR): on collapse they shrivel to small charred clumps instead of vanishing (§W3).
 */
function aspen(b: Builder, lod: Lod, rng: Rng): void {
  const tw = TRUNK_W * 0.8;
  const bend = (h: number): number => 0.015 * Math.sin(Math.PI * h * 1.5);
  if (lod === 2) {
    trunk(b, 3, 1, 0.7, tw / 2, tw / 4, 1);
    const cs: V3[] = [
      [0, 0.74, 0],
      [0.09, 0.66, 0.02],
      [-0.08, 0.68, -0.03],
      [0.02, 0.86, 0],
    ];
    cs.forEach((c, k) => blob(b, c, 0.11, 0.8, rng, 900 + k, k === 1 ? ASPEN_SURVIVOR : k, false, [c[0], c[1] - 0.08, c[2]]));
    return;
  }
  const lod0 = lod === 0;
  trunk(b, lod0 ? 6 : 4, lod0 ? 4 : 2, 0.8, tw / 2, tw / 4.5, 1.15, bend);
  // Forks: [height, yaw, length, up-angle°]. The two thin top twigs complete the 6-branch skeleton.
  const forks: [number, number, number, number][] = lod0
    ? [
        [0.48, 0.3, 0.2, 40],
        [0.55, 0.3 + Math.PI * 0.95, 0.19, 44],
        [0.63, 1.9, 0.16, 36],
        [0.7, 4.4, 0.14, 34],
        [0.76, 2.9, 0.1, 22],
        [0.78, 5.6, 0.09, 26],
      ]
    : [
        [0.52, 0.3, 0.2, 42],
        [0.62, 0.3 + Math.PI, 0.18, 40],
        [0.72, 1.9, 0.13, 32],
      ];
  const C: V3 = [0, 0.74, 0];
  const tips: V3[] = [];
  forks.forEach(([h, a, L, upDeg], fi) => {
    const up = ((upDeg + 8 * rng(60 + fi)) * Math.PI) / 180;
    const p: V3 = [bend(h), h, 0];
    const d: V3 = [Math.cos(a) * Math.sin(up), Math.cos(up), Math.sin(a) * Math.sin(up)];
    // A slight upward curl: two segments, the outer one steeper.
    const m: V3 = [p[0] + d[0] * L * 0.55, p[1] + d[1] * L * 0.55, p[2] + d[2] * L * 0.55];
    const e: V3 = [m[0] + d[0] * L * 0.4, m[1] + d[1] * L * 0.45 + 0.02, m[2] + d[2] * L * 0.4];
    const r0 = tw * (fi < 4 ? 0.3 : 0.18);
    tube(
      b,
      [
        { p, r: r0 },
        { p: m, r: r0 * 0.6 },
        { p: e, r: r0 * 0.3 },
      ],
      lod0 ? 4 : 3,
      0,
      () => p,
    );
    tips.push(e);
  });
  // Leaf lobes: one at each main fork tip, fillers between, a crown-top lobe on the leader.
  const lobes: { c: V3; r: number }[] = [];
  const main = lod0 ? 4 : 3;
  for (let i = 0; i < main; i++) {
    const t = tips[i] as V3;
    lobes.push({ c: [t[0] * 0.92, t[1] + 0.025, t[2] * 0.92], r: 0.085 });
  }
  if (lod0) {
    const t4 = tips[4] as V3;
    const t5 = tips[5] as V3;
    lobes.push({ c: [(t4[0] + (tips[0] as V3)[0]) * 0.45, 0.72, (t4[2] + (tips[0] as V3)[2]) * 0.45], r: 0.075 });
    lobes.push({ c: [t5[0] * 0.8, t5[1] + 0.02, t5[2] * 0.8], r: 0.07 });
    lobes.push({ c: [((tips[1] as V3)[0] + (tips[3] as V3)[0]) * 0.4, 0.66, ((tips[1] as V3)[2] + (tips[3] as V3)[2]) * 0.4], r: 0.07 });
  }
  lobes.push({ c: [bend(0.85) * 0.5, 0.86, 0], r: lod0 ? 0.075 : 0.085 });
  lobes.forEach((l, k) => {
    const r = l.r * (0.75 + 0.5 * rng(130 + k));
    // Two survivors (the first and the top lobe) shrivel into charred clumps when the crown collapses.
    const id = k === 0 || k === lobes.length - 1 ? ASPEN_SURVIVOR + k : k % 7;
    aspenClump(b, rng, l.c, C, r, k, lod0, id);
  });
  // Charred twig stubs (shown only when burnt).
  if (lod0) for (let j = 0; j < 3; j++) stub(b, [bend(0.6 + 0.08 * j), 0.6 + 0.08 * j, 0], rng(70 + j) * Math.PI * 2, 0.08, -0.5, tw * 0.12, 3);
}

/** Crown-piece ids at or above this are aspen "survivor" clumps (they shrivel rather than vanish on collapse). */
export const ASPEN_SURVIVOR = 10;

/** Unit ico(1) sphere (80 triangles) as vertex triples, built once. */
let ICO1: V3[][] | null = null;
function ico1(): V3[][] {
  if (ICO1) return ICO1;
  const t = (1 + Math.sqrt(5)) / 2;
  const V: V3[] = [
    [-1, t, 0],
    [1, t, 0],
    [-1, -t, 0],
    [1, -t, 0],
    [0, -1, t],
    [0, 1, t],
    [0, -1, -t],
    [0, 1, -t],
    [t, 0, -1],
    [t, 0, 1],
    [-t, 0, -1],
    [-t, 0, 1],
  ];
  const F = [
    [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
    [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1],
  ] as const;
  const nrm = (v: V3): V3 => {
    const l = Math.hypot(v[0], v[1], v[2]) || 1;
    return [v[0] / l, v[1] / l, v[2] / l];
  };
  const mid = (a: V3, c: V3): V3 => nrm([(a[0] + c[0]) / 2, (a[1] + c[1]) / 2, (a[2] + c[2]) / 2]);
  const out: V3[][] = [];
  for (const f of F) {
    const a = nrm(V[f[0]] as V3);
    const bb = nrm(V[f[1]] as V3);
    const c = nrm(V[f[2]] as V3);
    const ab = mid(a, bb);
    const bc = mid(bb, c);
    const ca = mid(c, a);
    out.push([a, ab, ca], [ab, bb, bc], [ca, bc, c], [ab, bc, ca]);
  }
  ICO1 = out;
  return out;
}

/** One leaf lobe: ico(1) at LOD0 (80 tris, smooth jitter so it reads as a soft leaf mass), ico(0) at LOD1. */
function aspenClump(b: Builder, rng: Rng, c: V3, C: V3, r: number, k: number, lod0: boolean, id: number): void {
  b.vn = (p: V3): V3 => {
    const x = (p[0] - c[0]) * 0.7 + (p[0] - C[0]) * 0.6;
    const y = (p[1] - c[1]) * 0.7 + (p[1] - C[1]) * 0.6 + 0.04;
    const z = (p[2] - c[2]) * 0.7 + (p[2] - C[2]) * 0.6;
    const l = Math.hypot(x, y, z) || 1;
    return [x / l, y / l, z / l];
  };
  const cy = Math.max(0.5 + r, c[1]);
  const anchor: V3 = [c[0], cy - r * 0.6, c[2]];
  if (!lod0) {
    blob(b, [c[0], cy, c[2]], r, 0.82, rng, 140 + k, id, true, anchor);
    b.vn = null;
    return;
  }
  // Low-frequency lumpiness, deterministic per direction, so neighbouring triangles share a jittered vertex.
  const sy = 0.8;
  const j = (v: V3): number => 1 + 0.22 * Math.sin(v[0] * 3.1 + k * 1.7) * Math.cos(v[2] * 2.7 - k) + 0.12 * Math.sin(v[1] * 4.3 + k * 2.3);
  const P = (v: V3): V3 => {
    const s = r * j(v);
    // Flatter, slightly heavier underside (leaf masses sag).
    const yy = v[1] < 0 ? v[1] * 0.75 : v[1];
    return [c[0] + v[0] * s, cy + yy * s * sy, c[2] + v[2] * s];
  };
  const rk = (p: V3): number => Math.min(1, 0.3 + 0.7 * Math.max(0, (p[1] - cy) / (r * sy) + 0.45));
  for (const f of ico1()) {
    const pa = P(f[0] as V3);
    const pb = P(f[1] as V3);
    const pc = P(f[2] as V3);
    const out: V3 = [(pa[0] + pb[0] + pc[0]) / 3 - c[0], (pa[1] + pb[1] + pc[1]) / 3 - cy, (pa[2] + pb[2] + pc[2]) / 3 - c[2]];
    b.tri(pa, pb, pc, at(1, rk(pa), id, anchor), at(1, rk(pb), id, anchor), at(1, rk(pc), id, anchor), out);
  }
  b.vn = null;
  void rng;
}

const CACHE = new Map<string, TreeGeometryData>();

/** Build (or reuse) the unit-height geometry data for a species at a LOD. Deterministic. */
export function buildTree(species: Species, lod: Lod): TreeGeometryData {
  const key = `${species}-${lod}`;
  const hit = CACHE.get(key);
  if (hit) return hit;
  const seed = species === 'pine' ? 11 : species === 'fir' ? 23 : 37;
  const rng: Rng = (k) => h01(seed, k);
  const b = new Builder();
  if (species === 'pine') pine(b, lod, rng);
  else if (species === 'fir') fir(b, lod, rng);
  else aspen(b, lod, rng);
  const d = b.build();
  CACHE.set(key, d);
  return d;
}

/** Per-tree hash `j(id, k)` (§B.1): species, value jitter, sway phase, gap. Render-only. */
export function treeHash(id: number, k: number): number {
  return h01(id * 31 + k, 4099);
}

/** Species for a tree from its id and its row's [pine, fir, aspen] shares. */
export function pickSpecies(id: number, shares: readonly [number, number, number] | readonly number[]): Species {
  const j = treeHash(id, 0);
  const p = shares[0] ?? 1;
  const f = shares[1] ?? 0;
  if (j < p) return 'pine';
  if (j < p + f) return 'fir';
  return (shares[2] ?? 0) > 0 ? 'aspen' : 'fir';
}
