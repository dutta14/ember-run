/**
 * Tree-kit geometry builder (M4.95 split from `treeKit.ts`): non-indexed triangles with the per-vertex tree
 * attributes, plus the shared primitives (rings, tubes, cones, stubs, trunks) every species uses. Pure: no
 * three.js objects, so budgets and determinism stay unit-testable.
 *
 * Per vertex:
 *  - `part` (0 trunk, 1 crown, 2 stub), `h` (local y), `rimK` (0 at the collar → 1 at the rim),
 *    `id` (whorl / clump index, for gaps and flutter phase) → `aPart` vec4
 *  - `anchor` (xyz): the point a crown piece collapses toward (its whorl/clump base) or a stub
 *    grows from (its attachment on the trunk) → `aAnchor` vec3
 *  - `card` (u, v, kind, seed): card-local coordinates (v root 0 → tip 1), kind 0 solid / 1 needle spray /
 *    2 leaf cluster / 3 conifer crown tier, one seed per card → `aCard` vec4 (M4.95)
 */
export interface TreeGeometryData {
  position: Float32Array;
  normal: Float32Array;
  part: Float32Array;
  anchor: Float32Array;
  card: Float32Array;
  triangles: number;
}

export type V3 = readonly [number, number, number];
export type Rng = (k: number) => number;
export type Lod = 0 | 1 | 2;
/** Trunk diameter as a fraction of tree height (sim trunkW ≈ 0.22 + 0.025·H → ≈ 0.047 at 10 m). */
export const TRUNK_W = 0.05;
export interface VAttr {
  part: number;
  rimK: number;
  id: number;
  anchor: V3;
}
/** Card kinds written to `aCard.z`. */
export const CARD_SOLID = 0;
export const CARD_NEEDLE = 1;
export const CARD_LEAF = 2;
/** M4.95 art review 2: camera-facing conifer crown tier (position.x = signed lateral offset). */
export const CARD_CROWN = 3;
type C4 = readonly [number, number, number, number];
const SOLID: C4 = [0, 0, CARD_SOLID, 0];

export const at = (part: number, rimK: number, id: number, anchor: V3): VAttr => ({ part, rimK, id, anchor });

export const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norm = (a: V3): V3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
export const mix3 = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** Per-vertex card normal from the vertex position and the card's face normal (oriented along `out`). */
export type CardNormal = (p: V3, face: V3) => V3;

export class Builder {
  private readonly pos: number[] = [];
  private readonly nrm: number[] = [];
  private readonly prt: number[] = [];
  private readonly anc: number[] = [];
  private readonly crd: number[] = [];

  /** Smooth per-vertex normals for crown (part 1) triangles (volume shading); null = face normal. */
  vn: ((p: V3) => V3) | null = null;

  /**
   * One triangle; winding is flipped so its normal points along `out`. `cards` and `norms` (optional) are
   * per-vertex card coordinates and explicit normals; explicit normals win over `vn`.
   */
  tri(a: V3, b: V3, c: V3, aa: VAttr, ab: VAttr, ac: VAttr, out: V3, cards?: readonly [C4, C4, C4], norms?: readonly [V3, V3, V3]): void {
    const n = norm(cross(sub(b, a), sub(c, a)));
    const flip = dot(n, out) < 0;
    const f: V3 = flip ? [-n[0], -n[1], -n[2]] : n;
    this.vert(a, aa, f, norms?.[0], cards?.[0]);
    if (flip) {
      this.vert(c, ac, f, norms?.[2], cards?.[2]);
      this.vert(b, ab, f, norms?.[1], cards?.[1]);
    } else {
      this.vert(b, ab, f, norms?.[1], cards?.[1]);
      this.vert(c, ac, f, norms?.[2], cards?.[2]);
    }
  }

  private vert(v: V3, t: VAttr, f: V3, ex: V3 | undefined, cd: C4 = SOLID): void {
    const nn = ex ?? (this.vn && t.part === 1 ? this.vn(v) : f);
    this.pos.push(v[0], v[1], v[2]);
    this.nrm.push(nn[0], nn[1], nn[2]);
    this.prt.push(t.part, v[1], t.rimK, t.id);
    this.anc.push(t.anchor[0], t.anchor[1], t.anchor[2]);
    this.crd.push(cd[0], cd[1], cd[2], cd[3]);
  }

