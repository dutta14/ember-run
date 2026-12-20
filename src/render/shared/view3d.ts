import { ART, RENDER, RENDER3D } from '../../config';
import type { FoxState } from '../../sim/fox';
import type { Terrain } from '../../sim/terrain';

/**
 * Pure 3D-view maths shared by the Three.js renderer and its tests (no three imports):
 * dolly distance that reproduces the 2D framing, fire-light clustering and the fox gait.
 */

const DEG = Math.PI / 180;

/** World metres the 2D camera shows across the viewport at `zoom`. */
export function visibleWidth2d(viewW: number, basePpm: number, zoom: number): number {
  return viewW / (basePpm * zoom);
}

/** Width (m) of the plane facing the camera at distance `d` for a vertical FOV and aspect. */
export function visibleWidthAt(d: number, aspect: number, fovDeg: number = RENDER3D.FOV): number {
  return 2 * d * Math.tan((fovDeg * DEG) / 2) * aspect;
}

/** Camera distance whose view shows `widthM` metres across at the target. */
export function dollyDistance(widthM: number, aspect: number, fovDeg: number = RENDER3D.FOV): number {
  return widthM / (2 * Math.tan((fovDeg * DEG) / 2) * Math.max(1e-3, aspect));
}

/** 2D pixels-per-metre at zoom 1 for a viewport height (same rule as the Pixi camera). */
export function basePpmFor(viewH: number): number {
  const ui = Math.min(RENDER.SCALE_MAX, Math.max(RENDER.SCALE_MIN, viewH / RENDER.BASE_VIEW_H));
  return RENDER.BASE_PX_PER_M * ui;
}

export interface ZoomRange {
  calm: number;
  /** Smallest zoom allowed (widest view). */
  min: number;
}

/**
 * Calm and minimum zoom for the 3D view. Desktop keeps the 2D calm zoom; small (phone
 * landscape) viewports show `CALM_W_SMALL` metres calm and never more than `MAX_W_SMALL`.
 */
export function zoomRange3d(viewW: number, viewH: number, desktopCalm: number, minZoom: number, out: ZoomRange = { calm: 1, min: 1 }): ZoomRange {
  const ppm = basePpmFor(viewH);
  if (viewH < RENDER.SMALL_VIEW_H) {
    out.calm = viewW / (ppm * RENDER3D.CALM_W_SMALL);
    out.min = Math.min(out.calm, viewW / (ppm * RENDER3D.MAX_W_SMALL));
  } else {
    out.calm = desktopCalm;
    out.min = minZoom;
  }
  return out;
}

// ───────────────────────────── nearness ─────────────────────────────

/**
 * 3D fire-nearness from the fox–front gap (m). Steeper than the 2D `1 − gap/90` so the
 * 3D forest stays cool teal/green until the fire is close (barely warm at 30 m, full
 * amber by ~10 m, fully "near" at the front). Depth already sells distance in 3D.
 */
export function nearness3d(gap: number): number {
  const t = Math.min(1, Math.max(0, (RENDER3D.NEAR_FAR_M - gap) / (RENDER3D.NEAR_FAR_M - RENDER3D.NEAR_FULL_M)));
  return Math.pow(t, RENDER3D.NEAR_POW);
}

// ───────────────────────────── actor outlines ─────────────────────────────

