import type { Graphics } from 'pixi.js';
import type { Species } from '../../sim/species';
import type { Camera } from './camera';
import { PALETTE } from '../../config/look/palette';
import { SPECIES_DRAW_2D, RABBIT_EARS_2D } from '../../config/look/pixi/actors';

/** Where and how to draw one animal this frame (S = rabbit scale; `f` = facing ±1). */
export interface DrawPose {
  x: number;
  y: number;
  S: number;
  f: number;
  ear: number;
  a: number;
  outlineA: number;
  sq: number;
  /** Gait phase (rad), for legs. */
  phase: number;
  /** 0 standing … 1 lying down (refuge). */
  fold: number;
  /** Calling: 0 beak shut … 1 open (owlet, spec O6). */
  call: number;
}

type SpeciesPainter = (g: Graphics, cam: Camera, p: DrawPose) => void;

/** The M1–M3.7 rabbit, unchanged. */
function rabbit(g: Graphics, cam: Camera, p: DrawPose): void {
  const { x, y, S, f, ear, a, outlineA, sq } = p;
  const P = cam.ppm * S;
  const kx = 1 / Math.sqrt(sq);
  const ky = sq;
  const X = (mx: number): number => cam.sx(x + mx * S * f * kx);
  const Y = (my: number): number => cam.sy(y + my * S * ky);
  const ears = (fill: boolean): void => {
    for (const [bx, tilt] of [
      [0.09, RABBIT_EARS_2D.nearTilt],
      [0.14, RABBIT_EARS_2D.farTilt],
    ] as const) {
      const t = (tilt + ear) * f;
      const h = 0.2;
      const tipX = bx * f * kx - Math.sin(t) * h;
      const tipY = 0.27 * ky + Math.cos(t) * h * ky;
      const cx = (bx * f * kx + tipX) / 2;
      const cy = (0.27 * ky + tipY) / 2;
      const ex = cam.sx(x + cx * S);
      const ey = cam.sy(y + cy * S);
      g.ellipse(ex, ey, 0.032 * P, 0.11 * P * ky);
      if (fill) {
        g.fill({ color: PALETTE.FIXED.rabbit, alpha: a });
        g.ellipse(ex, ey, 0.014 * P, 0.075 * P * ky).fill({ color: PALETTE.FIXED.rabbitEar, alpha: a });
      }
    }
  };
  // Outline pass first (drawn slightly larger) so the rabbit pops against any ground.
  if (outlineA > 0.01) {
    const o = Math.max(1.2, 0.012 * P);
    g.ellipse(X(0), Y(0.13), 0.17 * P * kx + o, 0.1 * P * ky + o);
    g.circle(X(0.14), Y(0.22), 0.09 * P + o);
    g.circle(X(-0.17), Y(0.16), 0.055 * P + o);
    g.fill({ color: PALETTE.FIXED.ink, alpha: outlineA * a });
    ears(false);
    g.stroke({ width: o * 2, color: PALETTE.FIXED.ink, alpha: outlineA * a });
  }
  ears(true);
  g.ellipse(X(0), Y(0.13), 0.17 * P * kx, 0.1 * P * ky);
  g.circle(X(0.14), Y(0.22), 0.09 * P);
  g.fill({ color: PALETTE.FIXED.rabbit, alpha: a });
  g.ellipse(X(0.05), Y(0.08), 0.09 * P * kx, 0.045 * P * ky).fill({ color: PALETTE.FIXED.rabbitBelly, alpha: a });
  g.circle(X(-0.17), Y(0.16), 0.055 * P).fill({ color: PALETTE.FIXED.rabbitTail, alpha: a });
  g.circle(X(0.18), Y(0.24), Math.max(1.2, 0.018 * P)).fill({ color: PALETTE.FIXED.ink, alpha: a });
  g.circle(X(0.225), Y(0.2), Math.max(1, 0.012 * P)).fill({ color: PALETTE.FIXED.rabbitEar, alpha: a });
}

