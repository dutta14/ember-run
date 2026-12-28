import type { FoxState } from '../../sim/fox';
import type { Terrain } from '../../sim/terrain';
import { FOX_POSE_2D } from '../../config/look/pixi/actors';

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

export const createFoxPose = (): FoxPose => ({ x: 0, y: 0, vx: 0, vy: 0, grounded: true, dashing: false, soakT: 0, inWater: false, leaveT: -1, facing: 1, slope: 0 });

/** The title's fox, standing still. */
export function poseForTitle(terrain: Terrain, pose: FoxPose): void {
  pose.x = FOX_POSE_2D.TITLE_FOX_X;
  pose.y = terrain.heightAt(FOX_POSE_2D.TITLE_FOX_X);
  pose.vx = pose.vy = 0;
  pose.grounded = true;
  pose.dashing = false;
  pose.soakT = 0;
  pose.inWater = false;
  pose.leaveT = -1;
  pose.slope = terrain.slopeAt(FOX_POSE_2D.TITLE_FOX_X);
}

/** Once the run is over the fox leaps up and away, fading, from where it was caught. */
export class LeaveArc {
  private leaveT = -1;
  private leaveX = 0;
  private leaveY = 0;

  reset(): void {
    this.leaveT = -1;
  }

  apply(pose: FoxPose, dt: number): void {
    if (this.leaveT < 0) {
      this.leaveT = 0;
      this.leaveX = pose.x;
      this.leaveY = pose.y;
    }
    this.leaveT = Math.min(FOX_POSE_2D.LEAVE_S, this.leaveT + dt);
    const t = this.leaveT;
    pose.x = this.leaveX + 6 * t;
    pose.y = this.leaveY + 7 * t - 4 * t * t;
    pose.vx = 6;
    pose.vy = 7 - 8 * t;
    pose.grounded = false;
    pose.leaveT = t / FOX_POSE_2D.LEAVE_S;
  }
}
