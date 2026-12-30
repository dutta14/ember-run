import { BufferAttribute, BufferGeometry, Color } from 'three';
import { GROUND_ART } from '../../../config/look/ground';
import type { RefugeDefOf } from '../../../sim/terrain';

interface RockBoulder {
  readonly x0: number;
  readonly x1: number;
  readonly top: number;
  readonly foot: number;
}

/** Interim blocks over the span (WP-2); the WP-3 outcrop replaces them. */
function blocksOf(def: RefugeDefOf<'rock'>): RockBoulder[] {
  const top = def.waterY + def.mass.height;
  return [
    { x0: def.x0, x1: def.shelter.x0, top, foot: def.waterY },
    { x0: def.shelter.x1, x1: def.x1, top, foot: def.waterY },
  ];
}
import { h01 } from '../frame';
import { ROCK_FIT_3D, ROCK_OUTCROP_3D, ROCK_OUTCROP_COLORS_3D } from '../../../config/look/three/refuges';
import { liveColor } from '../liveColor';

/**
 * The rock clearing's outcrop (design-spec §4): one chunky low-poly granite block per sim boulder.
 * Each block's flat top IS the sim surface (`RockBoulder.top`), so the fox and the animals stand on
 * what is drawn. Facet jitter stays within ±0.05 m of it.
 */
export const C_TOP = liveColor(() => ROCK_OUTCROP_3D.C_TOP);
/** Weathered edge: a touch lighter and warmer than the top (catches the sky), never a pale stroke (audit W2). */
export const C_LIP = liveColor(() => ROCK_OUTCROP_3D.C_LIP);
export const C_SHOULDER = liveColor(() => ROCK_OUTCROP_3D.C_SHOULDER);
export const C_SIDE = liveColor(() => ROCK_OUTCROP_3D.C_SIDE);
export const C_FOOT = liveColor(() => ROCK_OUTCROP_3D.C_FOOT);
export const C_LICHEN = [liveColor(() => ROCK_OUTCROP_COLORS_3D.lichen.yellow), liveColor(() => ROCK_OUTCROP_COLORS_3D.lichen.ochre), liveColor(() => GROUND_ART.PROPS.colors.moss)] as const;
export const C_TUFT = [liveColor(() => ROCK_OUTCROP_COLORS_3D.tuft.olive), liveColor(() => ROCK_OUTCROP_COLORS_3D.tuft.straw)] as const;
/** Where the rock meets the ground: damp dark soil and a moss band (the skirt), and a crack colour for joints. */
export const C_SOIL = liveColor(() => ROCK_OUTCROP_3D.C_SOIL);
export const C_MOSS = liveColor(() => ROCK_OUTCROP_3D.C_MOSS);
export const C_CRACK = liveColor(() => ROCK_OUTCROP_3D.C_CRACK);

/** Ring segments around a block; the top has a centre fan, a mid ring and an outer ring. */
const SEG = 9;

interface Out {
  pos: number[];
  col: number[];
  em: number[];
}

function tri(o: Out, a: readonly number[], b: readonly number[], c: readonly number[], color: Color, glow: number): void {
  o.pos.push(...a, ...b, ...c);
  for (let i = 0; i < 3; i++) {
    o.col.push(color.r, color.g, color.b);
    o.em.push(color.r * glow, color.g * glow, color.b * glow, 0);
  }
}

const tmp = new Color();

interface BlockShape {
  readonly cx: number;
  readonly zc: number;
  readonly hx: number;
  readonly hz: number;
  readonly top: number;
  readonly foot: number;
  readonly salt: number;
}