  quad(a: V3, b: V3, c: V3, d: V3, at: VAttr, bt: VAttr, ct: VAttr, dt: VAttr, out: V3, norms?: readonly [V3, V3, V3, V3]): void {
    this.tri(a, b, c, at, bt, ct, out, undefined, norms && [norms[0], norms[1], norms[2]]);
    this.tri(a, c, d, at, ct, dt, out, undefined, norms && [norms[0], norms[2], norms[3]]);
  }

  /**
   * One card quad (2 triangles). Corners in order (u0, v0), (u1, v0), (u1, v1), (u0, v1) with their `uv`;
   * `out` picks the front (top / outer) face; `cn` blends the per-vertex normal from the face normal.
   */
  card(p: readonly [V3, V3, V3, V3], ats: readonly [VAttr, VAttr, VAttr, VAttr], uv: readonly [readonly [number, number], readonly [number, number], readonly [number, number], readonly [number, number]], kind: number, seed: number, out: V3, cn: CardNormal | null): void {
    const [p0, p1, p2, p3] = p;
    let face = norm(cross(sub(p1, p0), sub(p3, p0)));
    if (dot(face, out) < 0) face = [-face[0], -face[1], -face[2]];
    const c = (i: 0 | 1 | 2 | 3): C4 => [uv[i][0], uv[i][1], kind, seed];
    const nn = (q: V3): V3 => (cn ? cn(q, face) : face);
    this.tri(p0, p1, p2, ats[0], ats[1], ats[2], face, [c(0), c(1), c(2)], [nn(p0), nn(p1), nn(p2)]);
    this.tri(p0, p2, p3, ats[0], ats[2], ats[3], face, [c(0), c(2), c(3)], [nn(p0), nn(p2), nn(p3)]);
  }

  build(): TreeGeometryData {
    return {
      position: new Float32Array(this.pos),
      normal: new Float32Array(this.nrm),
      part: new Float32Array(this.prt),
      anchor: new Float32Array(this.anc),
      card: new Float32Array(this.crd),
      triangles: this.pos.length / 9,
    };
  }
}

export function ring(n: number, r: number, y: number, yaw: number, jr: (i: number) => number = () => 1, jy: (i: number) => number = () => 0, cx = 0, cz = 0): V3[] {
  const out: V3[] = [];
  for (let i = 0; i < n; i++) {
    const a = yaw + (i / n) * Math.PI * 2;
    const rr = r * jr(i);
    out.push([cx + Math.cos(a) * rr, y + jy(i), cz + Math.sin(a) * rr]);
  }
  return out;
}

/** A tube control point: centre, radius and (optional) rimK, default 0. */
export interface TubePt {
  p: V3;
  r: number;
  k?: number;
}

/** Open tube along a polyline of (point, radius) with `sides` facets; `smooth` gives radial vertex normals. */
export function tube(b: Builder, pts: readonly TubePt[], sides: number, part: number, anchorOf: (k: number) => V3, id = 0, smooth = false): void {
  const rings: V3[][] = [];
  for (let k = 0; k < pts.length; k++) {
    const cur = pts[k];
    if (!cur) continue;
    const prev = pts[Math.max(0, k - 1)] ?? cur;
    const next = pts[Math.min(pts.length - 1, k + 1)] ?? cur;
    // Frame perpendicular to the local axis: u = normalize(axis × ref), v = axis × u.
    const ax = norm(sub(next.p, prev.p));
    const ref: V3 = Math.abs(ax[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    const u = norm(cross(ax, ref));
    const v = cross(ax, u);
    const rg: V3[] = [];
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2;
      const c = Math.cos(a) * cur.r;
      const s = Math.sin(a) * cur.r;
      rg.push([cur.p[0] + u[0] * c + v[0] * s, cur.p[1] + u[1] * c + v[1] * s, cur.p[2] + u[2] * c + v[2] * s]);
    }
    rings.push(rg);
  }
  for (let k = 0; k + 1 < rings.length; k++) {
    const r0 = rings[k];
    const r1 = rings[k + 1];
    const c0 = pts[k];
    const c1 = pts[k + 1];
    if (!r0 || !r1 || !c0 || !c1) continue;
    const mid = mix3(c0.p, c1.p, 0.5);
    const a0 = at(part, c0.k ?? 0, id, anchorOf(k));
    const a1 = at(part, c1.k ?? 0, id, anchorOf(k + 1));
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      const p00 = r0[i] as V3;
      const p01 = r0[j] as V3;
      const p11 = r1[j] as V3;
      const p10 = r1[i] as V3;
      const out = sub(mix3(p00, p11, 0.5), mid);
      const nr = smooth ? ([norm(sub(p00, c0.p)), norm(sub(p01, c0.p)), norm(sub(p11, c1.p)), norm(sub(p10, c1.p))] as const) : undefined;
      b.quad(p00, p01, p11, p10, a0, a0, a1, a1, out, nr);
    }
  }
}

