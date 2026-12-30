import { BufferAttribute, BufferGeometry, Color } from 'three';
import { GROUND_ART } from '../../../config/look/ground';
import { ROCK_OUTCROP_3D, ROCK_OUTCROP_COLORS_3D, ROCK_SHELTER_3D } from '../../../config/look/three/refuges';
import type { RefugeDefOf } from '../../../sim/terrain';
import { crackFloor, crackRise, mouthHeight } from '../../shared/rockShelter';
import type { QualityTier } from '../../types';
import { smoothstep } from '../colorMath';
import { h01 } from '../frame';
import { liveColor } from '../liveColor';

/**
 * The rock clearing's outcrop (M9.98 design-spec §2–3): a weathered granite tor. Rounded blocks stacked on horizontal
 * sheeting joints and split by vertical joints, stepping up from a low nose at each end to a summit over the crack
 * mouth; the mouth a dark cleft under an overhanging lip, with jambs, a sill and a stepped interior. Laid out in metres
 * from the def (`shelter`, `mass`, `FACE_Z`, `CRACK_DEPTH`), never from the trail surface: the sim's trail runs flat
 * in front of it. One indexed geometry per placement, smooth within a block and split at joints.
 */
export const C_TOP = liveColor(() => ROCK_OUTCROP_3D.C_TOP);
export const C_SHOULDER = liveColor(() => ROCK_OUTCROP_3D.C_SHOULDER);
export const C_SIDE = liveColor(() => ROCK_OUTCROP_3D.C_SIDE);
export const C_FOOT = liveColor(() => ROCK_OUTCROP_3D.C_FOOT);
export const C_LICHEN = [liveColor(() => ROCK_OUTCROP_COLORS_3D.lichen.yellow), liveColor(() => ROCK_OUTCROP_COLORS_3D.lichen.ochre), liveColor(() => GROUND_ART.PROPS.colors.moss)] as const;
export const C_TUFT = [liveColor(() => ROCK_OUTCROP_COLORS_3D.tuft.olive), liveColor(() => ROCK_OUTCROP_COLORS_3D.tuft.straw)] as const;
export const C_SOIL = liveColor(() => ROCK_OUTCROP_3D.C_SOIL);
export const C_MOSS = liveColor(() => ROCK_OUTCROP_3D.C_MOSS);
export const C_CRACK = liveColor(() => ROCK_OUTCROP_3D.C_CRACK);
export const C_MOUTH = liveColor(() => ROCK_OUTCROP_3D.C_MOUTH);

type Role = 'foot' | 'seam' | 'side' | 'shadow' | 'rim' | 'cap' | 'under';

interface Out {
  pos: number[];
  col: number[];
  em: number[];
  idx: number[];
}

/** One block of granite: a rounded rectangle in plan (`xa…xb`, back `zb` to face `zf`), standing on `base`. */
interface Block {
  xa: number;
  xb: number;
  zf: number;
  zb: number;
  rc: number;
  base: number;
  /** The mass's top, for the lichen-above / moss-below split. */
  top: number;
  salt: number;
  batter: boolean;
}

/** One ring of a block's stack; `xa`/`xb`/`zf` override the block's (tapers), `bury` sinks it into the ground. */
interface RingSpec {
  y: number;
  inset: number;
  role: Role;
  xa?: number;
  xb?: number;
  zf?: number;
  bury?: boolean;
}

interface Ctx {
  o: Out;
  def: RefugeDefOf<'rock'>;
  seg: number;
  corner: number;
  mids: boolean;
  detail: QualityTier;
  footAt: (x: number) => number;
}

const c = new Color();
const tmp = new Color();