function block(o: Out, { cx, zc, hx, hz, top, foot: footY, salt }: BlockShape): void {
  const a0 = h01(salt, 3) * 0.6;
  const ring = (r: number, y: (j: number) => number, outAt: number | ((j: number) => number)): number[][] => {
    const pts: number[][] = [];
    for (let j = 0; j < SEG; j++) {
      const a = a0 + (j / SEG) * Math.PI * 2;
      const k = r * (1 + (h01(salt + j, 11) - 0.5) * 0.12);
      // A squarish super-ellipse, so the flat top fills the span rather than tapering to a point.
      const cs = Math.cos(a);
      const sn = Math.sin(a);
      const sx = Math.sign(cs) * Math.abs(cs) ** 0.55;
      const sz = Math.sign(sn) * Math.abs(sn) ** 0.55;
      const out = typeof outAt === 'number' ? outAt : outAt(j);
      pts.push([cx + sx * hx * k * out, y(j), zc + sz * hz * k * (typeof outAt === 'number' ? 1 : out / r)]);
    }
    return pts;
  };
  const centre = [cx, top + 0.03, zc];
  const mid = ring(0.5, (j) => top + (h01(salt + j, 21) - 0.5) * 0.06, 1);
  const rim = ring(0.92, (j) => top + (h01(salt + j, 23) - 0.5) * 0.08, 1);
  const lip = ring(1.0, (j) => top - ROCK_OUTCROP_3D.LIP_DROP + (h01(salt + j, 25) - 0.5) * 0.06, 1.04);
  const sh = top - ROCK_OUTCROP_3D.LIP_DROP - (top - footY) * ROCK_OUTCROP_3D.SHOULDER_AT;
  const shoulder = ring(ROCK_OUTCROP_3D.SHOULDER_OUT, (j) => sh + (h01(salt + j, 27) - 0.5) * 0.12, ROCK_OUTCROP_3D.SHOULDER_OUT);
  // Irregular base: each point at its own height and spread, so no straight plinth edge meets the ground.
  const base = ring(ROCK_OUTCROP_3D.BASE_OUT, (j) => footY + 0.02 + h01(salt + j, 29) * 0.14, (j) => ROCK_OUTCROP_3D.BASE_OUT * (0.94 + 0.12 * h01(salt + j, 47)));
  const foot = ring(ROCK_OUTCROP_3D.FOOT_OUT, () => footY - ROCK_OUTCROP_3D.BURY, ROCK_OUTCROP_3D.FOOT_OUT);
  const skirt = ring(ROCK_OUTCROP_3D.SKIRT_OUT, (j) => footY + (h01(salt + j, 49) - 0.6) * 0.06, (j) => ROCK_OUTCROP_3D.SKIRT_OUT * (0.9 + 0.25 * h01(salt + j, 53)));
  // Vertical joint cracks at roughly every third facet (dark vertex lines down the side).
  const crack = (k: number): boolean => h01(salt + k, 61) < 0.34;
  for (let j = 0; j < SEG; j++) {
    const n = (j + 1) % SEG;
    const get = (pts: number[][], k: number): number[] => pts[k] ?? centre;
    const topCol = (s: number): Color => {
      const lh = h01(salt + j * 3 + s, 31);
      tmp.copy(C_TOP()).offsetHSL(0, 0, (h01(salt + j, 33 + s) - 0.35) * 0.1);
      if (lh < 0.3) tmp.lerp((C_LICHEN[Math.floor(lh * 10) % 3] ?? C_TOP)(), 0.75);
      return tmp;
    };
    tri(o, centre, get(mid, n), get(mid, j), topCol(0), ROCK_OUTCROP_3D.GLOW_TOP);
    tri(o, get(mid, j), get(mid, n), get(rim, n), topCol(1), ROCK_OUTCROP_3D.GLOW_TOP);
    tri(o, get(mid, j), get(rim, n), get(rim, j), topCol(2), ROCK_OUTCROP_3D.GLOW_TOP);
    tmp.copy(C_LIP()).offsetHSL(0, 0, (h01(salt + j, 41) - 0.5) * 0.06);
    tri(o, get(rim, j), get(rim, n), get(lip, n), tmp, ROCK_OUTCROP_3D.GLOW_LIP);
    tri(o, get(rim, j), get(lip, n), get(lip, j), tmp, ROCK_OUTCROP_3D.GLOW_LIP);
    tmp.copy(C_SHOULDER()).offsetHSL(0, 0, (h01(salt + j, 43) - 0.5) * 0.1);
    tri(o, get(lip, j), get(lip, n), get(shoulder, n), tmp, ROCK_OUTCROP_3D.GLOW_SIDE);
    tri(o, get(lip, j), get(shoulder, n), get(shoulder, j), tmp, ROCK_OUTCROP_3D.GLOW_SIDE);
    tmp.copy(C_SIDE()).lerp(C_FOOT(), h01(salt + j, 45) * 0.7);
    if (crack(j)) tmp.lerp(C_CRACK(), 0.55);
    tri(o, get(shoulder, j), get(shoulder, n), get(base, n), tmp, ROCK_OUTCROP_3D.GLOW_SIDE * 0.7);
    tri(o, get(shoulder, j), get(base, n), get(base, j), tmp, ROCK_OUTCROP_3D.GLOW_SIDE * 0.7);
    // Base band: ambient-occluded rock going into damp soil, mossy in patches.
    tmp.copy(C_FOOT()).lerp(C_SOIL(), 0.5).lerp(C_MOSS(), h01(salt + j, 63) < 0.45 ? 0.6 : 0);
    tri(o, get(base, j), get(base, n), get(foot, n), tmp, ROCK_OUTCROP_3D.GLOW_SIDE * 0.4);
    tri(o, get(base, j), get(foot, n), get(foot, j), tmp, ROCK_OUTCROP_3D.GLOW_SIDE * 0.4);
    // Skirt: soil and moss spreading out onto the ground from the base.
    tmp.copy(C_MOSS()).lerp(C_SOIL(), h01(salt + j, 65) * 0.6);
    tri(o, get(base, j), get(skirt, n), get(base, n), tmp, ROCK_OUTCROP_3D.GLOW_SIDE * 0.5);
    tri(o, get(base, j), get(skirt, j), get(skirt, n), tmp, ROCK_OUTCROP_3D.GLOW_SIDE * 0.5);
  }
}

