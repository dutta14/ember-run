import { BufferAttribute, BufferGeometry, Color, Vector3 } from 'three';
import { RENDER3D } from '../../../config/look/camera';
import { GROUND_ART } from '../../../config/look/ground';
import { ROCK_OUTCROP_3D, ROCK_OUTCROP_COLORS_3D, ROCK_SHELTER_3D } from '../../../config/look/three/refuges';
import type { RefugeDefOf } from '../../../sim/terrain';
import { crackFloor, crackRise, mouthHeight, rockFormation, type RockFormation } from '../../shared/rockShelter';
import type { QualityTier } from '../../types';
import { smoothstep } from '../colorMath';
import { h01 } from '../frame';
import { liveColor } from '../liveColor';
import {
  boulder,
  keep,
  newOut,
  TAG_FRINGE,
  TAG_INSIDE,
  TAG_ROCK,
  TAG_TURF,
  vert,
  type Gap,
  type Out,
  type Piece,
  type Solid,
} from './rockBoulder';
import { shade } from './rockShade';
import { C_MEADOW } from '../terrain/shared';

/**
 * The rock clearing's outcrop (M9.98 decisions 57, 64–68, design-spec §2–3): one of two natural formations per rock,
 * picked by `rockFormation`. The boulder pile (A, a tor): two big rounded boulders leaning together with a huge one
 * resting on top between them, the shelter the dark triangular gap where the three meet, smaller boulders trailing off
 * to both ends. The cave knoll (D): a turfed knoll (a mesh on the ground, never terrain) highest above a tall, pointed
 * cave mouth between leaning rock jambs under a heavy head, rock masses breaking through the turf, boulder clusters
 * at both sides of the base, shrubs and tufts. Both are smooth-normal, vertex-painted from position and
 * normal (`rockShade`), with a receding dark tunnel behind the opening and dark veils across it so sheltered animals
 * fade into the dark. Height and depth are lifted with the drawn actor scale (decision 66); the span along the trail
 * and the mouth are the def's.
 */
export const C_TOP = liveColor(() => ROCK_OUTCROP_3D.C_TOP);
export const C_SHOULDER = liveColor(() => ROCK_OUTCROP_3D.C_SHOULDER);
export const C_SIDE = liveColor(() => ROCK_OUTCROP_3D.C_SIDE);
export const C_FOOT = liveColor(() => ROCK_OUTCROP_3D.C_FOOT);
/** Lichen for the rock material's shader detail ([0]); the rest stay pinned for the M16 authored rock. */
export const C_LICHEN = [
  liveColor(() => ROCK_OUTCROP_COLORS_3D.lichen.yellow),
  liveColor(() => ROCK_OUTCROP_COLORS_3D.lichen.ochre),
  liveColor(() => GROUND_ART.PROPS.colors.moss),
] as const;
/** The rock's own grass tufts: olive and straw tints over the forest's tuft kit. */
export const C_TUFT = [
  liveColor(() => ROCK_OUTCROP_COLORS_3D.tuft.olive),
  liveColor(() => ROCK_OUTCROP_COLORS_3D.tuft.straw),
] as const;
export const C_SOIL = liveColor(() => ROCK_OUTCROP_3D.C_SOIL);
export const C_MOSS = liveColor(() => ROCK_OUTCROP_3D.C_MOSS);
export const C_CRACK = liveColor(() => ROCK_OUTCROP_3D.C_CRACK);
const C_MOUTH = liveColor(() => ROCK_OUTCROP_3D.C_MOUTH);
const C_GRASS = liveColor(() => ROCK_OUTCROP_3D.C_GRASS);
const C_GRASS_DRY = liveColor(() => ROCK_OUTCROP_3D.C_GRASS_DRY);
const TURF = [new Color(), new Color()] as const;

/** The knoll's turf colour `c` pulled toward the biome's meadow ground (decision 71), in scratch slot `i`. */
function meadowed(c: Color, i: 0 | 1): Color {
  return TURF[i].copy(c).lerp(C_MEADOW, ROCK_OUTCROP_3D.TURF_MEADOW_K);
}

/** A plant on the rock: the forest's tuft or shrub kit (`s` its height scale). */
export interface RockPlant {
  kind: 'tuft' | 'shrub';
  x: number;
  y: number;
  z: number;
  s: number;
  yaw: number;
  /** 0..1: the tint's mix (tufts: olive → straw; shrubs: value). */
  tint: number;
}

export interface RockBuild {
  /** The rock: indexed, smooth normals, `color` and `aEm` (moss / turf mask in w). */
  geometry: BufferGeometry;
  /** The worn dirt patch at the mouth, flush with the ground (RGBA vertex colour, its edge fading out). */
  worn: BufferGeometry;
  /** Dark veils across the interior (`VEIL_AT`), so sheltered animals fade into the dark. */
  veil: BufferGeometry;
  plants: RockPlant[];
  /** The height lift applied (decision 66). */
  lift: number;
}

interface Ctx {
  o: Out;
  def: RefugeDefOf<'rock'>;
  detail: QualityTier;
  footAt: (x: number) => number;
  gap: Gap;
  floor: number;
  /** The opening's apex above the floor, the mouth's middle and its half-width at the floor. */
  apex: number;
  m: number;
  hw: number;
  ax: number;
  /** The opening's sides (left, right): the width share's power (a curved, pointed side) and its wobble's phase. */
  pw: readonly [number, number];
  ph: readonly [number, number];
  hero: number;
  rest: number;
  solids: Solid[];
  piece: number[];
  plants: RockPlant[];
  /** The depth lift and the knoll's turf height (−Infinity on the pile). */
  dl: number;
  turfAt: (x: number, z: number) => number;
}

