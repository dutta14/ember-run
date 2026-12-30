import { BufferAttribute, Color, type BufferGeometry } from 'three';
import { ROCK_OUTCROP_3D } from '../../../config/look/three/refuges';
import { smoothstep } from '../colorMath';
import { inside, TAG_FRINGE, TAG_INSIDE, TAG_ROCK, vnoise3, type Out, type Solid } from './rockBoulder';

/**
 * The rock refuge's vertex paint (M9.98 decision 67): every colour is a smooth function of the vertex's position and
 * smooth normal, never chosen per triangle. Grey granite with low-frequency value variation, moss (pile) or turf (knoll)
 * only on upward faces through a soft band and patchy noise, and baked occlusion: the ground contact, other pieces
 * near the surface, undersides, the knoll's turf overhang and the mouth. `aEm` carries the self-light and, in `w`,
 * the moss / turf mask the rock material mottles.
 */

export interface Palette {
  side: Color;
  shoulder: Color;
  top: Color;
  foot: Color;
  soil: Color;
  moss: Color;
  crack: Color;
  mouth: Color;
  grass: Color;
  grassDry: Color;
}

export interface ShadeCtx {
  pal: Palette;
  /** The pieces' solids, and per vertex the solid it belongs to (−1: none), so a piece never occludes itself. */
  solids: readonly Solid[];
  piece: readonly number[];
  footAt: (x: number) => number;
  /** The knoll's turf height at (x, z), or −Infinity where there is none. */
  turfAt: (x: number, z: number) => number;
  /** The mouth, as an ellipsoid the darkening falls off around. */
  mouth: { x: number; y: number; z: number; rx: number; ry: number; rz: number };
  salt: number;
}

const c = new Color();
const k = new Color();

/** Paints `o`'s vertices into `g` (which already has its smooth normals) as `color` and `aEm`. */
export function shade(o: Out, g: BufferGeometry, x: ShadeCtx): void {
  const O = ROCK_OUTCROP_3D;
  const n = g.getAttribute('normal');
  const count = o.pos.length / 3;
  const col = new Float32Array(count * 3);
  const em = new Float32Array(count * 4);
  const { pal, salt } = x;
  for (let i = 0; i < count; i++) {
    const px = o.pos[i * 3] ?? 0;
    const py = o.pos[i * 3 + 1] ?? 0;
    const pz = o.pos[i * 3 + 2] ?? 0;
    const nx = n.getX(i);
    const ny = n.getY(i);
    const nz = n.getZ(i);
    const tag = o.tag[i] ?? TAG_ROCK;
    if (tag === TAG_INSIDE) {
      c.copy(pal.foot).lerp(pal.mouth, smoothstep(-0.3, O.MOUTH_DARK_AT, O.FACE_Z - pz));
      col.set([c.r, c.g, c.b], i * 3);
      continue;
    }
    const foot = x.footAt(px);
    const v = vnoise3(px * O.VALUE_FREQ, py * O.VALUE_FREQ, pz * O.VALUE_FREQ, salt);
    const v2 = vnoise3(px * O.VALUE_FREQ * 2.7, py * O.VALUE_FREQ * 2.7, pz * O.VALUE_FREQ * 2.7, salt + 3);
    let mask: number;
    let glow: number;
    if (tag === TAG_ROCK) {
      c.copy(pal.side)
        .lerp(pal.shoulder, v)
        .lerp(pal.top, O.TOP_LIFT + (0.85 - O.TOP_LIFT) * smoothstep(-0.3, 0.9, ny))
        .multiplyScalar((o.tone[i] ?? 1) * (0.92 + 0.16 * v2));
      const patch = smoothstep(0.38, 0.62, vnoise3(px * O.MOSS_FREQ, py * O.MOSS_FREQ, pz * O.MOSS_FREQ, salt + 1));
      mask = smoothstep(O.MOSS_NY0, O.MOSS_NY1, ny) * patch;
      k.copy(pal.moss).lerp(pal.grass, 0.35 * v);
      c.lerp(k, 0.85 * mask);
      glow = O.GLOW_SIDE + (O.GLOW_TOP - O.GLOW_SIDE) * smoothstep(0, 0.8, ny);
    } else {
      const t = vnoise3(px * O.TURF_FREQ, py * O.TURF_FREQ, pz * O.TURF_FREQ, salt + 2);
      const t2 = vnoise3(px * O.TURF_FREQ * 0.6, py * O.TURF_FREQ * 0.6, pz * O.TURF_FREQ * 0.6, salt + 4);
      // Large patches: dry grass, darker mossy hollows, never per triangle.
      c.copy(pal.grass)
        .lerp(pal.grassDry, 0.7 * smoothstep(0.55, 0.85, t))
        .lerp(pal.moss, 0.5 * smoothstep(0.5, 0.8, t2))
        .multiplyScalar(0.84 + 0.2 * v2);
      c.lerp(pal.soil, 0.55 * smoothstep(0.55, 0.15, ny));
      if (tag === TAG_FRINGE) c.lerp(pal.soil, 0.6 * smoothstep(0.3, -0.6, ny));
      mask = 1;
      glow = O.GLOW_SIDE;
    }

    // Baked occlusion.
    const ground = smoothstep(-0.1, O.AO_GROUND, py - foot);
    let ao = 0.5 + 0.5 * ground;
    let occ = 0;
    const self = x.piece[i] ?? -1;
    for (let j = 0; j < x.solids.length; j++) {
      if (j === self) continue;
      const s = x.solids[j];
      if (!s) continue;
      occ +=
        1.4 * inside(s, px + nx * O.AO_NEAR, py + ny * O.AO_NEAR, pz + nz * O.AO_NEAR) +
        0.8 * inside(s, px + nx * O.AO_FAR, py + ny * O.AO_FAR, pz + nz * O.AO_FAR);
    }
    if (tag === TAG_ROCK && x.turfAt(px + nx * O.AO_NEAR, pz + nz * O.AO_NEAR) > py + ny * O.AO_NEAR) occ += 0.35;
    ao *= 1 - Math.min(0.7, occ);
    if (ny < 0) ao *= 1 - 0.35 * smoothstep(0, -0.8, ny);
    const m = x.mouth;
    const dm = Math.hypot((px - m.x) / m.rx, (py - m.y) / m.ry, (pz - m.z) / m.rz);
    ao *= 0.45 + 0.55 * smoothstep(0.5, 1.3, dm);
    ao = Math.max(O.AO_MIN, ao);
    c.multiplyScalar(ao).lerp(pal.crack, 0.3 * (1 - ao));
    c.lerp(pal.foot, 0.4 * (1 - ground));
    if (py - foot < 0.4) glow = O.GLOW_BASE;
    col.set([c.r, c.g, c.b], i * 3);
    em.set([c.r * glow, c.g * glow, c.b * glow, mask], i * 4);
  }
  g.setAttribute('color', new BufferAttribute(col, 3));
  g.setAttribute('aEm', new BufferAttribute(em, 4));
}