function colourOf(x: Ctx, b: Block, role: Role, y: number, k: number): number {
  const O = ROCK_OUTCROP_3D;
  const h = h01(b.salt + k, 31);
  const tone = (h01(b.salt, 33) - 0.5) * 0.12;
  const up = (y - b.base) / Math.max(1, b.top - b.base);
  switch (role) {
    case 'foot':
      c.copy(C_FOOT()).lerp(C_SOIL(), 0.3);
      if (h < O.MOSS * 3) c.lerp(C_MOSS(), 0.55);
      return O.GLOW_BASE;
    case 'seam':
      c.copy(C_CRACK()).lerp(C_FOOT(), 0.3);
      if (h < O.MOSS * 2 && up < 0.6) c.lerp(C_MOSS(), 0.4);
      return O.GLOW_BASE;
    case 'shadow':
      c.copy(C_FOOT()).lerp(C_SIDE(), 0.25);
      return O.GLOW_BASE;
    case 'under':
      c.copy(C_CRACK()).lerp(C_FOOT(), 0.5);
      return O.GLOW_BASE;
    case 'side':
      c.copy(C_SIDE()).offsetHSL(0, 0, tone);
      if (y - b.base < 0.4) c.lerp(C_FOOT(), 0.7);
      else if (up < 0.4 && h < O.MOSS) c.lerp(C_MOSS(), 0.5);
      else if (up >= 0.4 && h > 1 - O.LICHEN * 0.5) c.lerp(lichen(h), 0.5);
      return O.GLOW_SIDE;
    case 'rim':
      c.copy(C_SHOULDER()).lerp(C_TOP(), 0.5).offsetHSL(0, 0, tone);
      return O.GLOW_TOP;
    case 'cap': {
      c.copy(C_TOP()).offsetHSL(0, 0, tone);
      // High: per-vertex blotches; Medium: coarser (pairs of vertices); Low: one tint per block.
      const lh = x.detail === 'low' ? h01(b.salt, 35) : x.detail === 'medium' ? h01(b.salt + (k >> 1), 37) : h;
      if (up >= 0.4 && lh < O.LICHEN) c.lerp(lichen(lh / O.LICHEN), x.detail === 'low' ? 0.35 : 0.7);
      return O.GLOW_TOP;
    }
  }
}

/** Lichen: yellow, or ochre for a third of it. */
function lichen(h: number): Color {
  return h01(Math.floor(h * 1e6), 39) < 1 / 3 ? C_LICHEN[1]() : C_LICHEN[0]();
}

function vertex(x: Ctx, px: number, py: number, pz: number, glow: number): number {
  const o = x.o;
  o.pos.push(px, py, pz);
  o.col.push(c.r, c.g, c.b);
  o.em.push(c.r * glow, c.g * glow, c.b * glow, 0);
  return o.pos.length / 3 - 1;
}

/** A ring of `seg` points around a rounded rectangle; returns the first index. Back corners splay (the trapezoid). */
function ring(x: Ctx, b: Block, s: RingSpec): number {
  const O = ROCK_OUTCROP_3D;
  const xa = (s.xa ?? b.xa) + s.inset;
  const xb = (s.xb ?? b.xb) - s.inset;
  const zf = (s.zf ?? b.zf) - (b.batter ? O.BATTER * Math.max(0, s.y - b.base) : 0) - s.inset;
  const zb = b.zb + s.inset;
  const splay = 0.075 * (xb - xa);
  const r = Math.max(0.05, Math.min(b.rc, 0.45 * (xb - xa), 0.45 * (zf - zb)));
  const first = x.o.pos.length / 3;
  let k = 0;
  const put = (px: number, pz: number): void => {
    const py = s.bury ? Math.min(x.footAt(px), b.base) - O.BURY : s.y;
    const glow = colourOf(x, b, s.role, py, k);
    vertex(x, px, py, pz, glow);
    k++;
  };
  const arc = (cx: number, cz: number, a0: number, a1: number): void => {
    for (let i = 0; i < x.corner; i++) {
      const a = a0 + ((i + 0.5) / x.corner) * (a1 - a0);
      put(cx + Math.cos(a) * r, cz + Math.sin(a) * r);
    }
  };
  const H = Math.PI / 2;
  if (x.mids) put((xa + xb) / 2, zf - h01(b.salt, 41) * 0.15);
  arc(xb - r, zf - r, H, 0);
  arc(xb + splay - r, zb + r, 0, -H);
  if (x.mids) put((xa + xb) / 2, zb);
  arc(xa - splay + r, zb + r, -H, -2 * H);
  arc(xa + r, zf - r, 2 * H, H);
  return first;
}