const NO_TURF = (): number => -Infinity;

/** The drawn fox's widest height at actor base scale `base` (m). */
function foxDrawn(base: number): number {
  const O = ROCK_OUTCROP_3D;
  return O.FOX_M * base * O.WIDE_MAX;
}

/**
 * Decision 66: how much rock `def`'s height is lifted as `formation` at actor base scale `base`, so the pile's top is
 * `PILE_FOX` and the knoll's peak `KNOLL_FOX` drawn foxes tall at the widest framing (1 at least, `LIFT_MAX` at most).
 */
export function rockLift(def: RefugeDefOf<'rock'>, formation: RockFormation, base: number): number {
  const O = ROCK_OUTCROP_3D;
  const k = formation === 'pile' ? O.PILE_FOX : O.KNOLL_FOX;
  return Math.min(O.LIFT_MAX, Math.max(1, (k * foxDrawn(base)) / def.mass.height));
}

/**
 * The opening's width share on `side` at share `t` of the apex: 1 at the floor, 0 at the apex, its side bowing out
 * (`1 − t^pw`, so it reads pointed, never a straight-sided triangle) with a low wobble that is 0 at both ends.
 */
function share(x: Ctx, side: -1 | 1, t: number): number {
  const i = side < 0 ? 0 : 1;
  const tt = Math.min(1, Math.max(0, t));
  const wob = ROCK_OUTCROP_3D.GAP_JITTER * 0.5 * Math.sin(Math.PI * tt) * Math.sin(2 * Math.PI * tt + (x.ph[i] ?? 0));
  return Math.min(1, Math.max(0, 1 - tt ** (x.pw[i] ?? 1.3) + wob));
}

/** The opening's edge on `side` at share `t` of the apex (0 the floor, 1 the apex). */
function edgeAt(x: Ctx, side: -1 | 1, t: number): number {
  return x.ax + (x.m + side * x.hw - x.ax) * share(x, side, t);
}