/** Deer leg pivots (fore near, fore far, hind near, hind far); diagonal pairs (0 & 3, 1 & 2) move together. */
const DEER_LEGS = [
  { hx: 0.25, fore: true, far: false, off: 0 },
  { hx: 0.21, fore: true, far: true, off: Math.PI },
  { hx: -0.25, fore: false, far: false, off: Math.PI },
  { hx: -0.29, fore: false, far: true, off: 0 },
] as const;

/**
 * Design spec §8, owner M4 v2: a curved doe silhouette (deep chest, tucked waist, rounded haunch), a tapered
 * neck and head with ears, and jointed legs (forearm + cannon; the hind hock bends backward) on a trot cycle.
 */
function deer(g: Graphics, cam: Camera, p: DrawPose): void {
  const { x, f, a, outlineA } = p;
  const S = p.S * 1.1;
  const y = p.y - 0.25 * p.fold * S;
  const P = cam.ppm * S;
  const X = (mx: number): number => cam.sx(x + mx * S * f);
  const Y = (my: number): number => cam.sy(y + my * S);
  const stand = 1 - p.fold;
  const o = outlineA > 0.01 ? Math.max(1, 0.012 * P) : 0;

  const leg = (l: (typeof DEER_LEGS)[number], color: number, alpha: number, grow: number): void => {
    const ph = p.phase + l.off;
    const lift = Math.max(0, Math.cos(ph)) * stand;
    const swing = Math.sin(ph) * 0.38 * stand;
    const t1 = (l.fore ? swing : -SPECIES_DRAW_2D.DEER_HOCK + swing) * stand + 1.35 * p.fold;
    const t2 = (l.fore ? -1.0 * lift : SPECIES_DRAW_2D.DEER_HOCK + 0.7 * lift) * stand - 2.7 * p.fold;
    const kx = l.hx + Math.sin(t1) * SPECIES_DRAW_2D.DEER_UPPER;
    const ky = 0.48 - Math.cos(t1) * SPECIES_DRAW_2D.DEER_UPPER;
    const fx = kx + Math.sin(t1 + t2) * SPECIES_DRAW_2D.DEER_CANNON;
    const fy = ky - Math.cos(t1 + t2) * SPECIES_DRAW_2D.DEER_CANNON;
    g.moveTo(X(l.hx), Y(0.5)).lineTo(X(kx), Y(ky)).stroke({ width: 0.06 * P + grow, color, alpha, cap: 'round' });
    g.moveTo(X(kx), Y(ky)).lineTo(X(fx), Y(fy)).stroke({ width: 0.032 * P + grow, color, alpha, cap: 'round' });
    const hx = fx + Math.sin(t1 + t2) * 0.035;
    const hy = fy - Math.cos(t1 + t2) * 0.035;
    g.moveTo(X(fx), Y(fy)).lineTo(X(hx), Y(hy)).stroke({ width: 0.04 * P + grow, color: grow > 0 ? color : PALETTE.FIXED.foxDark, alpha, cap: 'round' });
  };

  const body = (): void => {
    g.moveTo(X(0.27), Y(0.67));
    g.bezierCurveTo(X(0.08), Y(0.63), X(-0.2), Y(0.67), X(-0.38), Y(0.63));
    g.quadraticCurveTo(X(-0.48), Y(0.56), X(-0.39), Y(0.44));
    g.quadraticCurveTo(X(-0.26), Y(0.37), X(-0.1), Y(0.43));
    g.quadraticCurveTo(X(0.12), Y(0.37), X(0.3), Y(0.42));
    g.quadraticCurveTo(X(0.43), Y(0.48), X(0.38), Y(0.6));
    g.closePath();
  };

  const ear = p.ear * 0.25;
  const head = (): void => {
    // Tapered neck rising ~55° from the shoulders into the head and muzzle.
    g.poly([X(0.24), Y(0.62), X(0.4), Y(0.5), X(0.53), Y(0.8), X(0.43), Y(0.87)]);
    g.poly([X(0.42), Y(0.88), X(0.51), Y(0.91), X(0.64), Y(0.8), X(0.63), Y(0.76), X(0.5), Y(0.77)]);
    for (const k of [0, 1]) {
      const bx = 0.45 - k * 0.03;
      g.poly([X(bx), Y(0.89), X(bx - 0.1 + ear), Y(1.02 + ear * 0.2), X(bx + 0.03), Y(0.91)]);
    }
  };

  if (o > 0) {
    for (const l of DEER_LEGS) leg(l, PALETTE.FIXED.ink, outlineA * a, 2 * o);
    body();
    head();
    g.fill({ color: PALETTE.FIXED.ink, alpha: outlineA * a }).stroke({ width: 2 * o, color: PALETTE.FIXED.ink, alpha: outlineA * a, join: 'round' });
  }
  const shade = 0x9a7a56;
  for (const l of DEER_LEGS) if (l.far) leg(l, shade, a, 0);
  body();
  head();
  g.fill({ color: PALETTE.FIXED.deerCoat, alpha: a });
  g.moveTo(X(0.27), Y(0.67)).bezierCurveTo(X(0.08), Y(0.63), X(-0.2), Y(0.67), X(-0.38), Y(0.63)).stroke({ width: 0.04 * P, color: shade, alpha: a });
  for (const l of DEER_LEGS) if (!l.far) leg(l, PALETTE.FIXED.deerCoat, a, 0);
  g.ellipse(X(0.05), Y(0.43), 0.22 * P, 0.045 * P).fill({ color: PALETTE.FIXED.rabbitBelly, alpha: a });
  g.ellipse(X(0.42), Y(0.66), 0.035 * P, 0.07 * P).fill({ color: PALETTE.FIXED.rabbitBelly, alpha: a });
  g.ellipse(X(-0.41), Y(0.55), 0.05 * P, 0.07 * P).fill({ color: PALETTE.FIXED.rabbitTail, alpha: a });
  g.ellipse(X(-0.43), Y(0.64), 0.025 * P, 0.05 * P).fill({ color: shade, alpha: a });
  g.circle(X(0.635), Y(0.785), Math.max(1.2, 0.025 * P)).fill({ color: PALETTE.FIXED.ink, alpha: a });
  g.circle(X(0.5), Y(0.84), Math.max(1.2, 0.016 * P)).fill({ color: PALETTE.FIXED.ink, alpha: a });
}