function band(x: Ctx, a: number, b: number): void {
  const n = x.seg;
  for (let j = 0; j < n; j++) {
    const j1 = (j + 1) % n;
    x.o.idx.push(a + j, a + j1, b + j1, a + j, b + j1, b + j);
  }
}

function fan(x: Ctx, r: number, cx: number, cy: number, cz: number, role: Role, b: Block, down: boolean): void {
  const glow = colourOf(x, b, role, cy, 97);
  const centre = vertex(x, cx, cy, cz, glow);
  for (let j = 0; j < x.seg; j++) {
    const j1 = (j + 1) % x.seg;
    if (down) x.o.idx.push(centre, r + j, r + j1);
    else x.o.idx.push(centre, r + j1, r + j);
  }
}

/** A stack of rings joined by bands, capped on top (a fan, with an inner ring above Low) and optionally underneath. */
function stack(x: Ctx, b: Block, rings: readonly RingSpec[], under = false): void {
  let prev = -1;
  let first = -1;
  for (const s of rings) {
    const r = ring(x, b, s);
    if (prev >= 0) band(x, prev, r);
    else first = r;
    prev = r;
  }
  const last = rings[rings.length - 1];
  if (!last) return;
  const cx = ((last.xa ?? b.xa) + (last.xb ?? b.xb)) / 2;
  const cz = (b.zf + b.zb) / 2;
  if (x.detail !== 'low') {
    const inner = ring(x, b, { ...last, y: last.y + 0.05, inset: last.inset + Math.min(b.rc, 0.4 * (b.xb - b.xa)), role: 'cap' });
    band(x, prev, inner);
    prev = inner;
  }
  fan(x, prev, cx, last.y + 0.08, cz, 'cap', b, false);
  const r0 = rings[0];
  if (under && r0) fan(x, first, cx, r0.y - 0.02, cz, 'under', b, true);
}

/** A block of `n` sheets: each sheet's seam is inset (the stacked read); the lowest one buried, the top one capped. */
function sheets(x: Ctx, b: Block, y0: number, y1: number): void {
  const O = ROCK_OUTCROP_3D;
  const n = Math.max(1, Math.round((y1 - y0) / (O.SHEET_M * (0.85 + 0.3 * h01(b.salt, 43)))));
  const t = (y1 - y0) / n;
  const dip = (h01(b.salt, 45) - 0.5) * 0.12;
  for (let i = 0; i < n; i++) {
    const ya = y0 + i * t + (i > 0 ? dip : 0);
    const yb = y0 + (i + 1) * t + (i < n - 1 ? dip : 0);
    const bottom = i === 0;
    const top = i === n - 1;
    const buried = bottom && y0 <= b.base;
    const rings: RingSpec[] = [{ y: ya, inset: buried ? 0 : O.OVERHANG, role: buried ? 'foot' : 'seam', bury: buried }];
    if (x.detail === 'high' && t >= 1.4) rings.push({ y: ya + 0.25 * t, inset: 0, role: 'side' });
    rings.push({ y: ya + 0.75 * t, inset: 0, role: 'side' });
    rings.push({ y: yb, inset: top ? 0.5 * b.rc : O.OVERHANG, role: top ? 'rim' : 'seam' });
    if (top) stack(x, b, rings);
    else {
      let prev = -1;
      for (const s of rings) {
        const r = ring(x, b, s);
        if (prev >= 0) band(x, prev, r);
        prev = r;
      }
    }
  }
}

/** A quad (a, b, c, d in order) coloured per vertex by `shade(px, py, pz)` and self-lit by `glow`. */
function quad(x: Ctx, pts: readonly (readonly [number, number, number])[], shade: (px: number, py: number, pz: number) => number): void {
  const i0 = x.o.pos.length / 3;
  for (const p of pts) {
    const glow = shade(p[0], p[1], p[2]);
    vertex(x, p[0], p[1], p[2], glow);
  }
  x.o.idx.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3);
}