/** The height share where the opening's `side` edge reaches `px` (its sloping roof), or −1 outside it. */
function roofShare(x: Ctx, side: -1 | 1, px: number): number {
  const w = (px - x.ax) / (x.m + side * x.hw - x.ax);
  if (w > 1 || w < 0) return -1;
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 18; i++) {
    const mid = (lo + hi) / 2;
    if (share(x, side, mid) > w) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/**
 * Adds a piece with the tier's hero or rest subdivision (`'small'`: one step below the rest, for small or half-buried
 * pieces); records its solid for the baked occlusion.
 */
function rock(x: Ctx, hero: boolean | 'small', p: Omit<Piece, 'sub'>): Solid {
  const from = x.o.pos.length / 3;
  const sub = hero === 'small' ? Math.max(1, x.rest - 1) : hero ? x.hero : x.rest;
  const s = boulder(x.o, x.gap, { ...p, sub });
  // Solids a little inside the surface, so the noise and the cuts never read as self-contact.
  x.solids.push({ ...s, rx: s.rx * 0.85, ry: s.ry * 0.85, rz: s.rz * 0.85 });
  for (let i = from; i < x.o.pos.length / 3; i++) x.piece[i] = x.solids.length - 1;
  return s;
}

/** Grass tufts around solid `s`'s foot, toward the camera; and now and then a shrub. */
function tuftsAround(x: Ctx, s: Solid, n: number, salt: number): void {
  const O = ROCK_OUTCROP_3D;
  for (let i = 0; i < n; i++) {
    const a = Math.PI * (0.1 + 0.8 * h01(salt + i, 1));
    const px = s.x + Math.cos(a) * s.rx * (0.8 + 0.25 * h01(salt + i, 2));
    const pz = Math.min(O.FACE_Z + O.TUFT_CLEAR - 0.05, s.z + Math.sin(a) * s.rz * (0.8 + 0.2 * h01(salt + i, 3)));
    plant(x, 'tuft', px, pz, 1.6 + h01(salt + i, 4), salt + i);
  }
}

/** Places a plant on the ground or the knoll's turf, never in the opening or on the worn patch. */
function plant(x: Ctx, kind: RockPlant['kind'], px: number, pz: number, s: number, salt: number): void {
  const O = ROCK_OUTCROP_3D;
  const { shelter } = x.def;
  if (px > shelter.x0 - O.WORN_PAD && px < shelter.x1 + O.WORN_PAD && pz > O.FACE_Z - O.CRACK_DEPTH - 0.5) return;
  if (px < x.def.x0 - 2.5 || px > x.def.x1 + 2.5) return;
  const turf = x.turfAt(px, pz);
  const foot = x.footAt(px);
  x.plants.push({
    kind,
    x: px,
    y: Number.isFinite(turf) ? Math.max(foot, turf) - 0.05 : foot - 0.03,
    z: pz,
    s,
    yaw: h01(salt, 5) * Math.PI * 2,
    tint: h01(salt, 6),
  });
}

/**
 * Variant A, the boulder pile (decision 68): two big lower boulders lean together over the mouth; a huge one rests on
 * top of and between them, set back so it overlaps both in depth; the shelter is the dark triangular gap where the
 * three meet. A back boulder closes the pile behind, and 3–4 smaller boulders cluster and trail off at each end.
 */
function pile(x: Ctx, T: number): void {
  const O = ROCK_OUTCROP_3D;
  const { def, floor, dl } = x;
  const D = def.mass.depth * dl;
  const s = def.mass.seed;
  const r = (k: number): number => h01(s, k);
  const lower: Solid[] = [];
  for (const side of [-1, 1] as const) {
    const big = side < 0 === r(1) < 0.5;
    const h = T * (big ? 0.56 + 0.06 * r(2) : 0.48 + 0.06 * r(3));
    const ry = h * 0.56;
    const rx = T * (0.34 + 0.05 * r(4 + side));
    const rz = Math.min(T * 0.34, 0.45 * D);
    lower.push(
      rock(x, true, {
        // Set apart so their rounded inner flanks, not the opening's clamp, draw the gap's sides.
        x: x.m + side * (x.hw * 0.35 + rx),
        y: floor + h - ry,
        z: O.FACE_Z + 0.3 - rz * 0.85,
        rx,
        ry,
        rz,
        lean: side * (0.2 + 0.08 * r(6 + side)),
        salt: s + 11 + side,
        side,
        tone: big ? 1 : 0.86,
        egg: 0.12,
      }),
    );
  }
  // The top boulder rests on both, sunk between them and set back so it overlaps them in depth.
  const ry = T * 0.35;
  const rz = Math.min(T * 0.38, 0.55 * D);
  const top = rock(x, true, {
    x: x.m + (r(9) - 0.5) * 0.5 * x.hw,
    y: floor + T - ry,
    z: O.FACE_Z + O.LIP_OUT - rz * 1.15,
    rx: T * 0.5,
    ry,
    rz,
    lean: (r(10) - 0.5) * 0.35,
    salt: s + 21,
    side: 0,
    tone: 1.08,
    egg: 0.08,
  });
  // A back boulder under the top one's rear, closing the pile.
  const by = T * 0.3;
  rock(x, false, {
    x: x.m + (r(11) - 0.5) * x.hw,
    y: floor + by * 0.9,
    z: top.z - rz * 0.7,
    rx: T * 0.38,
    ry: by,
    rz: Math.min(T * 0.3, 0.35 * D),
    lean: (r(12) - 0.5) * 0.3,
    salt: s + 31,
    side: 0,
    tone: 0.94,
  });
  for (const [i, side] of ([-1, 1] as const).entries()) {
    const core = lower[i] as Solid;
    let at = core.x + side * core.rx * 0.75;
    let size = core.ry * (0.62 + 0.1 * r(13 + i));
    const end = side < 0 ? def.x0 - 1.5 : def.x1 + 1.5;
    for (let j = 0; j < O.TRAIL_MAX; j++) {
      const k = s + 41 + j * 7 + i * 101;
      const ty = size * (0.85 + 0.3 * h01(k, 1));
      const tx = ty * (1.1 + 0.5 * h01(k, 2));
      const cx = at + side * tx * (0.55 + 0.2 * h01(k, 3));
      if ((end - cx) * side < 0.3) break;
      const tz = Math.min(ty * (0.9 + 0.4 * h01(k, 4)), 0.4 * D);
      const sol = rock(x, false, {
        x: cx,
        y: x.footAt(cx) + ty * (0.2 + 0.4 * h01(k, 5)),
        z: O.FACE_Z + 0.3 - tz * (0.8 + 0.2 * h01(k, 6)) - 1.2 * h01(k, 7) * (j % 2),
        rx: tx,
        ry: ty,
        rz: tz,
        lean: (h01(k, 8) - 0.5) * 0.5,
        salt: k,
        side,
        tone: 0.88 + 0.2 * h01(k, 9),
        egg: 0.2 * h01(k, 10) - 0.05,
      });
      tuftsAround(x, sol, 2, k + 500);
      at = cx + side * tx * 0.7;
      size *= 0.62 + 0.12 * h01(k, 11);
    }
    tuftsAround(x, core, 3, s + 700 + i * 31);
    const sx = core.x + side * core.rx * (0.6 + 0.3 * r(15 + i));
    plant(x, 'shrub', sx, Math.min(O.FACE_Z, core.z + core.rz * 0.5), 1.1 + 0.4 * r(17 + i), s + 800 + i);
  }
}

/** The knoll's turf height above the ground at (x, z): highest over the cave, falling to the ends and the back. */
function knollShape(x: Ctx, P: number, zLip: number, D: number): (px: number, pz: number) => number {
  const { def } = x;
  const a = def.x0 - 0.5;
  const b = def.x1 + 0.5;
  const pk = Math.min(0.85, Math.max(0.15, (x.m - a) / (b - a) + (h01(def.mass.seed, 61) - 0.5) * 0.06));
  return (px, pz) => {
    const t = Math.min(1, Math.max(0, (px - a) / (b - a)));
    const along = t < pk ? Math.sin((Math.PI / 2) * (t / pk)) : Math.sin((Math.PI / 2) * ((1 - t) / (1 - pk)));
    const zn = Math.min(1, Math.max(0, (zLip - pz) / D));
    // A rock face only either side of the cave: further out the turf slopes down toward the trail.
    const face = 1 - smoothstep(x.hw + 2.5, x.hw + 7, Math.abs(px - x.m));
    const lip = 0.12 + 0.63 * face;
    const back = zn < 0.3 ? lip + (1 - lip) * Math.sin((Math.PI / 2) * (zn / 0.3)) : 1 - 0.85 * ((zn - 0.3) / 0.7) ** 1.6;
    return P * along ** 0.75 * back;
  };
}

/**
 * Variant D, the cave knoll (decision 68): a smooth turf dome (its front row a fringe draping over the rock), a rock
 * skirt under its front, leaning jambs either side of a tall pointed mouth under a heavy head mass, masses stepping
 * down the hill through the turf, boulder clusters at both sides of the base, and tufts and a few shrubs.
 */
function knoll(x: Ctx, P: number): void {
  const O = ROCK_OUTCROP_3D;
  const { def, floor, gap, detail, dl } = x;
  const D = def.mass.depth * dl;
  const s = def.mass.seed;
  const r = (k: number): number => h01(s, k);
  const zLip = O.FACE_Z - 0.4;
  const shape = knollShape(x, P, zLip, D);
  const a = def.x0 - 0.5;
  const b = def.x1 + 0.5;
  const cols = Math.ceil((b - a) / O.KNOLL_CELL);
  const rows = detail === 'low' ? O.KNOLL_ROWS_LOW : detail === 'medium' ? O.KNOLL_ROWS_MEDIUM : O.KNOLL_ROWS_HIGH;
  const zb = zLip - D;
  const bump = (px: number, pz: number): number => (h01(Math.round(px * 3) * 7 + Math.round(pz * 3), s) - 0.5) * 0.25;
  x.turfAt = (px, pz) => (pz > zLip + 0.05 || pz < zb ? -Infinity : x.footAt(px) + shape(px, pz));
  const p = new Vector3();
  const grid: number[] = [];
  // Row −1 is the fringe: the turf's front edge drapes down and forward over the rock's top.
  for (let j = -1; j <= rows; j++) {
    for (let i = 0; i <= cols; i++) {
      const edge = i === 0 || i === cols || j === rows;
      const px = a + ((b - a) * i) / cols + (edge ? 0 : (h01(s + i * 17 + j, 1) - 0.5) * 0.4 * O.KNOLL_CELL);
      const pz = j < 0 ? zLip + 0.55 : zLip + ((zb - zLip) * j) / rows;
      const sh = shape(px, Math.min(zLip, pz));
      const py = edge ? x.footAt(px) - O.BURY : x.footAt(px) + sh + (j < 0 ? -0.45 : bump(px, pz) * Math.min(1, sh));
      p.set(px, Math.max(py, x.footAt(px) - O.BURY), pz);
      keep(gap, 0, p);
      grid.push(vert(x.o, p, j < 0 ? TAG_FRINGE : TAG_TURF, 1));
      x.piece.push(-1);
    }
  }
  const at = (i: number, j: number): number => grid[(j + 1) * (cols + 1) + i] ?? 0;
  for (let j = -1; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const p00 = at(i, j);
      const p10 = at(i + 1, j);
      const p01 = at(i, j + 1);
      const p11 = at(i + 1, j + 1);
      // Winding: up-facing (the grid runs +x, then −z).
      x.o.idx.push(p00, p10, p11, p00, p11, p01);
    }
  // The rock skirt under the turf's front: from just under the fringe down to the ground, bulging forward.
  const skirt: number[] = [];
  const ROWS = 3;
  for (let j = 0; j <= ROWS; j++)
    for (let i = 0; i <= cols; i++) {
      const px = a + ((b - a) * i) / cols;
      const top = x.footAt(px) + shape(px, zLip) - 0.3;
      const t = j / ROWS;
      const py = top + (x.footAt(px) - O.BURY - top) * t;
      const pz = zLip - 0.1 + Math.sin(Math.PI * t) * (0.45 + 0.4 * h01(s + i * 5 + j, 3));
      p.set(px, py, pz);
      keep(gap, 0, p);
      skirt.push(vert(x.o, p, TAG_ROCK, 0.9));
      x.piece.push(-1);
    }
  const sk = (i: number, j: number): number => skirt[j * (cols + 1) + i] ?? 0;
  for (let j = 0; j < ROWS; j++)
    for (let i = 0; i < cols; i++) x.o.idx.push(sk(i, j), sk(i, j + 1), sk(i + 1, j + 1), sk(i, j), sk(i + 1, j + 1), sk(i + 1, j));

  const cliff = (px: number): number => shape(px, zLip);
  // The jambs, leaning in either side of the mouth, and a third on one side.
  const jambs: Solid[] = [];
  for (const side of [-1, 1] as const) {
    const jh = x.apex * (1.1 + 0.15 * r(3 + side));
    const ry = jh * 0.6;
    const rx = 1.5 + 0.5 * r(5 + side);
    const rz = 1.5 * Math.min(dl, 1.3);
    jambs.push(
      rock(x, true, {
        x: x.m + side * (x.hw * 0.55 + rx * 0.45),
        y: floor + jh - ry,
        z: O.FACE_Z + 0.3 - rz * 0.85,
        rx,
        ry,
        rz,
        lean: side * (0.18 + 0.08 * r(7 + side)),
        salt: s + 81 + side,
        side,
        tone: side < 0 ? 0.96 : 0.9,
        cuts: 4,
        rough: 0.08,
      }),
    );
  }
  const third: -1 | 1 = r(9) < 0.5 ? -1 : 1;
  const tj = jambs[third < 0 ? 0 : 1] as Solid;
  rock(x, false, {
    x: tj.x + third * tj.rx * 0.8,
    y: floor + x.apex * 0.45,
    z: tj.z - 0.4,
    rx: 1.2,
    ry: x.apex * 0.5,
    rz: 1.2,
    lean: third * 0.3,
    salt: s + 85,
    side: third,
    tone: 1.02,
    cuts: 3,
    rough: 0.08,
  });
  // The head: two heavy, rounded masses over the apex, one high and set back, one lower and forward, so the cave's
  // top reads as broken rock (never one lintel); their undersides meet the pointed roof.
  const over = Math.max(1.2, cliff(x.m) - x.apex);
  for (const n of [0, 1]) {
    const side = (n === 0) === r(12) < 0.5 ? -1 : 1;
    const hry = over * (n === 0 ? 0.75 : 0.55) + 0.4;
    rock(x, n === 0, {
      x: x.ax + side * (0.5 + 0.6 * r(10 + n)) * (n === 0 ? 0.6 : 1.4),
      y: floor + x.apex + hry * (n === 0 ? 0.75 : 0.5),
      z: O.FACE_Z + O.LIP_OUT - (n === 0 ? 2.2 : 1.4) * Math.min(dl, 1.3),
      rx: (x.hw + 0.6) * (n === 0 ? 0.95 : 0.7) + 0.5 * r(11 + n),
      ry: hry,
      rz: (n === 0 ? 2 : 1.5) * Math.min(dl, 1.3),
      lean: side * (n === 0 ? 0.15 + 0.2 * r(13) : 0.05 + 0.1 * r(14)),
      salt: s + 101 + n * 7,
      side: 0,
      tone: n === 0 ? 1.06 : 0.97,
      cuts: n === 0 ? 3 : 2,
      rough: 0.1,
    });
  }
  // Masses stepping down the hill either side, breaking through the turf, then boulder clusters at the base.
  for (const [i, side] of ([-1, 1] as const).entries()) {
    const jamb = jambs[i] as Solid;
    let cur = jamb.x + side * jamb.rx * 0.6;
    for (let n = 0; n < 3; n++) {
      const k = s + 91 + n * 11 + i * 211;
      const fx = 1.5 + 0.8 * h01(k, 1);
      const cx = cur + side * fx * 0.8;
      const hc = cliff(cx) * (0.8 + 0.2 * h01(k, 4));
      if (hc < 1) break;
      const fy = Math.max(0.6, hc * 0.55);
      const fz = 1.3 + 0.5 * h01(k, 2);
      const sol = rock(x, false, {
        x: cx,
        y: x.footAt(cx) + hc + 0.25 - fy,
        z: O.FACE_Z + 0.3 - fz * 0.9 - n * 0.3,
        rx: fx,
        ry: fy,
        rz: fz,
        lean: (h01(k, 3) - 0.5) * 0.35,
        salt: k,
        side,
        tone: 0.88 + 0.16 * h01(k, 5),
        cuts: 3,
        rough: 0.1,
      });
      tuftsAround(x, sol, 2, k + 300);
      cur = cx + side * fx * 0.8;
    }
    let bx = jamb.x + side * jamb.rx * 0.9;
    let size = 0.75 + 0.25 * r(13 + i);
    for (let n = 0; n < 4; n++) {
      const k = s + 151 + n * 13 + i * 307;
      const by = size * (0.8 + 0.4 * h01(k, 1));
      const bxr = by * (1.1 + 0.6 * h01(k, 2));
      bx += side * bxr * (0.8 + 0.5 * h01(k, 3));
      const bz = by * (0.8 + 0.4 * h01(k, 4));
      const sol = rock(x, n < 2 ? false : 'small', {
        x: bx,
        y: x.footAt(bx) + by * (0.15 + 0.4 * h01(k, 5)),
        z: O.FACE_Z + 0.3 - bz * 0.9 - (n % 2) * (0.5 + 0.8 * h01(k, 6)),
        rx: bxr,
        ry: by,
        rz: bz,
        lean: (h01(k, 7) - 0.5) * 0.6,
        salt: k,
        side,
        tone: 0.86 + 0.22 * h01(k, 8),
        egg: 0.25 * h01(k, 9) - 0.05,
      });
      tuftsAround(x, sol, 2, k + 400);
      size *= 0.72;
    }
  }
  // Rocks breaking through the turf up the slope either side, half buried (never a bare green sheet).
  for (let n = 0; n < O.SLOPE_ROCKS; n++) {
    const k = s + 701 + n * 29;
    const side = n % 2 ? 1 : -1;
    const px = x.m + side * (x.hw + 2.5 + (b - a) * 0.32 * h01(k, 1));
    const pz = zLip - (0.08 + 0.4 * h01(k, 2)) * D;
    const turf = x.turfAt(px, pz);
    if (!Number.isFinite(turf) || px < a + 1 || px > b - 1) continue;
    const ry = 0.5 + 0.5 * h01(k, 3);
    const sol = rock(x, 'small', {
      x: px,
      y: turf - ry * 0.35,
      z: pz,
      rx: ry * (1.3 + 0.6 * h01(k, 4)),
      ry,
      rz: ry * (1.1 + 0.4 * h01(k, 5)),
      lean: (h01(k, 6) - 0.5) * 0.5,
      salt: k,
      side: 0,
      tone: 0.9 + 0.15 * h01(k, 7),
      cuts: 2,
    });
    tuftsAround(x, sol, 1, k + 50);
  }
  // Tufts up the slope and on top, a few shrubs; tufts either side of the mouth (decision 71: no saplings).
  const tufts = detail === 'low' ? O.TUFTS_LOW : detail === 'medium' ? O.TUFTS_MEDIUM : O.TUFTS_HIGH;
  for (let n = 0; n < tufts / 2; n++) {
    const k = s + 601 + n * 19;
    plant(x, 'tuft', a + (b - a) * h01(k, 1), zLip - (0.05 + 0.6 * h01(k, 2)) * D, 1.6 + h01(k, 3), k);
  }
  const shrubs = detail === 'low' ? O.SHRUBS_LOW : detail === 'medium' ? O.SHRUBS_MEDIUM : O.SHRUBS_HIGH;
  for (let n = 0; n < shrubs; n++) {
    const k = s + 401 + n * 19;
    const px = a + (b - a) * (0.08 + 0.84 * h01(k, 1));
    plant(x, 'shrub', px, zLip - (0.02 + 0.45 * h01(k, 2)) * D, 1 + 0.6 * h01(k, 3), k);
  }
}

/** Hero and other boulders' icosphere subdivisions on tier `detail` (D13: Low simplifies, never redesigns). */
function subsOf(detail: QualityTier): { hero: number; rest: number } {
  const O = ROCK_OUTCROP_3D;
  if (detail === 'low') return { hero: O.HERO_SUB_LOW, rest: O.REST_SUB_LOW };
  return detail === 'medium'
    ? { hero: O.HERO_SUB_MEDIUM, rest: O.REST_SUB_MEDIUM }
    : { hero: O.HERO_SUB_HIGH, rest: O.REST_SUB_HIGH };
}

/**
 * The outcrop of rock clearing `def` on tier `detail`, its foot following the drawn ground (`footAt`), drawn as
 * `formation` (by default the def's own, `rockFormation`) at actor base scale `actorBase` (decision 66).
 */
export function rockOutcropBuild(
  def: RefugeDefOf<'rock'>,
  detail: QualityTier = 'high',
  footAt: (x: number) => number = () => def.waterY,
  formation: RockFormation = rockFormation(def),
  actorBase: number = RENDER3D.ACTOR_SCALE,
): RockBuild {
  const O = ROCK_OUTCROP_3D;
  const floor = crackFloor(def, footAt);
  const lift = rockLift(def, formation, actorBase);
  const H = def.mass.height * lift;
  const s = def.mass.seed;
  const apex =
    formation === 'pile' ? Math.max(mouthHeight(def), O.PILE_GAP_FOX * O.FOX_M * actorBase) : O.KNOLL_GAP_K * H;
  const m = (def.shelter.x0 + def.shelter.x1) / 2;
  const isPile = formation === 'pile';
  // Decision 71: the pile's gap is a little wider (`PILE_GAP_WIDEN`), so a sheltered rabbit's silhouette shows.
  const hw = (def.shelter.x1 - def.shelter.x0) / 2 + O.GAP_PAD + (isPile ? O.PILE_GAP_WIDEN : 0);
  const mid = O.GAP_MID + (isPile ? O.PILE_GAP_MID_ADD : 0);
  const j = (k: number): number => (h01(s, k) - 0.5) * 2 * O.GAP_JITTER;
  // The side's power from its share at half height (GAP_MID ± jitter): 1 − ½^pw = mid.
  const pw = (k: number): number => Math.log(1 - Math.min(0.85, Math.max(0.3, mid + j(k)))) / Math.log(0.5);
  const x: Ctx = {
    o: newOut(),
    def,
    detail,
    footAt,
    floor,
    apex,
    m,
    hw,
    ax: m + (h01(s, 74) - 0.5) * 0.35 * hw,
    pw: [pw(72), pw(76)],
    ph: [h01(s, 73) * Math.PI * 2, h01(s, 77) * Math.PI * 2],
    ...subsOf(detail),
    solids: [],
    piece: [],
    plants: [],
    dl: Math.min(lift, O.DEPTH_LIFT_MAX),
    turfAt: NO_TURF,
    gap: undefined as unknown as Gap,
  };
  x.gap = {
    edge: (side, y) => edgeAt(x, side, (y - floor) / apex),
    roof: (px) => {
      const t = roofShare(x, px < x.ax ? -1 : 1, px);
      return t < 0 ? -Infinity : floor + t * apex;
    },
    apex: floor + apex,
    floor,
    zBack: O.FACE_Z - O.CRACK_DEPTH - 0.3,
    bandY: def.waterY + 1.5,
    bandZ: O.FACE_Z + 0.3,
    lipZ: O.FACE_Z + O.LIP_OUT,
    xMin: def.x0 - 3,
    xMax: def.x1 + 3,
    footAt,
  };
  if (isPile) pile(x, H);
  else knoll(x, H);
  tunnel(x);
  // Tufts flanking the mouth, either side of the worn patch.
  for (const side of [-1, 1] as const)
    for (let n = 0; n < 2; n++)
      plant(x, 'tuft', m + side * (hw + O.WORN_PAD + 0.2 + 0.5 * n), O.FACE_Z + 0.1 - 0.4 * n, 1.8, s + 900 + n + side);
  const most = detail === 'low' ? O.TUFTS_LOW : detail === 'medium' ? O.TUFTS_MEDIUM : O.TUFTS_HIGH;
  let tufts = 0;
  x.plants = x.plants.filter((p) => p.kind !== 'tuft' || ++tufts <= most);

  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(x.o.pos), 3));
  g.setIndex(x.o.idx);
  g.computeVertexNormals();
  shade(x.o, g, {
    pal: {
      side: C_SIDE(),
      shoulder: C_SHOULDER(),
      top: C_TOP(),
      foot: C_FOOT(),
      soil: C_SOIL(),
      moss: C_MOSS(),
      crack: C_CRACK(),
      mouth: C_MOUTH(),
      grass: meadowed(C_GRASS(), 0),
      grassDry: meadowed(C_GRASS_DRY(), 1),
    },
    solids: x.solids,
    piece: x.piece,
    footAt,
    turfAt: x.turfAt,
    mouth: { x: m, y: floor + apex * 0.4, z: O.FACE_Z, rx: hw + 1.2, ry: apex * 0.8, rz: 1.6 },
    salt: s,
  });
  darkenCrack(x, g);
  return { geometry: g, worn: worn(x), veil: veil(x, isPile ? O.PILE_VEIL_SKIP : 0), plants: x.plants, lift };
}