const smooth01 = (e0: number, e1: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

/**
 * Opacity (0..1) of the warm-white outline halo for smoothed fire nearness `n` (M3.6 owner bug):
 * exactly 0 in calm (fire ART.HALO.rampM[0] m or more behind) and ramps smoothly to 1 by rampM[1] m,
 * so the fire moods keep the ≥ 3:1 boundary while a calm meadow never shows a halo.
 */
export function haloAlpha(n: number): number {
  return smooth01(nearness3d(ART.HALO.rampM[0]), nearness3d(ART.HALO.rampM[1]), n);
}

/**
 * The dark inner line: 0 = thin, soft calm line → 1 = full fire-mood width and ink colour (lerp factor for
 * ART.OUTLINE). Reaches 1 where the halo does.
 */
export function outlineK(n: number): number {
  return smooth01(0, nearness3d(ART.HALO.rampM[1]), n);
}

// ───────────────────────────── fire lights ─────────────────────────────

export interface LightSlot {
  /** Score-weighted centre of the bin (m). */
  x: number;
  score: number;
}

/**
 * Pick up to `max` fire lights: bin columns into `binM`-metre bins, sum `score(col)`
 * per bin, keep the strongest bins and place each light at its score-weighted centre.
 * Writes into `out` (reused) and returns the count. Bins are visited left → right and
 * ties keep the earlier bin, so the result is stable frame to frame.
 */
export function clusterFireLights(minCol: number, maxCol: number, score: (col: number) => number, binM: number, max: number, out: LightSlot[]): number {
  let n = 0;
  if (max <= 0 || maxCol < minCol) return 0;
  const b0 = Math.floor(minCol / binM);
  const b1 = Math.floor(maxCol / binM);
  for (let b = b0; b <= b1; b++) {
    const lo = Math.max(minCol, b * binM);
    const hi = Math.min(maxCol, b * binM + binM - 1);
    let sum = 0;
    let wx = 0;
    for (let c = lo; c <= hi; c++) {
      const s = score(c);
      if (s <= 0) continue;
      sum += s;
      wx += s * (c + 0.5);
    }
    if (sum <= 0) continue;
    // Insert into the top-`max` list (sorted by score, descending).
    let i = n < max ? n : max - 1;
    if (n >= max && (out[i]?.score ?? 0) >= sum) continue;
    while (i > 0 && (out[i - 1]?.score ?? 0) < sum) {
      const prev = out[i - 1];
      const cur = out[i] ?? (out[i] = { x: 0, score: 0 });
      if (prev) {
        cur.x = prev.x;
        cur.score = prev.score;
      }
      i--;
    }
    const slot = out[i] ?? (out[i] = { x: 0, score: 0 });
    slot.x = wx / sum;
    slot.score = sum;
    if (n < max) n++;
  }
  return n;
}

// ───────────────────────────── fox gait ─────────────────────────────

/** Gallop cycles per second at horizontal speed `vx` (m/s). */
export function gaitHz(vx: number): number {
  return Math.min(4.2, Math.max(1.1, 1.1 + 0.28 * Math.abs(vx)));
}

/** Leg swing amplitude (radians): 18° at a walk up to 38° at a full run. */
export function legAmplitude(vx: number): number {
  const k = Math.min(1, Math.max(0, (Math.abs(vx) - 2) / 4));
  return (18 + 20 * k) * DEG;
}

/** Tail rest angle (radians, negative = drooping): −12° standing, level from 6 m/s. */
export function tailDroop(vx: number): number {
  return -12 * DEG * Math.max(0, 1 - Math.abs(vx) / 6);
}

export interface SpringState {
  value: number;
  vel: number;
}

/**
 * Damped spring step towards `target` (semi-implicit Euler, sub-stepped for stability).
 * `k` stiffness (1/s²), `zeta` damping ratio.
 */
export function springStep(s: SpringState, target: number, k: number, zeta: number, dt: number): number {
  const steps = Math.max(1, Math.ceil(dt / (1 / 120)));
  const h = dt / steps;
  const c = 2 * zeta * Math.sqrt(k);
  for (let i = 0; i < steps; i++) {
    s.vel += (k * (target - s.value) - c * s.vel) * h;
    s.value += s.vel * h;
  }
  return s.value;
}

// ───────────────────────────── poses ─────────────────────────────

export interface FoxPose {
  x: number;
  y: number;
  vx: number;
  vy: number;
  grounded: boolean;
  dashing: boolean;
  soakT: number;
  inWater: boolean;
  /** 0..1 progress of the run-over leap-out, or −1. */
  leaveT: number;
  facing: 1 | -1;
  slope: number;
}

export function createFoxPose(): FoxPose {
  return { x: 0, y: 0, vx: 0, vy: 0, grounded: true, dashing: false, soakT: 0, inWater: false, leaveT: -1, facing: 1, slope: 0 };
}

/** Interpolated fox pose for rendering (same as the 2D renderer's). */
export function foxPose(f: FoxState, alpha: number, terrain: Terrain, out: FoxPose): FoxPose {
  out.x = f.prevX + (f.x - f.prevX) * alpha;
  out.y = f.prevY + (f.y - f.prevY) * alpha;
  out.vx = f.vx;
  out.vy = f.vy;
  out.grounded = f.grounded;
  out.dashing = f.dashT > 0;
  out.soakT = f.soakT;
  out.inWater = f.inWater;
  out.facing = f.facing;
  out.slope = terrain.slopeAt(out.x);
  return out;
}

/** Mean terrain height around the fox so the camera follows the trend, not every bump. */
export function groundTrend(terrain: Terrain, foxX: number): number {
  return (terrain.heightAt(foxX - 5) + terrain.heightAt(foxX) + terrain.heightAt(foxX + 5) + terrain.heightAt(foxX + 10) + terrain.heightAt(foxX + 15)) / 5;
}