/** Interior value: shaded granite at the opening to the mouth's dark by `MOUTH_DARK_AT` in; no self-light. */
function inside(_px: number, _py: number, pz: number): number {
  c.copy(C_FOOT()).lerp(C_MOUTH(), smoothstep(0, ROCK_OUTCROP_3D.MOUTH_DARK_AT, ROCK_OUTCROP_3D.FACE_Z - pz));
  return 0;
}

/** The crack: stepped floor, converging walls, back wall, ceiling, owlet ledges, the sill and the joint's backing. */
function chamber(x: Ctx, floor: number, hm: number, taper: (y: number) => number): void {
  const O = ROCK_OUTCROP_3D;
  const { shelter } = x.def;
  const zf = O.FACE_Z;
  const zb = O.FACE_Z - O.CRACK_DEPTH;
  const conv = (d: number): number => 0.05 + 0.4 * (d / O.CRACK_DEPTH);
  const wl = (d: number, y: number): number => shelter.x0 + conv(d) + taper(y - floor);
  const wr = (d: number, y: number): number => shelter.x1 - conv(d) - taper(y - floor);
  const steps = [0, O.LEDGE_B_AT, O.LEDGE_C_AT, O.CRACK_DEPTH];
  for (let i = 0; i < 3; i++) {
    const d0 = steps[i] ?? 0;
    const d1 = steps[i + 1] ?? O.CRACK_DEPTH;
    const y = floor + crackRise(d0) + 0.03;
    quad(x, [[wl(d0, y), y, zf - d0], [wr(d0, y), y, zf - d0], [wr(d1, y), y, zf - d1], [wl(d1, y), y, zf - d1]], inside);
    if (i > 0) {
      const yl = floor + crackRise(steps[i - 1] ?? 0) + 0.03;
      quad(x, [[wl(d0, yl), yl, zf - d0], [wr(d0, yl), yl, zf - d0], [wr(d0, y), y, zf - d0], [wl(d0, y), y, zf - d0]], inside);
    }
  }
  const top = floor + hm;
  const ys = [floor - 0.05, floor + 0.4 * hm, floor + 0.75 * hm, top];
  for (let i = 0; i < 3; i++) {
    const y0 = ys[i] ?? floor;
    const y1 = ys[i + 1] ?? top;
    quad(x, [[wl(0, y0), y0, zf + 0.05], [wl(0, y1), y1, zf + 0.05], [wl(O.CRACK_DEPTH, y1), y1, zb], [wl(O.CRACK_DEPTH, y0), y0, zb]], inside);
    quad(x, [[wr(0, y1), y1, zf + 0.05], [wr(0, y0), y0, zf + 0.05], [wr(O.CRACK_DEPTH, y0), y0, zb], [wr(O.CRACK_DEPTH, y1), y1, zb]], inside);
  }
  quad(x, [[wl(O.CRACK_DEPTH, floor), floor, zb], [wr(O.CRACK_DEPTH, floor), floor, zb], [wr(O.CRACK_DEPTH, top), top, zb], [wl(O.CRACK_DEPTH, top), top, zb]], inside);
  quad(x, [[wl(0, top), top - 0.01, zf + O.LIP_OUT], [wr(0, top), top - 0.01, zf + O.LIP_OUT], [wr(O.CRACK_DEPTH, top), top - 0.01, zb], [wl(O.CRACK_DEPTH, top), top - 0.01, zb]], inside);
  // The owlets' side ledges, one at each jamb.
  const ly = floor + O.SIDE_LEDGE_Y;
  const lz0 = zf + 0.05;
  const lz1 = zf - ROCK_SHELTER_3D.LEDGE_DEPTH - 0.2;
  for (const side of [-1, 1]) {
    const w0 = side < 0 ? wl(0, ly) : wr(0, ly);
    const w1 = w0 - side * O.SIDE_LEDGE_W;
    quad(x, [[w0, ly, lz0], [w1, ly, lz0], [w1, ly, lz1], [w0, ly, lz1]], inside);
    quad(x, [[w0, ly - 0.15, lz0], [w1, ly - 0.15, lz0], [w1, ly, lz0], [w0, ly, lz0]], inside);
  }
  // The sill: a low granite step across the opening, in front of the face.
  const sill = (): number => {
    c.copy(C_SIDE()).lerp(C_FOOT(), 0.35);
    return O.GLOW_SIDE;
  };
  const sx0 = shelter.x0 - 0.1;
  const sx1 = shelter.x1 + 0.1;
  const sy = floor + O.SILL_H;
  const sz = zf + O.SILL_D;
  quad(x, [[sx0, sy, zf - 0.1], [sx0, sy, sz], [sx1, sy, sz], [sx1, sy, zf - 0.1]], sill);
  quad(x, [[sx0, floor - 0.25, sz], [sx1, floor - 0.25, sz], [sx1, sy, sz], [sx0, sy, sz]], sill);
}