/**
 * Spec O1–O6 in 2D: an upright downy egg (pale belly, buff flanks, darker crown, mottled), folded wing,
 * a wide head with a pale facial disc ringed dark, big dark eyes with catchlights, a hooked beak whose
 * lower half opens on a call, two soft ear tufts and grey feet.
 */
function owlet(g: Graphics, cam: Camera, p: DrawPose): void {
  const { x, y, S, f, a, outlineA, sq } = p;
  const k = S * 0.75;
  const P = cam.ppm * k;
  const X = (mx: number): number => cam.sx(x + mx * k * f);
  const Y = (my: number): number => cam.sy(y + my * k * sq);
  if (outlineA > 0.01) {
    const o = Math.max(1.2, 0.012 * P);
    g.ellipse(X(0), Y(0.1), 0.09 * P + o, 0.1 * P * sq + o).fill({ color: PALETTE.FIXED.ink, alpha: outlineA * a });
    g.ellipse(X(0.01), Y(0.215), 0.085 * P + o, 0.065 * P * sq + o).fill({ color: PALETTE.FIXED.ink, alpha: outlineA * a });
  }
  for (const s of [-1, 1] as const) {
    g.poly([X(0.04 * s - 0.005), Y(0.26), X(0.055 * s - 0.01), Y(0.31), X(0.07 * s - 0.005), Y(0.26)]).fill({ color: 0x8a7a66, alpha: a });
    g.ellipse(X(0.03 + 0.02 * s), Y(0.008), 0.02 * P, 0.008 * P).fill({ color: 0x7a7068, alpha: a });
  }
  g.ellipse(X(0), Y(0.1), 0.09 * P, 0.1 * P * sq).fill({ color: 0xb8a990, alpha: a });
  g.ellipse(X(0.03), Y(0.085), 0.06 * P, 0.075 * P * sq).fill({ color: 0xd8ccb8, alpha: a });
  for (let i = 0; i < 6; i++) g.circle(X(0.02 + 0.03 * Math.sin(i * 2.4)), Y(0.05 + 0.017 * i), Math.max(0.6, 0.008 * P)).fill({ color: 0x8a7a66, alpha: a * 0.55 });
  g.ellipse(X(-0.035), Y(0.11), 0.045 * P, 0.065 * P * sq).fill({ color: 0x8a7a66, alpha: a });
  g.ellipse(X(0.01), Y(0.215), 0.085 * P, 0.065 * P * sq).fill({ color: 0xa08f78, alpha: a });
  g.ellipse(X(-0.01), Y(0.245), 0.07 * P, 0.035 * P * sq).fill({ color: 0x8a7a66, alpha: a });
  g.ellipse(X(0.045), Y(0.205), 0.05 * P, 0.052 * P * sq).fill({ color: 0x6a5242, alpha: a });
  g.ellipse(X(0.048), Y(0.205), 0.042 * P, 0.045 * P * sq).fill({ color: 0xf4ecdf, alpha: a });
  for (const ex of [0.03, 0.068]) {
    g.circle(X(ex), Y(0.215), Math.max(1.4, 0.017 * P)).fill({ color: 0x120c08, alpha: a });
    g.circle(X(ex + 0.006), Y(0.222), Math.max(0.6, 0.005 * P)).fill({ color: 0xfff8ec, alpha: a });
  }
  const open = 0.03 * p.call;
  g.poly([X(0.044), Y(0.195), X(0.058), Y(0.195), X(0.05), Y(0.165)]).fill({ color: 0x4a423c, alpha: a });
  if (open > 0.002) g.poly([X(0.044), Y(0.185 - open), X(0.056), Y(0.185 - open), X(0.05), Y(0.17 - open)]).fill({ color: 0x5c544c, alpha: a });
}

