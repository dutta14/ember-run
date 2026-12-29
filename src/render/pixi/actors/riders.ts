import type { Graphics } from 'pixi.js';
import { OWLET } from '../../../config/rules/animals';
import type { Rabbit } from '../../../sim/followers';
import type { Camera } from '../camera';
import { parentOwl, SPECIES_PAINTERS, type DrawPose } from '../speciesDraw';
import type { ViewFlags } from '../terrainView';
import { PALETTE } from '../../../config/look/palette';
import { RIDERS_2D, RIDER_POSES_2D } from '../../../config/look/pixi/actors';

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
    g.arc(cx, cy, 0.5 * cam.ppm, Math.PI * RIDER_POSES_2D.callArcs.arcStartAngle, Math.PI * RIDER_POSES_2D.callArcs.arcEndAngle).stroke({ width: 2, color: PALETTE.FIXED.sweep, alpha: RIDER_POSES_2D.callArcs.alpha });
    return 0;
  }
  const age = (simTime + RIDERS_2D.CALL_OPEN_S) % 1.2;
  for (let i = 0; i < 2; i++) {
    const k = (age - RIDERS_2D.CALL_OPEN_S - RIDER_POSES_2D.callArcs.k * i) / RIDER_POSES_2D.callArcs.k2;
    if (k < 0 || k >= 1) continue;
    const e = 1 - (1 - k) * (1 - k) * (1 - k);
    const r = (RIDER_POSES_2D.callArcs.r + RIDER_POSES_2D.callArcs.r2 * e) * cam.ppm;
    g.arc(cx, cy, r, Math.PI * RIDER_POSES_2D.callArcs.arcStartAngle2, Math.PI * RIDER_POSES_2D.callArcs.arcEndAngle2).stroke({ width: 2, color: PALETTE.FIXED.sweep, alpha: RIDER_POSES_2D.callArcs.alpha2 * (1 - k) });
  }
  const o = (age - RIDERS_2D.CALL_OPEN_S) / RIDER_POSES_2D.callArcs.o;
  return o > 0 && o < 1 ? Math.sin(o * Math.PI) : 0;
}

/** An animal riding on the fox's back (A3). `idx` counts the riders already drawn. */
export function drawCarried(g: Graphics, cam: Camera, pose: DrawPose, r: Rabbit, x: number, y: number, S: number, idx: number, outlineA: number): void {
  // Upright on the fox's shoulders, clear above its back line (spec O2).
  setPose(pose, x + (RIDER_POSES_2D.drawCarried.setPoseX - RIDER_POSES_2D.drawCarried.setPoseX2 * idx) * S, y + 0.5 * S, S * (RIDER_POSES_2D.drawCarried.setPoseS - RIDER_POSES_2D.drawCarried.setPoseS2 * idx), 1, 0, 1, outlineA, 1, 0, 0);
  SPECIES_PAINTERS[r.kind](g, cam, pose);
}

/** A2: the parent owl drops in at (ox, oy), and both rise away and fade (neutral). `t` is seconds since the fetch. */
export function drawFetched(g: Graphics, cam: Camera, pose: DrawPose, r: Rabbit, ox: number, oy: number, t: number, S: number, outlineA: number, flags: ViewFlags): void {
  const k = t / OWLET.SWOOP_S;
  const rise = flags.reducedMotion ? 0 : Math.max(0, k - RIDER_POSES_2D.drawFetched.riseMaxValues) * RIDER_POSES_2D.drawFetched.rise;
  const fade = k < RIDER_POSES_2D.drawFetched.fade ? 1 : (1 - k) / RIDER_POSES_2D.drawFetched.fade2;
  // Reduced motion: the parent fades in beside the chick (never shrinks or flies), spec P3.
  const pa = flags.reducedMotion ? Math.min(1, t / RIDER_POSES_2D.drawFetched.paMinValues) * fade : fade;
  const descend = flags.reducedMotion ? RIDER_POSES_2D.drawFetched.descend : Math.max(0, 1 - k / RIDER_POSES_2D.drawFetched.descendMaxValues) * RIDER_POSES_2D.drawFetched.descend2 + RIDER_POSES_2D.drawFetched.descend3;
  const flap = flags.reducedMotion ? RIDER_POSES_2D.drawFetched.flap : RIDER_POSES_2D.drawFetched.flap2 * Math.sin(t * Math.PI * 2 * RIDER_POSES_2D.drawFetched.flapSinX);
  parentOwl(g, cam, ox + rise * RIDER_POSES_2D.drawFetched.parentOwlX + (flags.reducedMotion ? RIDER_POSES_2D.drawFetched.parentOwlX2 * S : 0), oy + descend + rise, S, pa, flap);
  setPose(pose, ox + rise * RIDER_POSES_2D.drawFetched.setPoseX, oy + rise, S, 1, 0, fade, outlineA, 1, 0, 0);
  SPECIES_PAINTERS[r.kind](g, cam, pose);
}
