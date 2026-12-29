import type { BodyState } from '../kernel/body';
import type { Ground } from '../kernel/ground';

/**
 * What an agent sees around the body (m): 18 behind to 35 ahead (decision 3). Source: the retired 2D camera at its base scale,
 * `RENDER.BASE_PX_PER_M` = 24 px/m across 1280 px = 53 m, with the fox at `RENDER.FOX_ANCHOR` = 35% from the left
 * (config/look/camera.ts). Copied, not derived, so a camera change can't silently change contract v1.
 */
export const OBS_WINDOW = { BEHIND: 18, AHEAD: 35 } as const;
const COLUMNS = OBS_WINDOW.BEHIND + OBS_WINDOW.AHEAD;

export interface BodyObs {
  readonly vx: number;
  readonly vy: number;
  readonly grounded: boolean;
  readonly dashing: boolean;
  readonly stamina: number;
}

export interface GroundObs {
  /** Offset (m) of the first sample; sample i is at `dx + i`, on a whole-metre column edge. */
  readonly dx: number;
  /** Ground height relative to the body at each column's left edge (a stream or pond reads as its bed). */
  readonly height: readonly number[];
  /** Is the column starting at that sample water? */
  readonly water: readonly boolean[];
}

export function bodyObs(body: BodyState): BodyObs {
  return { vx: body.vx, vy: body.vy, grounded: body.grounded, dashing: body.dashT > 0, stamina: body.stamina };
}

export function groundObs(ground: Ground, x: number, y: number): GroundObs {
  const first = Math.ceil(x - OBS_WINDOW.BEHIND);
  const height: number[] = [];
  const water: boolean[] = [];
  for (let c = first; c < first + COLUMNS; c++) {
    height.push(ground.heightAt(c) - y);
    water.push(ground.isWater(c));
  }
  return { dx: first - x, height, water };
}

export function inWindow(dx: number): boolean {
  return dx >= -OBS_WINDOW.BEHIND && dx <= OBS_WINDOW.AHEAD;
}

/** Offset of a hazard front from the body, or null when there is none in the window. */
export function frontObs(front: number | null, x: number): number | null {
  return front !== null && inWindow(front - x) ? front - x : null;
}

/** The visible part of the span `[x0, x1)`: an edge past the window reads as the window's edge. Null when none is. */
export function spanObs(x0: number, x1: number, x: number): { readonly dx: number; readonly dxEnd: number } | null {
  const dx = Math.max(x0 - x, -OBS_WINDOW.BEHIND);
  const dxEnd = Math.min(x1 - x, OBS_WINDOW.AHEAD);
  return dx < dxEnd ? { dx, dxEnd } : null;
}

/** Index of the ground sample whose column holds the offset `dx`. */
export function columnAt(ground: GroundObs, dx: number): number {
  return Math.floor(dx - ground.dx);
}