/** Splits a run of the profile into blocks at vertical joints every ~`JOINT_M` (±40 %), each ±8 % in height. */
function run(x: Ctx, xa: number, xb: number, h: number, depth: number, rc: number, salt: number): void {
  const O = ROCK_OUTCROP_3D;
  const len = xb - xa;
  const n = Math.max(1, Math.round(len / O.JOINT_M));
  const cuts = [xa];
  for (let i = 1; i < n; i++) cuts.push(xa + (len * (i + (h01(salt, 50 + i) - 0.5) * 0.8)) / n);
  cuts.push(xb);
  for (let i = 0; i < n; i++) {
    const a = cuts[i] ?? xa;
    const b = cuts[i + 1] ?? xb;
    const s = salt + i * 131;
    const base = Math.min(x.footAt(a), x.footAt((a + b) / 2), x.footAt(b));
    const wob = O.FACE_WOBBLE * (h01(s, 7) * 1.5 - 1);
    const blk: Block = { xa: a - 0.15, xb: b + 0.15, zf: O.FACE_Z + wob, zb: O.FACE_Z - depth * (0.85 + 0.3 * h01(s, 9)), rc, base, top: x.def.waterY + x.def.mass.height, salt: s, batter: true };
    sheets(x, blk, base, x.def.waterY + h * (0.92 + 0.16 * h01(s, 11)));
  }
}

/** Low boulders behind or beside the ends (z ≤ −1.6): they break the silhouette's ends and tie the tor down. */
function satellites(x: Ctx, n: number): void {
  const { def } = x;
  for (let k = 0; k < n; k++) {
    const salt = def.mass.seed + 7001 + k * 97;
    const s = 0.5 + 0.7 * h01(salt, 1);
    const w = s * (1.2 + 0.6 * h01(salt, 2));
    const right = k % 2 === 1;
    const cx = right ? def.x1 + 0.2 + h01(salt, 3) * 1.5 : def.x0 - 0.2 - h01(salt, 3) * 1.5;
    const zf = -1.6 - h01(salt, 4) * (k > 1 ? 2.5 : 0.8);
    const base = x.footAt(cx);
    const blk: Block = { xa: cx - w / 2, xb: cx + w / 2, zf, zb: zf - s * 1.6, rc: s * 0.6, base, top: base + s, salt, batter: false };
    stack(x, blk, [
      { y: base, inset: 0, role: 'foot', bury: true },
      ...(x.detail === 'low' ? [] : [{ y: base + 0.45 * s, inset: 0, role: 'side' as const }]),
      { y: base + s, inset: 0.4 * s, role: 'rim' },
    ]);
  }
}

/** Ring segments per block and satellites on tier `detail` (D13: Low simplifies, never redesigns). */
function tierOf(detail: QualityTier): { seg: number; sats: number } {
  const O = ROCK_OUTCROP_3D;
  if (detail === 'low') return { seg: O.SEG_LOW, sats: 0 };
  return detail === 'medium' ? { seg: O.SEG_MEDIUM, sats: O.SATELLITES_MEDIUM } : { seg: O.SEG_HIGH, sats: O.SATELLITES_HIGH };
}

