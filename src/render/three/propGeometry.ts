import { BufferAttribute, type BufferGeometry, Color, CylinderGeometry, IcosahedronGeometry, Vector3 } from 'three';
import { GROUND_ART } from '../../config/look/ground';
import { h01 } from './frame';
import { KIND_ATTR, PROP_BOULDER, PROP_BOULDER_B, PROP_BOULDER_C, PROP_LOG, PROP_STUMP } from './propKinds';

/** §C.7 prop builder: the boulder (three variants), log and stump pieces the props view packs into one mesh. */
const P = GROUND_ART.PROPS;

/** Per-vertex colour for one prop shape (calm palette; the instance colour carries the fire mood). */
function colorize(g: BufferGeometry, kind: number): BufferGeometry {
  const ng = g.index ? g.toNonIndexed() : g;
  if (ng !== g) g.dispose();
  const pos = ng.getAttribute('position');
  const n = pos.count;
  const col = new Float32Array(n * 3);
  const kinds = new Float32Array(n).fill(kind);
  const c = new Color();
  const tmp = new Color();
  const e1 = new Vector3();
  const e2 = new Vector3();
  const a = new Vector3();
  const nrm = new Vector3();
  let y0 = Infinity;
  let y1 = -Infinity;
  for (let i = 0; i < n; i++) {
    y0 = Math.min(y0, pos.getY(i));
    y1 = Math.max(y1, pos.getY(i));
  }
  const rock = kind === PROP_BOULDER || kind === PROP_BOULDER_B || kind === PROP_BOULDER_C;
  for (let i = 0; i < n; i += 3) {
    let cy = 0;
    let cx = 0;
    let cz = 0;
    for (let k = 0; k < 3; k++) {
      cx += pos.getX(i + k) / 3;
      cy += pos.getY(i + k) / 3;
      cz += pos.getZ(i + k) / 3;
    }
    a.fromBufferAttribute(pos, i);
    e1.fromBufferAttribute(pos, i + 1).sub(a);
    e2.fromBufferAttribute(pos, i + 2).sub(a);
    nrm.crossVectors(e1, e2).normalize();
    const u = (cy - y0) / Math.max(1e-6, y1 - y0);
    const fv = 0.9 + 0.2 * h01(i, kind * 13 + 5);
    for (let k = 0; k < 3; k++) {
      const vy = pos.getY(i + k);
      const vu = (vy - y0) / Math.max(1e-6, y1 - y0);
      if (rock) {
        // W7: lichen-grey sides, light weathered tops, moss on up-facing faces, AO toward the sunk base.
        c.setHex(P.colors.side).lerp(tmp.setHex(P.colors.base), Math.max(0, 0.4 - u) / 0.4);
        if (nrm.y > 0.5) c.lerp(tmp.setHex(P.colors.top), Math.min(1, (nrm.y - 0.5) * 2.5));
        if (nrm.y > 0.6 && h01(Math.round(cx * 97) + kind * 7, Math.round(cz * 89)) > 0.35) c.lerp(tmp.setHex(P.colors.moss), 0.45 + 0.3 * (nrm.y - 0.6));
        c.multiplyScalar(0.62 + 0.38 * Math.min(1, vu / 0.35));
      } else if (kind === PROP_LOG) {
        // Geometry is along x: |x| ≈ 0.5 caps show growth rings (light heartwood → bark rim), underside in AO.
        const r = Math.hypot(pos.getY(i + k), pos.getZ(i + k));
        if (Math.abs(cx) > 0.42 && Math.abs(nrm.x) > 0.6) c.setHex(P.colors.ring).lerp(tmp.setHex(P.colors.bark), Math.min(1, r * r * 1.1));
        else c.setHex(P.colors.bark).lerp(tmp.setHex(P.colors.moss), nrm.y > 0.55 ? 0.4 : 0);
        c.multiplyScalar(0.7 + 0.3 * Math.min(1, (vy + 1) / 1.2));
      } else {
        const r = Math.hypot(pos.getX(i + k), pos.getZ(i + k));
        if (nrm.y > 0.7) c.setHex(P.colors.stumpTop).lerp(tmp.setHex(P.colors.bark), Math.min(1, r * r * 1.2));
        else c.setHex(P.colors.bark);
        c.multiplyScalar(0.62 + 0.38 * Math.min(1, vu / 0.4));
      }
      col[(i + k) * 3] = c.r * fv;
      col[(i + k) * 3 + 1] = c.g * fv;
      col[(i + k) * 3 + 2] = c.b * fv;
    }
  }
  ng.setAttribute('color', new BufferAttribute(col, 3));
  ng.setAttribute(KIND_ATTR, new BufferAttribute(kinds, 1));
  ng.deleteAttribute('uv');
  return ng;
}

/** A unit boulder (diameter ≈ 1, flat base at y 0): ico(1) with low-frequency lumps and a cut base. */
function boulderShape(seed: number, squash: number): BufferGeometry {
  const b = new IcosahedronGeometry(0.5, 1);
  const bp = b.getAttribute('position');
  for (let i = 0; i < bp.count; i++) {
    // Jitter keyed on the vertex position, so shared corners stay welded.
    const x = bp.getX(i);
    const y = bp.getY(i);
    const z = bp.getZ(i);
    const lump = 0.85 + 0.2 * Math.sin(x * 5.1 + seed) * Math.cos(z * 4.3 - seed * 0.7);
    const k = lump * (0.9 + 0.18 * h01(Math.round(x * 1000) * 7 + Math.round(z * 1000) + seed * 31, Math.round(y * 1000) + 3));
    // Flattened base, faceted top.
    bp.setXYZ(i, x * k, Math.max(-0.12, y * k) * squash + 0.12 * squash, z * k * (0.85 + 0.1 * seed));
  }
  const ymax = 0.62 * squash;
  b.scale(1, 0.6 / ymax, 1);
  return b;
}

/** The log: length 1 along x, radius 1, a broken jagged end on +x (W7). */
function logShape(): BufferGeometry {
  const log = new CylinderGeometry(1, 1, 1, 8, 2);
  log.rotateZ(Math.PI / 2);
  const lp = log.getAttribute('position');
  for (let i = 0; i < lp.count; i++) {
    if (lp.getX(i) > 0.49) lp.setX(i, 0.5 + 0.12 * h01(Math.round(lp.getY(i) * 100) + 7, Math.round(lp.getZ(i) * 100) + 11));
  }
  return log;
}

/** The stump: height 1, radius 1, flat base at y 0. */
function stumpShape(): BufferGeometry {
  const st = new CylinderGeometry(0.82, 1, 1, 8, 1);
  st.translate(0, 0.5, 0);
  return st;
}

const SHAPES: Readonly<Record<number, () => BufferGeometry>> = {
  [PROP_BOULDER]: () => boulderShape(1, 1),
  [PROP_LOG]: logShape,
  [PROP_STUMP]: stumpShape,
  [PROP_BOULDER_B]: () => boulderShape(2.3, 0.8),
  [PROP_BOULDER_C]: () => boulderShape(4.1, 1.15),
};

/** One prop kind's piece (non-indexed, `color` and `aKind` per vertex); the props view packs the pieces in kind order. */
export function propPiece(kind: number): BufferGeometry {
  const shape = SHAPES[kind];
  if (!shape) throw new Error(`props: no shape for kind ${kind}`);
  return colorize(shape(), kind);
}