/** The rock's geometry alone (the tests' and the budget's view of `rockOutcropBuild`). */
export function rockOutcropGeometry(
  def: RefugeDefOf<'rock'>,
  detail: QualityTier = 'high',
  footAt: (x: number) => number = () => def.waterY,
  formation: RockFormation = rockFormation(def),
  actorBase: number = RENDER3D.ACTOR_SCALE,
): BufferGeometry {
  const b = rockOutcropBuild(def, detail, footAt, formation, actorBase);
  b.worn.dispose();
  b.veil.dispose();
  return b.geometry;
}

/** The interior's scale at `d` metres in from the face: across (sx) and up (sy). */
function taper(d: number): { sx: number; sy: number } {
  const O = ROCK_OUTCROP_3D;
  const t = Math.max(0, d) / O.CRACK_DEPTH;
  return { sx: 1 - 0.5 * O.TUNNEL_TAPER * t, sy: 1 - O.TUNNEL_TAPER * t };
}

/** The opening's outline at `d` in from the face, from the left foot over the apex to the right foot. */
function ring(x: Ctx, d: number, out: [number, number][]): [number, number][] {
  const { sx, sy } = taper(d);
  out.length = 0;
  const lo = x.floor - 0.08;
  const n = ROCK_OUTCROP_3D.RING_N;
  for (let i = 0; i <= n; i++) out.push([x.m + (edgeAt(x, -1, i / n) - x.m) * sx, lo + (x.floor + (x.apex * i) / n - lo) * sy]);
  for (let i = n - 1; i >= 0; i--) out.push([x.m + (edgeAt(x, 1, i / n) - x.m) * sx, lo + (x.floor + (x.apex * i) / n - lo) * sy]);
  return out;
}

