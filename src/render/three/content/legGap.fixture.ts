import { Triangle, Vector3, type BufferAttribute, type InterleavedBufferAttribute, type Object3D, type SkinnedMesh } from 'three';
import { ConvexHull } from 'three/examples/jsm/math/ConvexHull.js';

/**
 * M9.985 QA (criterion 14): the leg–body gap of one posed quadruped copy, for tests. The body piece is every vertex
 * weighted mostly to `body` or `hind` (the torso's front and rear and the haunches); its convex hull is the body's
 * outer surface. The top of each upper-leg piece is its vertices in the top 15 % of its bind height. The gap is the
 * furthest any of those top vertices lies outside the hull (0 inside), in world units.
 */
export const UPPER_LEGS = ['fore_upper_r', 'fore_upper_l', 'hind_upper_r', 'hind_upper_l'] as const;
const BODY = new Set(['body', 'hind']);

type Attr = BufferAttribute | InterleavedBufferAttribute;

interface Pieces {
  readonly mesh: SkinnedMesh;
  readonly body: readonly number[];
  readonly tops: ReadonlyMap<string, readonly number[]>;
}

const cache = new WeakMap<object, Pieces>();

function dominant(si: Attr, sw: Attr, v: number): number {
  let best = 0;
  for (let k = 1; k < 4; k++) if (sw.getComponent(v, k) > sw.getComponent(v, best)) best = k;
  return si.getComponent(v, best);
}

function pieces(root: Object3D): Pieces {
  const mesh = root.getObjectsByProperty('isSkinnedMesh', true)[0] as SkinnedMesh | undefined;
  if (!mesh) throw new Error('legGap: no skinned mesh');
  const hit = cache.get(mesh.geometry);
  if (hit && hit.mesh === mesh) return hit;
  const g = mesh.geometry;
  const si = g.getAttribute('skinIndex');
  const sw = g.getAttribute('skinWeight');
  const pos = g.getAttribute('position');
  const names = mesh.skeleton.bones.map((b) => b.name);
  const bone: string[] = [];
  for (let v = 0; v < pos.count; v++) bone.push(names[dominant(si, sw, v)] ?? '');
  const body = bone.flatMap((b, v) => (BODY.has(b) ? [v] : []));
  const tops = new Map<string, number[]>();
  for (const leg of UPPER_LEGS) {
    const vs = bone.flatMap((b, v) => (b === leg ? [v] : []));
    if (!vs.length) throw new Error(`legGap: no vertex on ${leg}`);
    const ys = vs.map((v) => pos.getY(v));
    const lo = Math.min(...ys);
    const hi = Math.max(...ys);
    tops.set(
      leg,
      vs.filter((v) => pos.getY(v) >= hi - 0.15 * (hi - lo)),
    );
  }
  const out = { mesh, body, tops };
  cache.set(g, out);
  return out;
}

/** Distance (≥ 0) from `p` to the convex hull when outside it, 0 inside. */
function outside(hull: ConvexHull, p: Vector3): number {
  let inside = true;
  for (const f of hull.faces) if (f.normal.dot(p) - f.constant > 1e-9) inside = false;
  if (inside) return 0;
  let best = Infinity;
  const t = new Triangle();
  const q = new Vector3();
  for (const f of hull.faces) {
    const a = f.edge.head().point;
    let e = f.edge.next;
    while (e.next !== f.edge) {
      t.set(a, e.head().point, e.next.head().point);
      best = Math.min(best, t.closestPointToPoint(p, q).distanceTo(p));
      e = e.next;
    }
  }
  return best;
}

/** Each upper leg's gap (world units) for the copy under `root`, posed and with its world matrices up to date. */
export function legGaps(root: Object3D): Map<string, number> {
  const { mesh, body, tops } = pieces(root);
  const at = (i: number): Vector3 => mesh.getVertexPosition(i, new Vector3()).applyMatrix4(mesh.matrixWorld);
  const hull = new ConvexHull().setFromPoints(body.map(at));
  const out = new Map<string, number>();
  for (const [leg, vs] of tops) {
    let w = 0;
    for (const i of vs) w = Math.max(w, outside(hull, at(i)));
    out.set(leg, w);
  }
  return out;
}

/** The worst of `legGaps`. */
export const legGap = (root: Object3D): number => Math.max(...legGaps(root).values());
