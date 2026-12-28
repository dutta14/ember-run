import type { Graphics } from 'pixi.js';
import { OWLET } from '../../../config/rules/animals';
import type { Rabbit } from '../../../sim/followers';
import type { Camera } from '../camera';
import { parentOwl, SPECIES_PAINTERS, type DrawPose } from '../speciesDraw';
import type { ViewFlags } from '../terrainView';
import { PALETTE } from '../../../config/look/palette';

/** Pre-call lean before the beak opens (s), as the 3D owlet's CALL_OPEN_S. */
export const CALL_OPEN_S = 0.15;

export const createDrawPose = (): DrawPose => ({ x: 0, y: 0, S: 1, f: 1, ear: 0, a: 1, outlineA: 0, sq: 1, phase: 0, fold: 0, call: 0 });

/** Fill a reused pose (beak closed). */
export function setPose(p: DrawPose, x: number, y: number, S: number, f: number, ear: number, a: number, outlineA: number, sq: number, phase: number, fold: number): void {
  p.x = x;
  p.y = y;
  p.S = S;
  p.f = f;
  p.ear = ear;
  p.a = a;
  p.outlineA = outlineA;
  p.sq = sq;
  p.phase = phase;
  p.fold = fold;
  p.call = 0;
}

/**
 * A calling animal (spec O6): two half-arcs rising every 1.2 s (static in reduced motion). Returns the
 * beak opening 0..1. Sim-timed so the beak opens on the audio call (feel.ts, every OWLET.CALL_EVERY_S).
 */
export function callArcs(g: Graphics, cam: Camera, x: number, y: number, simTime: number, flags: ViewFlags): number {
  const cx = cam.sx(x);
  const cy = cam.sy(y);
  if (flags.reducedMotion) {
    g.arc(cx, cy, 0.5 * cam.ppm, Math.PI * 1.15, Math.PI * 1.85).stroke({ width: 2, color: PALETTE.FIXED.sweep, alpha: 0.55 });
    return 0;
  }
  const age = (simTime + CALL_OPEN_S) % 1.2;
  for (let i = 0; i < 2; i++) {
    const k = (age - CALL_OPEN_S - 0.15 * i) / 0.9;
    if (k < 0 || k >= 1) continue;
    const e = 1 - (1 - k) * (1 - k) * (1 - k);
    const r = (0.25 + 0.85 * e) * cam.ppm;
    g.arc(cx, cy, r, Math.PI * 1.15, Math.PI * 1.85).stroke({ width: 2, color: PALETTE.FIXED.sweep, alpha: 0.7 * (1 - k) });
  }
  const o = (age - CALL_OPEN_S) / 0.3;
  return o > 0 && o < 1 ? Math.sin(o * Math.PI) : 0;
}

/** An animal riding on the fox's back (A3). `idx` counts the riders already drawn. */
export function drawCarried(g: Graphics, cam: Camera, pose: DrawPose, r: Rabbit, x: number, y: number, S: number, idx: number, outlineA: number): void {
  // Upright on the fox's shoulders, clear above its back line (spec O2).
  setPose(pose, x + (0.1 - 0.16 * idx) * S, y + 0.5 * S, S * (1.15 - 0.1 * idx), 1, 0, 1, outlineA, 1, 0, 0);
  SPECIES_PAINTERS[r.kind](g, cam, pose);
}

/** A2: the parent owl drops in at (ox, oy), and both rise away and fade (neutral). `t` is seconds since the fetch. */
export function drawFetched(g: Graphics, cam: Camera, pose: DrawPose, r: Rabbit, ox: number, oy: number, t: number, S: number, outlineA: number, flags: ViewFlags): void {
  const k = t / OWLET.SWOOP_S;
  const rise = flags.reducedMotion ? 0 : Math.max(0, k - 0.4) * 6;
  const fade = k < 0.7 ? 1 : (1 - k) / 0.3;
  // Reduced motion: the parent fades in beside the chick (never shrinks or flies), spec P3.
  const pa = flags.reducedMotion ? Math.min(1, t / 0.3) * fade : fade;
  const descend = flags.reducedMotion ? 0.05 : Math.max(0, 1 - k / 0.4) * 4 + 0.35;
  const flap = flags.reducedMotion ? 0.6 : 0.7 * Math.sin(t * Math.PI * 2 * 3.5);
  parentOwl(g, cam, ox + rise * 0.6 + (flags.reducedMotion ? 0.35 * S : 0), oy + descend + rise, S, pa, flap);
  setPose(pose, ox + rise * 0.6, oy + rise, S, 1, 0, fade, outlineA, 1, 0, 0);
  SPECIES_PAINTERS[r.kind](g, cam, pose);
}
