import { BufferAttribute, BufferGeometry, Color, IcosahedronGeometry } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GROUND_ART } from '../../../config/look/ground';
import { h01 } from '../frame';

// ── M4.5 W6 grass and understorey geometry (builder only; the Understorey view instances it) ──
/** Per-channel base/tip ratio (linear), so the vertex colour × the per-tuft tip colour gives the base colour. */
function grassBaseRatio(): Color {
  const b = new Color(GROUND_ART.GRASS.base);
  const t = new Color(GROUND_ART.GRASS.tip);
  return new Color(b.r / t.r, b.g / t.g, b.b / t.b);
}

/** One tuft: `GROUND_ART.GRASS.blades[1]` tapered, outward-leaning blades (2 tris each), 0.15–0.45 m, base at y 0. */
export function buildTuftGeometry(): BufferGeometry {
  const n = GROUND_ART.GRASS.blades[1];
  const [h0, h1] = GROUND_ART.GRASS.h;
  const pos = new Float32Array(n * 6 * 3);
  const col = new Float32Array(n * 6 * 3);
  const base = grassBaseRatio();
  let k = 0;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + h01(i, 41) * 0.9;
    const rr = 0.03 + 0.07 * h01(i, 42);
    const bx = Math.cos(a) * rr;
    const bz = Math.sin(a) * rr;
    const h = h0 + (h1 - h0) * h01(i, 43);
    const lean = 0.25 + 0.5 * h01(i, 44);
    const tx = bx + Math.cos(a) * h * lean;
    const tz = bz + Math.sin(a) * h * lean;
    const w = 0.022 + 0.012 * h01(i, 45);
    // Blade faces across its lean direction.
    const px = -Math.sin(a) * w;
    const pz = Math.cos(a) * w;
    const tw = 0.12;
    const quad = [
      [bx - px, 0, bz - pz, 0],
      [bx + px, 0, bz + pz, 0],
      [tx + px * tw, h, tz + pz * tw, 1],
      [bx - px, 0, bz - pz, 0],
      [tx + px * tw, h, tz + pz * tw, 1],
      [tx - px * tw, h, tz - pz * tw, 1],
    ] as const;
    for (const [x, y, z, top] of quad) {
      pos[k * 3] = x;
      pos[k * 3 + 1] = y;
      pos[k * 3 + 2] = z;
      col[k * 3] = top ? 1 : base.r;
      col[k * 3 + 1] = top ? 1 : base.g;
      col[k * 3 + 2] = top ? 1 : base.b;
      k++;
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setAttribute('color', new BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

/** A shrub: 4 jittered ico(1) leaf-mass lobes with per-face value jitter and under-crown darkening. */
export function buildShrubGeometry(): BufferGeometry {
  const lobes: BufferGeometry[] = [];
  const L = [
    [0, 0.55, 0, 0.62],
    [0.45, 0.42, 0.15, 0.45],
    [-0.42, 0.4, -0.1, 0.48],
    [0.05, 0.85, -0.05, 0.42],
  ] as const;
  for (let i = 0; i < L.length; i++) {
    const [x, y, z, r] = L[i] ?? L[0];
    const lg = new IcosahedronGeometry(r, 1).toNonIndexed();
    const p = lg.getAttribute('position');
    for (let v = 0; v < p.count; v++) {
      const j = 0.86 + 0.28 * h01(Math.round(p.getX(v) * 997) * 13 + Math.round(p.getZ(v) * 991), Math.round(p.getY(v) * 983) + i * 7);
      p.setXYZ(v, p.getX(v) * j + x, p.getY(v) * j + y, p.getZ(v) * j + z);
    }
    lobes.push(lg);
  }
  const g = mergeGeometries(lobes) ?? new IcosahedronGeometry(1, 1);
  for (const l of lobes) l.dispose();
  g.scale(1, 0.75, 0.8);
  const p = g.getAttribute('position');
  const col = new Float32Array(p.count * 3);
  for (let v = 0; v < p.count; v += 3) {
    const cy = (p.getY(v) + p.getY(v + 1) + p.getY(v + 2)) / 3;
    const k = (0.82 + 0.3 * h01(v, 77)) * (0.6 + 0.4 * Math.min(1, Math.max(0, cy / 0.6)));
    for (let q = 0; q < 3; q++) col.fill(k, (v + q) * 3, (v + q) * 3 + 3);
  }
  g.setAttribute('color', new BufferAttribute(col, 3));
  return g;
}