/**
 * The outcrop of rock clearing `def` on tier `detail`, its foot following the drawn ground (`footAt`, the sim height
 * at x): one vertex-coloured geometry with `aEm` self-light, the crack interior at none.
 */
export function rockOutcropGeometry(def: RefugeDefOf<'rock'>, detail: QualityTier = 'high', footAt: (x: number) => number = () => def.waterY): BufferGeometry {
  const O = ROCK_OUTCROP_3D;
  const t = tierOf(detail);
  const corner = t.seg >= 8 ? 2 : 1;
  const x: Ctx = { o: { pos: [], col: [], em: [], idx: [] }, def, seg: 4 * corner + (t.seg - 4 * corner >= 2 ? 2 : 0), corner, mids: t.seg - 4 * corner >= 2, detail, footAt };
  const H = def.mass.height;
  const D = def.mass.depth;
  const floor = crackFloor(def, footAt);
  const hm = mouthHeight(def);
  const mm = (def.shelter.x0 + def.shelter.x1) / 2;
  const jl = mm - O.SUMMIT_HALF;
  const jr = mm + O.SUMMIT_HALF;
  const halfTop = O.MOUTH_TOP_W / 2;
  const s = def.mass.seed;
  // The opening's sides curve in from the mouth's edges to its top width: a rounded, inverted V.
  const taper = (y: number): number => ((def.shelter.x1 - def.shelter.x0) / 2 - halfTop) * Math.min(1, Math.max(0, y / hm)) ** 3;

  // Near end: nose, shoulder, middle step; far end: far step, nose. The ends round into the apron.
  const nearLen = jl - def.x0;
  const nose = Math.min(O.NOSE_M, 0.4 * nearLen);
  run(x, def.x0, def.x0 + nose, O.NOSE_H, 0.4 * D, 1.2, s + 1);
  const rest = jl - def.x0 - nose;
  if (rest >= 4) {
    const cut = def.x0 + nose + rest * (0.35 + 0.2 * h01(s, 2));
    run(x, def.x0 + nose, cut, O.SHOULDER_H, 0.6 * D, 0.7, s + 2);
    run(x, cut, jl, Math.max(O.SHOULDER_H + 0.4, O.MIDDLE_K * H), 0.85 * D, 0.6, s + 3);
  } else run(x, def.x0 + nose, jl, Math.max(O.SHOULDER_H, O.MIDDLE_K * H), 0.8 * D, 0.6, s + 3);
  const farLen = def.x1 - jr;
  const farNose = Math.min(O.NOSE_M, 0.4 * farLen);
  run(x, jr, def.x1 - farNose, Math.max(O.SHOULDER_H, O.FAR_K * H), 0.75 * D, 0.6, s + 4);
  run(x, def.x1 - farNose, def.x1, O.NOSE_H, 0.4 * D, 1.2, s + 5);

  // The mouth: jambs to the lip's underside, the lip halves, the summit halves split at the master joint.
  const top = floor + H;
  const zb = O.FACE_Z - D;
  for (const side of [-1, 1]) {
    const salt = s + (side < 0 ? 11 : 13);
    const edge = side < 0 ? def.shelter.x0 : def.shelter.x1;
    const outer = side < 0 ? jl - 0.2 : jr + 0.2;
    const inner = (y: number): number => edge - side * taper(y - floor);
    const span = (y: number): { xa: number; xb: number } => (side < 0 ? { xa: outer, xb: inner(y) } : { xa: inner(y), xb: outer });
    const jamb: Block = { xa: Math.min(outer, edge), xb: Math.max(outer, edge), zf: O.FACE_Z + O.JAMB_OUT, zb, rc: 0.3, base: floor, top, salt, batter: false };
    const yJ = floor + 0.3;
    const yS = floor + hm - O.SHADOW_BAND;
    stack(x, jamb, [
      { y: floor, inset: 0, role: 'foot', bury: true, ...span(floor) },
      { y: yJ, inset: 0, role: 'side', ...span(yJ) },
      ...(detail === 'low' ? [] : [{ y: (yJ + yS) / 2, inset: 0, role: 'side' as const, ...span((yJ + yS) / 2) }]),
      { y: yS, inset: 0, role: 'shadow', ...span(yS) },
      { y: floor + hm, inset: 0.05, role: 'shadow', ...span(floor + hm) },
    ]);
    const lipIn = (y: number): number => mm - side * (halfTop + (O.JOINT_HALF - halfTop) * Math.min(1, Math.max(0, (y - floor - hm) / O.LIP_T)));
    const lipSpan = (y: number): { xa: number; xb: number } => (side < 0 ? { xa: jl - 0.1, xb: lipIn(y) } : { xa: lipIn(y), xb: jr + 0.1 });
    const yL = floor + hm;
    const lip: Block = { xa: side < 0 ? jl - 0.1 : mm, xb: side < 0 ? mm : jr + 0.1, zf: O.FACE_Z + O.LIP_OUT, zb, rc: 0.35, base: floor, top, salt: salt + 1, batter: false };
    stack(
      x,
      lip,
      [
        { y: yL, inset: 0.05, role: 'under', ...lipSpan(yL) },
        { y: yL + 0.35 * O.LIP_T, inset: 0, role: 'side', ...lipSpan(yL + 0.35 * O.LIP_T) },
        { y: yL + O.LIP_T, inset: 0.15, role: 'rim', ...lipSpan(yL + O.LIP_T) },
      ],
      true,
    );
    const summit: Block = { xa: side < 0 ? jl : mm + O.JOINT_HALF, xb: side < 0 ? mm - O.JOINT_HALF : jr, zf: O.FACE_Z, zb: zb - 0.3, rc: 0.5, base: floor, top, salt: salt + 2, batter: true };
    if (top - (yL + O.LIP_T) > 0.4) sheets(x, summit, yL + O.LIP_T - 0.1, top);
  }
  chamber(x, floor, hm, taper);
  // The master joint's dark backing, so the seam between the summit halves never shows sky.
  quad(
    x,
    [
      [mm - 0.6, floor + hm, O.FACE_Z - 1],
      [mm + 0.6, floor + hm, O.FACE_Z - 1],
      [mm + 0.6, top - 0.3, O.FACE_Z - 1],
      [mm - 0.6, top - 0.3, O.FACE_Z - 1],
    ],
    () => {
      c.copy(C_CRACK());
      return 0;
    },
  );
  satellites(x, t.sats);
  darkenCrack(x, floor, hm);

  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(x.o.pos), 3));
  g.setAttribute('color', new BufferAttribute(new Float32Array(x.o.col), 3));
  g.setAttribute('aEm', new BufferAttribute(new Float32Array(x.o.em), 4));
  g.setIndex(x.o.idx);
  g.computeVertexNormals();
  return g;
}

/** Every vertex in the crack behind the face goes to the mouth's dark by `MOUTH_DARK_AT` in, with no self-light. */
function darkenCrack(x: Ctx, floor: number, hm: number): void {
  const O = ROCK_OUTCROP_3D;
  const { pos, col, em } = x.o;
  const x0 = x.def.shelter.x0 - 0.25;
  const x1 = x.def.shelter.x1 + 0.25;
  for (let i = 0; i < pos.length / 3; i++) {
    const px = pos[i * 3] ?? 0;
    const py = pos[i * 3 + 1] ?? 0;
    const d = O.FACE_Z - (pos[i * 3 + 2] ?? 0);
    if (px < x0 || px > x1 || d <= 0.05 || py > floor + hm + 0.15) continue;
    tmp.setRGB(col[i * 3] ?? 0, col[i * 3 + 1] ?? 0, col[i * 3 + 2] ?? 0).lerp(C_MOUTH(), smoothstep(0, O.MOUTH_DARK_AT, d));
    col[i * 3] = tmp.r;
    col[i * 3 + 1] = tmp.g;
    col[i * 3 + 2] = tmp.b;
    em[i * 4] = em[i * 4 + 1] = em[i * 4 + 2] = 0;
  }
}
