import { BoxGeometry, BufferAttribute, BufferGeometry, ConeGeometry, CylinderGeometry } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Paint a flat vertex colour (linear rgb) onto a non-indexed geometry. */
export function paint(g: BufferGeometry, r: number, gr: number, b: number): BufferGeometry {
  const n = g.getAttribute('position').count;
  const c = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    c[i * 3] = r;
    c[i * 3 + 1] = gr;
    c[i * 3 + 2] = b;
  }
  g.setAttribute('color', new BufferAttribute(c, 3));
  return g;
}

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

/**
 * Unit-height low-poly pine crown (design spec §5): `tiers` 7-sided cones, each yawed
 * half a segment from the one below so the silhouette isn't a stack of identical cones.
 * Local y runs 0..1 (used by the bottom-up ignition wipe).
 */
export function pineCrown(tiers: number, colored = false): BufferGeometry {
  const parts: BufferGeometry[] = [];
  const step = 0.78 / (tiers + 0.6);
  for (let k = 0; k < tiers; k++) {
    const base = 0.22 + k * step;
    const h = Math.min(1 - base, 1.6 * step);
    const r = 0.2 * (1 - 0.22 * k);
    const c = new ConeGeometry(r, h, 7, 1, false);
    c.rotateY(((k * (Math.PI * 2)) / 7) * 0.5);
    c.translate(0, base + h / 2, 0);
    parts.push(colored ? paint(c.toNonIndexed(), 1, 1, 1) : c);
    if (colored) c.dispose();
  }
  return mergeOwned(parts);
}

/** Unit trunk: 5-sided, 0.62 tall, diameter ≈ 1 (scaled by the tree's trunk width). */
export function pineTrunk(): BufferGeometry {
  const t = new CylinderGeometry(0.38, 0.5, 0.62, 5, 1, true);
  t.translate(0, 0.31, 0);
  return mergeOwned([t]);
}

/** Whole backdrop pine with vertex colours (crown white × instance colour, trunk darker). */
export function backdropPine(): BufferGeometry {
  const crown = pineCrown(3, true);
  const t = new CylinderGeometry(0.02, 0.03, 0.3, 4, 1, true).toNonIndexed();
  t.translate(0, 0.15, 0);
  t.deleteAttribute('uv');
  paint(t, 0.45, 0.4, 0.38);
  const m = mergeGeometries([crown, t]);
  crown.dispose();
  t.dispose();
  if (!m) throw new Error('mergeGeometries failed');
  return m;
}

/** Charcoal skeleton of a burnt tree (unit height): narrowed trunk + three pairs of bare branches. */
export function skeleton(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  const trunk = new CylinderGeometry(0.012, 0.03, 0.92, 5, 1, true);
  trunk.translate(0, 0.46, 0);
  parts.push(trunk);
  const levels = [0.45, 0.62, 0.78];
  for (let i = 0; i < levels.length; i++) {
    const y = levels[i] ?? 0.5;
    const len = 0.18 * (1 - i * 0.15);
    for (const side of [-1, 1]) {
      const b = new BoxGeometry(len, 0.012, 0.012);
      b.translate(len / 2, 0, 0);
      b.rotateZ((35 * Math.PI) / 180);
      if (side < 0) b.rotateY(Math.PI);
      b.rotateY(i * 1.1);
      b.translate(0, y, 0);
      parts.push(b);
    }
  }
  return mergeOwned(parts);
}