/** A sim boulder: its top half-width reaches the ramp midpoints, so neighbours meet where the sim steps. */
function simBlock(o: Out, b: RockBoulder, id: number, i: number, end: boolean): void {
  const salt = id * 17 + i * 5;
  block(o, {
    cx: (b.x0 + b.x1 - 1) / 2,
    zc: ROCK_FIT_3D.Z_MID + (h01(salt, 2) - 0.5) * 0.4,
    hx: (b.x1 - b.x0) / 2 + (end ? 0.15 : 0.1),
    hz: ROCK_FIT_3D.Z_HALF * (0.9 + 0.2 * h01(salt, 1)),
    top: b.top,
    foot: b.foot,
    salt,
  });
}

/** Low satellite rocks behind the run line, purely visual, so the outcrop isn't a plinth (no floating front slab: W2). */
function satellites(o: Out, def: RefugeDefOf<'rock'>): void {
  const w = def.x1 - def.x0;
  for (let k = 0; k < 3; k += 2) {
    const salt = def.id * 29 + k * 11 + 500;
    const front = false;
    const x = def.x0 - 0.5 + h01(salt, 1) * w;
    const b = blocksOf(def).find((q) => x >= q.x0 - 1 && x < q.x1) ?? blocksOf(def)[0];
    if (!b) return;
    const s = 0.45 + 0.35 * h01(salt, 2);
    block(o, {
      cx: x,
      zc: front ? ROCK_FIT_3D.Z_MID + ROCK_FIT_3D.Z_HALF + 0.5 + s * 0.6 : ROCK_FIT_3D.Z_MID - ROCK_FIT_3D.Z_HALF - 0.4 - s * 0.6,
      hx: s * (1.1 + 0.6 * h01(salt, 3)),
      hz: s,
      top: b.foot + (front ? 0.3 : 0.55) * s + 0.25,
      foot: b.foot,
      salt,
    });
  }
}

/** A few hardy grass blades (thin 3-sided spikes) in the crack at x, between heights. */
function tufts(o: Out, x: number, y: number, id: number, salt: number): void {
  for (let k = 0; k < 4; k++) {
    const z = ROCK_FIT_3D.Z_MID + (h01(id * 7 + salt, k + 51) - 0.5) * 3.2;
    const bx = x + (h01(id * 7 + salt, k + 53) - 0.5) * 0.25;
    const h = 0.22 + 0.2 * h01(id * 7 + salt, k + 55);
    const lean = (h01(id * 7 + salt, k + 57) - 0.5) * 0.2;
    const c = (C_TUFT[k & 1] ?? C_TUFT[0])();
    const tip = [bx + lean, y + h, z];
    const w = 0.05;
    tri(o, [bx - w, y, z], [bx + w, y, z + w], tip, c, 0.25);
    tri(o, [bx + w, y, z + w], [bx, y, z - w], tip, c, 0.25);
    tri(o, [bx, y, z - w], [bx - w, y, z], tip, c, 0.25);
  }
}

/** The outcrop of rock clearing `def` as one flat-shaded, vertex-coloured geometry (`aEm` self-light). */
export function rockOutcropGeometry(def: RefugeDefOf<'rock'>): BufferGeometry {
  const o: Out = { pos: [], col: [], em: [] };
  const bs = blocksOf(def);
  bs.forEach((b, i) => simBlock(o, b, def.id, i, i === 0 || i === bs.length - 1));
  satellites(o, def);
  for (let i = 1; i < bs.length; i++) {
    const a = bs[i - 1];
    const b = bs[i];
    if (a && b) tufts(o, b.x0 - 0.5, Math.min(a.top, b.top) - 0.05, def.id, i);
  }
  const first = bs[0];
  const last = bs.at(-1);
  if (first) tufts(o, first.x0 - 0.9, first.foot, def.id, 90);
  if (last) tufts(o, last.x1 - 0.1, last.foot, def.id, 91);
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(o.pos), 3));
  g.setAttribute('color', new BufferAttribute(new Float32Array(o.col), 3));
  g.setAttribute('aEm', new BufferAttribute(new Float32Array(o.em), 4));
  g.computeVertexNormals();
  return g;
}