/** Closed cone (base ring + apex), `capped` adds the base fan. */
export function cone(b: Builder, base: V3[], apex: V3, centre: V3, a: VAttr, rim: VAttr, capped: boolean): void {
  const n = base.length;
  for (let i = 0; i < n; i++) {
    const p = base[i] as V3;
    const q = base[(i + 1) % n] as V3;
    const out: V3 = [(p[0] + q[0]) / 2 - centre[0], 0.3, (p[2] + q[2]) / 2 - centre[2]];
    b.tri(p, q, apex, rim, rim, a, out);
    if (capped) b.tri(p, q, centre, rim, rim, a, [0, -1, 0]);
  }
}

/** A small branch stub from `p` (on the trunk) outward along yaw `a`, angled `down` rad below horizontal. */
export function stub(b: Builder, p: V3, a: number, len: number, down: number, r: number, sides: number): void {
  const d: V3 = [Math.cos(a) * Math.cos(down), -Math.sin(down), Math.sin(a) * Math.cos(down)];
  tube(
    b,
    [
      { p, r },
      { p: add(p, d, len), r: r * 0.45 },
    ],
    sides,
    2,
    () => p,
  );
}

/** Trunk polyline from y0 to y1 with `seg` segments; `xOff(h)` bends it (aspen S-curve). */
export function trunk(b: Builder, sides: number, seg: number, y1: number, r0: number, r1: number, flare: number, xOff: (h: number) => number = () => 0): void {
  const pts: TubePt[] = [];
  for (let k = 0; k <= seg; k++) {
    const h = (k / seg) * y1;
    const r = r0 + (r1 - r0) * (k / seg);
    pts.push({ p: [xOff(h), h, 0], r: k === 0 ? r * flare : r });
  }
  tube(b, pts, sides, 0, (k) => [0, pts[k]?.p[1] ?? 0, 0]);
}

/**
 * A card along a spine polyline (1 or 2 panels). `spine[i]` sits at card v `vs[i]`; the card's lateral axis is
 * `lat` made perpendicular to the spine and rolled `roll` rad about it (+ lifts the +lat edge). Width is
 * `w` (full). `floor` maps each corner's y (fox-band floor). Returns nothing; pushes 2 tris per panel.
 */
export function spineCard(b: Builder, spine: readonly V3[], vs: readonly number[], rimKs: readonly number[], lat: V3, roll: number, w: number, part: number, id: number, anchor: V3, kind: number, seed: number, out: V3, cn: CardNormal | null, floor: (y: number) => number = (y) => y): void {
  const edges: [V3, V3][] = [];
  for (let i = 0; i < spine.length; i++) {
    const p = spine[i] as V3;
    const prev = spine[Math.max(0, i - 1)] as V3;
    const next = spine[Math.min(spine.length - 1, i + 1)] as V3;
    const t = norm(sub(next, prev));
    const l0 = norm(sub(lat, [t[0] * dot(lat, t), t[1] * dot(lat, t), t[2] * dot(lat, t)]));
    // Rodrigues about t (l0 ⟂ t): l = l0 cos θ − (t × l0) sin θ, so +θ lifts the +lat edge.
    const tx = cross(t, l0);
    const c = Math.cos(roll);
    const s = Math.sin(roll);
    const l: V3 = [l0[0] * c - tx[0] * s, l0[1] * c - tx[1] * s, l0[2] * c - tx[2] * s];
    const lo = add(p, l, -w / 2);
    const hi = add(p, l, w / 2);
    edges.push([
      [lo[0], floor(lo[1]), lo[2]],
      [hi[0], floor(hi[1]), hi[2]],
    ]);
  }
  for (let i = 0; i + 1 < edges.length; i++) {
    const e0 = edges[i] as [V3, V3];
    const e1 = edges[i + 1] as [V3, V3];
    const v0 = vs[i] ?? 0;
    const v1 = vs[i + 1] ?? 1;
    const a0 = at(part, rimKs[i] ?? 0, id, anchor);
    const a1 = at(part, rimKs[i + 1] ?? 1, id, anchor);
    b.card(
      [e0[0], e0[1], e1[1], e1[0]],
      [a0, a0, a1, a1],
      [
        [0, v0],
        [1, v0],
        [1, v1],
        [0, v1],
      ],
      kind,
      seed,
      out,
      cn,
    );
  }
}
