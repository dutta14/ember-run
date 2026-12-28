import type { FoxState } from '../../sim/fox';
import type { Terrain } from '../../sim/terrain';

/** The fox as drawn this frame: the sim's fox interpolated, or the title and leaving poses. Mutated in place. */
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
  /** Emphasis for walk-back. */
  facing: 1 | -1;
  slope: number;
}

/** The sim's fox, interpolated between its last two steps. */
export function poseFromSim(f: FoxState, alpha: number, terrain: Terrain, out: FoxPose): FoxPose {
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