/** The one place the Pixi renderer maps a species to its drawing (architecture: rules tables). */
export const SPECIES_PAINTERS: Readonly<Record<Species, SpeciesPainter>> = { rabbit, deer, owlet };

/**
 * The parent owl (spec P1–P3): barred brown body, pale disc, and two wings whose stroke follows `flap`
 * (rad, + up): an arm and a fingered hand of five primaries. Decorative only; `a` fades it.
 */
export function parentOwl(g: Graphics, cam: Camera, x: number, y: number, S: number, a: number, flap = 0): void {
  const P = cam.ppm * S * 1.6;
  const X = (mx: number): number => cam.sx(x + mx * S * 1.6);
  const Y = (my: number): number => cam.sy(y + my * S * 1.6);
  for (const s of [-1, 1] as const) {
    const ang = flap * 0.9;
    const ex = 0.17 * Math.cos(ang);
    const ey = 0.17 * Math.sin(ang);
    const wx = s * ex;
    g.poly([X(0.01 * s), Y(0.16), X(wx), Y(0.14 + ey), X(wx * 0.9), Y(0.1 + ey * 0.9), X(0.02 * s), Y(0.1)]).fill({ color: PALETTE.FIXED.owlBack, alpha: a });
    for (let i = 0; i < 5; i++) {
      const fa = ang + (0.25 - i * 0.12) + 0.55 * flap * 0.3;
      g.moveTo(X(wx), Y(0.12 + ey))
        .lineTo(X(wx + s * 0.13 * Math.cos(fa)), Y(0.12 + ey + 0.13 * Math.sin(fa)))
        .stroke({ width: Math.max(1, 0.022 * P), color: i % 2 ? 0x4a3a2c : PALETTE.FIXED.owlBack, alpha: a, cap: 'round' });
    }
  }
  g.ellipse(X(0), Y(0.1), 0.08 * P, 0.11 * P).fill({ color: PALETTE.FIXED.owlBack, alpha: a });
  for (let i = 0; i < 4; i++) g.rect(X(-0.05), Y(0.03 + 0.03 * i), 0.1 * P, Math.max(1, 0.008 * P)).fill({ color: 0x4a3a2c, alpha: a * 0.6 });
  g.ellipse(X(0.035), Y(0.17), 0.045 * P, 0.045 * P).fill({ color: 0xf4ecdf, alpha: a });
  g.circle(X(0.04), Y(0.175), Math.max(1.2, 0.012 * P)).fill({ color: 0x120c08, alpha: a });
}
