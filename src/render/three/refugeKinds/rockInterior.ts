import { type BufferGeometry, DoubleSide, type Intersection, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { ROCK_KIT_3D, ROCK_OUTCROP_3D, ROCK_SHELTER_3D } from '../../../config/look/three/refuges';
import type { VeilRing } from './rockDressing';
import type { KitPlacement, V3 } from './rockKit';

/**
 * The core's crack as authored (M9.982 WP-3, decision 37): measured once per loaded core in its own frame, so the
 * dressing fits the drawn interior and not M9.98's procedural opening. At each depth in from the sockets: the floor,
 * the roof over the sockets' midpoint, and the walls either side at `INTERIOR_N` + 1 heights between them.
 */
export interface KitInterior {
  /** Depths in from the socket line (the part's own frame, metres). */
  d: number[];
  floor: number[];
  roof: number[];
  /**
   * The veil's edge at the `INTERIOR_N` + 1 heights between floor and roof (`wallY`), per depth: `VEIL_INTO` into the
   * walls where the rock hides it from the camera, on the wall where it doesn't.
   */
  l: number[][];
  r: number[][];
  /** The veil's top over `mid`: `VEIL_INTO` into the roof where hidden, on it where not. */
  cap: number[];
  /** The sockets' midpoint, where the roof is measured. */
  mid: number;
}

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
/** The `j`th wall height between `floor` and `roof`: in the middle of `INTERIOR_N` + 1 bands, never at either. */
const wallY = (floor: number, roof: number, j: number): number => lerp(floor, roof, (j + 0.5) / (ROCK_KIT_3D.INTERIOR_N + 1));

const o = new Vector3();
const dir = new Vector3();
const hits: Intersection[] = [];

/** The ray's hits from `o` along `dir`, nearest first, each with its face's normal along the ray. */
function cast(rc: Raycaster, mesh: Mesh): { t: number; along: number }[] {
  rc.set(o, dir);
  hits.length = 0;
  mesh.raycast(rc, hits);
  return hits.map((h) => ({ t: h.distance, along: h.face ? h.face.normal.dot(dir) : 0 })).sort((a, b) => a.t - b.t);
}

/** `g`'s crack behind its sockets, from where it has a roof to its back wall; undefined if it has none (a block). */
export function measureInterior(g: BufferGeometry, sockets: { l: V3; r: V3 }): KitInterior | undefined {
  const K = ROCK_KIT_3D;
  // The camera's rise per metre in the core's own frame, at the flattest and steepest stretch the assembler allows.
  const rise = ROCK_SHELTER_3D.VIEW_RISE;
  const sightRises = [(rise * K.ASPECT_MIN) / K.ASPECT_MAX, rise, (rise * K.ASPECT_MAX) / K.ASPECT_MIN];
  const mesh = new Mesh(g, new MeshBasicMaterial({ side: DoubleSide }));
  const rc = new Raycaster();
  const mid = (sockets.l[0] + sockets.r[0]) / 2;
  const y0 = sockets.l[1];
  const z0 = sockets.l[2];
  g.computeBoundingBox();
  const box = g.boundingBox;
  if (!box) return undefined;
  const out: KitInterior = { d: [], floor: [], roof: [], l: [], r: [], cap: [], mid };
  const wide = (sockets.r[0] - sockets.l[0]) / 2 + K.INTERIOR_WIDE;
  // Up from under the part: the floor is the last face we leave rock through at or under the crack's highest step,
  // the roof the first face above it, met from either side (the knoll's turf is a sheet over gaps in its frame).
  const spans: { d: number; floor: number; roof: number }[] = [];
  for (let d = 0; d <= K.INTERIOR_MAX; d += K.INTERIOR_STEP) {
    o.set(mid, box.min.y - 1, z0 - d);
    dir.set(0, 1, 0);
    let floor = y0;
    let roof = Infinity;
    for (const h of cast(rc, mesh)) {
      const y = o.y + h.t;
      if (h.along > 0 && y <= y0 + ROCK_OUTCROP_3D.LEDGE_C_Y + K.INTERIOR_MIN) floor = Math.max(floor, y);
      else if (y > floor) {
        roof = y;
        break;
      }
    }
    spans.push({ d, floor, roof });
  }
  // Where the crack is open to the sky at its mouth (a notch), its lip's walls are measured up to the first roof.
  const firstRoof = spans.find((s) => Number.isFinite(s.roof))?.roof ?? Infinity;
  // The walls already passed, nearest the face first: a veil wider than one the camera looks in past shows on the face.
  const lips: { d: number; floor: number; roof: number; l: number[]; r: number[] }[] = [];
  // The walls at depth `d` between `floor` and `top`, and the first height where one of them isn't there (out over a
  // lower shoulder, or the mouth flaring into the face); N + 1 where both stand all the way up.
  const walls = (d: number, floor: number, top: number): { l: number[]; r: number[]; gone: number } => {
    const l: number[] = [];
    const r: number[] = [];
    let gone = K.INTERIOR_N + 1;
    for (let j = 0; j <= K.INTERIOR_N; j++) {
      const y = wallY(floor, top, j);
      o.set(mid, y, z0 - d);
      for (const side of [-1, 1] as const) {
        dir.set(side, 0, 0);
        const first = cast(rc, mesh)[0];
        // Met from inside: closed at the midpoint (a stone on the floor). Past `wide`: held there, and gone.
        const t = !first ? Infinity : first.along < 0 ? first.t : 0;
        if (t > wide) gone = Math.min(gone, j);
        let x = mid + side * Math.min(t, wide);
        // Seen past a nearer lip on the camera's rising sight line: no wider than that lip there.
        for (const lip of lips) {
          const at = y + (d - lip.d) * ROCK_SHELTER_3D.VIEW_RISE;
          const k = ((at - lip.floor) / (lip.roof - lip.floor)) * (K.INTERIOR_N + 1) - 0.5;
          if (k < 0 || k > K.INTERIOR_N) continue;
          const w = side < 0 ? lip.l : lip.r;
          const k0 = Math.floor(k);
          const lipX = lerp(w[k0] ?? x, w[Math.min(k0 + 1, K.INTERIOR_N)] ?? x, k - k0);
          x = mid + side * Math.min(side * (x - mid), side * (lipX - mid));
        }
        (side < 0 ? l : r).push(x);
      }
    }
    return { l, r, gone };
  };
  for (const { d, floor, roof } of spans) {
    let top = Number.isFinite(roof) ? roof : firstRoof;
    if (!Number.isFinite(top)) continue;
    let w = walls(d, floor, top);
    // Where a wall gives out under the roof, the veil stops below it, or it would hang in the air over the shoulder.
    for (let pass = 0; pass < K.INTERIOR_N && w.gone > 0 && w.gone <= K.INTERIOR_N; pass++) {
      top = wallY(floor, top, w.gone - 1);
      w = walls(d, floor, top);
    }
    const { l, r } = w;
    lips.push({ d, floor, roof: top, l, r });
    // A stone in the crack narrows one height: each wall keeps the wider of its neighbours (the veil runs into rock).
    const widen = (w: number[], side: -1 | 1): number[] =>
      w.map((x, j) => side * Math.max(side * x, side * (w[j - 1] ?? x), side * (w[j + 1] ?? x)));
    const closed = top - floor < K.INTERIOR_MIN || (r[0] ?? mid) - (l[0] ?? mid) < K.INTERIOR_MIN;
    const open = !Number.isFinite(roof) || w.gone === 0;
    if (open || closed) {
      if (out.d.length) break;
      continue;
    }
    // Into the rock only where the rock hides it: past a bevelled lip the camera would see the veil over the face.
    const z = z0 - d;
    // Hidden here and half a step shallower (so the veils between two measured depths stay hidden too), along the
    // camera's sight line however the assembler stretches the core (its y and z scales apart by the aspect limits).
    const hidden = (x: number, y: number): boolean =>
      [z, z + K.INTERIOR_STEP / 2].every((zz) =>
        sightRises.every((up) => {
          o.set(x, y, zz);
          dir.set(0, up, 1).normalize();
          // Not the ray's own start on a surface.
          return cast(rc, mesh).some((h) => h.t > 1e-3);
        }),
      );
    const into = (w: number[], side: -1 | 1): number[] =>
      widen(w, side).map((x, j) => {
        const y = wallY(floor, top, j);
        const deep = x + side * K.VEIL_INTO;
        return hidden(deep, y) ? deep : (w[j] ?? x);
      });
    out.d.push(d);
    out.floor.push(floor);
    out.roof.push(top);
    out.l.push(into(l, -1));
    out.r.push(into(r, 1));
    out.cap.push(hidden(mid, top + K.VEIL_INTO) ? top + K.VEIL_INTO : top);
  }
  (mesh.material as MeshBasicMaterial).dispose();
  return out.d.length ? out : undefined;
}

/** The world depth behind `FACE_Z` where the crack's first measured depth lies, for the core placed by `at`. */
export function crackStart(inner: KitInterior, at: KitPlacement, sockZ: number): number {
  return ROCK_OUTCROP_3D.FACE_Z - ((at.matrix[14] ?? 0) + at.sz * (sockZ - (inner.d[0] ?? 0)));
}

/**
 * The veil at world depth `depth` behind `FACE_Z` inside the core placed by `at` (sockets at `sockZ` in its frame), the
 * outline reaching `VEIL_INTO` into the walls, under the floor and into the roof; null past the crack's back wall.
 */
export function interiorVeil(inner: KitInterior, at: KitPlacement, sockZ: number, depth: number): VeilRing | null {
  const K = ROCK_KIT_3D;
  const O = ROCK_OUTCROP_3D;
  const z = O.FACE_Z - depth;
  const n = inner.d.length;
  const first = inner.d[0] ?? 0;
  const last = inner.d[n - 1] ?? 0;
  const raw = sockZ - (z - (at.matrix[14] ?? 0)) / at.sz;
  // `crackStart`'s depth comes back a rounding error short of the first.
  if (raw < first - 1e-6 || raw > last) return null;
  const dl = Math.max(raw, first);
  let i = 0;
  while (i < n - 2 && (inner.d[i + 1] ?? 0) < dl) i++;
  const i1 = Math.min(i + 1, n - 1);
  const span = (inner.d[i1] ?? 0) - (inner.d[i] ?? 0);
  const t = span > 0 ? (dl - (inner.d[i] ?? 0)) / span : 0;
  const pick = (a: number[], b: number[], k: number): number => lerp(a[k] ?? 0, b[k] ?? 0, t);
  const ty = at.matrix[13] ?? 0;
  const tx = at.matrix[12] ?? 0;
  const wx = (x: number): number => tx + at.sx * x;
  const wy = (y: number): number => ty + at.sy * y;
  const floor = wy(lerp(inner.floor[i] ?? 0, inner.floor[i1] ?? 0, t));
  const roof = wy(lerp(inner.roof[i] ?? 0, inner.roof[i1] ?? 0, t));
  const L = inner.l[i] ?? [];
  const R = inner.r[i] ?? [];
  const L1 = inner.l[i1] ?? L;
  const R1 = inner.r[i1] ?? R;
  const ring: [number, number][] = [];
  const cap = wy(lerp(inner.cap[i] ?? 0, inner.cap[i1] ?? 0, t));
  ring.push([wx(pick(L, L1, 0)), floor - O.RING_DROP]);
  for (let j = 0; j <= K.INTERIOR_N; j++) ring.push([wx(pick(L, L1, j)), wallY(floor, roof, j)]);
  ring.push([wx(inner.mid), cap]);
  for (let j = K.INTERIOR_N; j >= 0; j--) ring.push([wx(pick(R, R1, j)), wallY(floor, roof, j)]);
  ring.push([wx(pick(R, R1, 0)), floor - O.RING_DROP]);
  return { z, cx: (wx(pick(L, L1, 0)) + wx(pick(R, R1, 0))) / 2, cy: lerp(floor, roof, K.VEIL_CY), ring };
}
