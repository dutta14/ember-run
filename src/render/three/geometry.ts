import { BufferAttribute, BufferGeometry } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Merge and dispose the parts. All parts must share the same attribute set. */
export function mergeOwned(parts: BufferGeometry[]): BufferGeometry {
  const ni = parts.map((p) => (p.index ? p.toNonIndexed() : p));
  for (const p of parts) if (p.index) p.dispose();
  for (const p of ni) p.deleteAttribute('uv');
  const m = mergeGeometries(ni);
  for (const p of ni) p.dispose();
  if (!m) throw new Error('mergeGeometries failed');
  return m;
}

/**
 * Inverted-hull outlines extrude along `outlineNormal`: the normal averaged over every vertex sharing a
 * position, so flat-shaded parts (boxes, cones, cylinder caps) push out as one closed shell instead of
 * splitting into torn, gapped facets at hard edges (M3.6 owner bug).
 */
export function withOutlineNormals(g: BufferGeometry): BufferGeometry {
  const pos = g.getAttribute('position');
  const nor = g.getAttribute('normal');
  const key = (i: number): string => `${Math.round(pos.getX(i) * 1e4)},${Math.round(pos.getY(i) * 1e4)},${Math.round(pos.getZ(i) * 1e4)}`;
  const sum = new Map<string, [number, number, number]>();
  const seen = new Set<string>();
  for (let i = 0; i < pos.count; i++) {
    const k = key(i);
    // Each distinct face direction counts once, however many triangles of that face meet here.
    const nk = `${k}|${Math.round(nor.getX(i) * 1e3)},${Math.round(nor.getY(i) * 1e3)},${Math.round(nor.getZ(i) * 1e3)}`;
    if (seen.has(nk)) continue;
    seen.add(nk);
    const s = sum.get(k) ?? [0, 0, 0];
    s[0] += nor.getX(i);
    s[1] += nor.getY(i);
    s[2] += nor.getZ(i);
    sum.set(k, s);
  }
  const out = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const s = sum.get(key(i))!;
    let x = s[0], y = s[1], z = s[2];
    // Opposing faces cancel (a thin double-sided sliver): keep the face's own normal.
    if (Math.hypot(x, y, z) < 1e-4) {
      x = nor.getX(i);
      y = nor.getY(i);
      z = nor.getZ(i);
    }
    const len = Math.hypot(x, y, z) || 1;
    out[i * 3] = x / len;
    out[i * 3 + 1] = y / len;
    out[i * 3 + 2] = z / len;
  }
  g.setAttribute('outlineNormal', new BufferAttribute(out, 3));
  return g;
}