/** The interior: rings of the opening shrinking to a back wall, a stepped floor, and the owlets' side ledges. */
function tunnel(x: Ctx): void {
  const O = ROCK_OUTCROP_3D;
  const o = x.o;
  // The first ring sits behind the boulders' fronts, so their rounded flanks (darkening inward) draw the opening.
  const depths = [0.35, 0.9, 1.5, 2.3, O.CRACK_DEPTH];
  const p = new Vector3();
  const pts: [number, number][] = [];
  const rings: number[][] = [];
  for (const d of depths) {
    const ids: number[] = [];
    for (const [px, py] of ring(x, d, pts)) {
      ids.push(vert(o, p.set(px, py, O.FACE_Z - d), TAG_INSIDE, 1));
      x.piece.push(-1);
    }
    rings.push(ids);
  }
  // Wound so the walls face into the interior (toward the camera's view in).
  for (let r = 0; r < rings.length - 1; r++) {
    const a = rings[r] as number[];
    const b = rings[r + 1] as number[];
    for (let i = 0; i < a.length - 1; i++) {
      const a0 = a[i] ?? 0;
      const a1 = a[i + 1] ?? 0;
      const b0 = b[i] ?? 0;
      const b1 = b[i + 1] ?? 0;
      o.idx.push(a0, b0, b1, a0, b1, a1);
    }
  }
  const back = rings[rings.length - 1] as number[];
  for (let i = 1; i < back.length - 2; i++) o.idx.push(back[0] ?? 0, back[i] ?? 0, back[i + 1] ?? 0);
  // The stepped floor (ledges B and C), each step across the interior's width at its depth.
  const steps = [-0.3, O.LEDGE_B_AT, O.LEDGE_C_AT, O.CRACK_DEPTH];
  const quad = (q: readonly (readonly [number, number, number])[]): void => {
    const i0 = o.pos.length / 3;
    for (const [qx, qy, qz] of q) {
      vert(o, p.set(qx, qy, qz), TAG_INSIDE, 1);
      x.piece.push(-1);
    }
    o.idx.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3);
  };
  const half = (d: number): number => (x.hw - 0.05) * taper(d).sx;
  for (let i = 0; i < 3; i++) {
    const d0 = steps[i] ?? 0;
    const d1 = steps[i + 1] ?? O.CRACK_DEPTH;
    const y = x.floor + crackRise(Math.max(0, d0)) + 0.03;
    quad([
      [x.m - half(d0), y, O.FACE_Z - d0],
      [x.m - half(d1), y, O.FACE_Z - d1],
      [x.m + half(d1), y, O.FACE_Z - d1],
      [x.m + half(d0), y, O.FACE_Z - d0],
    ]);
    if (i > 0) {
      const yl = x.floor + crackRise(Math.max(0, steps[i - 1] ?? 0)) + 0.03;
      quad([
        [x.m - half(d0), yl, O.FACE_Z - d0],
        [x.m - half(d0), y, O.FACE_Z - d0],
        [x.m + half(d0), y, O.FACE_Z - d0],
        [x.m + half(d0), yl, O.FACE_Z - d0],
      ]);
    }
  }
  // The owlets' side ledges, one at each side of the opening.
  const { shelter } = x.def;
  const ly = x.floor + O.SIDE_LEDGE_Y;
  const lz0 = O.FACE_Z + 0.05;
  const lz1 = O.FACE_Z - ROCK_SHELTER_3D.LEDGE_DEPTH - 0.3;
  for (const side of [-1, 1]) {
    const w0 = side < 0 ? shelter.x0 + 0.12 : shelter.x1 - 0.12;
    const w1 = w0 - side * O.SIDE_LEDGE_W;
    quad([
      [w0, ly, lz0],
      [w0, ly, lz1],
      [w1, ly, lz1],
      [w1, ly, lz0],
    ]);
  }
}

/** Rock vertices inside the opening behind the face go to the mouth's dark by `MOUTH_DARK_AT` in, with no self-light. */
function darkenCrack(x: Ctx, g: BufferGeometry): void {
  const O = ROCK_OUTCROP_3D;
  const pos = x.o.pos;
  const col = g.getAttribute('color');
  const em = g.getAttribute('aEm');
  const mouth = C_MOUTH();
  const c = new Color();
  for (let i = 0; i < pos.length / 3; i++) {
    if (x.o.tag[i] === TAG_INSIDE) continue;
    const px = pos[i * 3] ?? 0;
    const py = pos[i * 3 + 1] ?? 0;
    const d = O.FACE_Z - (pos[i * 3 + 2] ?? 0);
    if (d <= 0.05 || py > x.gap.apex + 0.15) continue;
    if (px < x.gap.edge(-1, py) - 0.3 || px > x.gap.edge(1, py) + 0.3) continue;
    c.fromBufferAttribute(col, i).lerp(mouth, smoothstep(0, O.MOUTH_DARK_AT, d));
    col.setXYZ(i, c.r, c.g, c.b);
    em.setXYZW(i, 0, 0, 0, 0);
  }
}

/** The worn dirt patch: an irregular soft-edged oval on the ground in front of the mouth, running into it. */
function worn(x: Ctx): BufferGeometry {
  const O = ROCK_OUTCROP_3D;
  const N = 14;
  const cz = O.FACE_Z + O.WORN_D / 2 - 0.15;
  const rx = x.hw + O.WORN_PAD;
  const rz = O.WORN_D / 2 + 0.15;
  const pos: number[] = [];
  const col: number[] = [];
  const c = new Color().copy(C_SOIL()).multiplyScalar(0.7);
  const put = (px: number, pz: number, alpha: number): void => {
    pos.push(px, x.footAt(px) + 0.03, pz);
    col.push(c.r, c.g, c.b, alpha);
  };
  put(x.m, cz, 0.6);
  for (const [k, alpha] of [
    [0.6, 0.35],
    [1, 0],
  ] as const)
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      const j = 0.8 + 0.35 * h01(x.def.mass.seed + i, k === 1 ? 81 : 82);
      put(x.m + Math.cos(a) * rx * k * j, cz + Math.sin(a) * rz * k * j, alpha);
    }
  const idx: number[] = [];
  for (let i = 0; i < N; i++) {
    const a = 1 + i;
    const b = 1 + ((i + 1) % N);
    idx.push(0, b, a, a, b, b + N, a, b + N, a + N);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('color', new BufferAttribute(new Float32Array(col), 4));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Dark veils across the interior at `VEIL_AT` (less the first `skip`): fans of the opening's outline there. */
function veil(x: Ctx, skip: number): BufferGeometry {
  const O = ROCK_OUTCROP_3D;
  const pos: number[] = [];
  const idx: number[] = [];
  const pts: [number, number][] = [];
  for (const d of O.VEIL_AT.slice(skip)) {
    const i0 = pos.length / 3;
    const { sy } = taper(d);
    pos.push(x.m, x.floor + x.apex * 0.35 * sy, O.FACE_Z - d);
    const ring0 = ring(x, d, pts);
    for (const [px, py] of ring0) pos.push(px, py, O.FACE_Z - d);
    for (let i = 1; i <= ring0.length; i++) idx.push(i0, i0 + (i === ring0.length ? 1 : i + 1), i0 + i);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
