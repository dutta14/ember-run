import { FEEL } from '../../config/ui/feel';
import type { World } from '../../sim/world';
import { createFoxPose, foxPose } from '../shared/view3d';
import type { RenderMode } from '../types';
import type { CameraRig } from './rig';
import { DIRECTOR_3D } from '../../config/look/actors/stage';

/**
 * Camera direction: the fox pose (title stand, interpolated run, the leave arc at run over), the follow framing with
 * its spot and focus holds, trauma kicks, and the speed-line latch that widens the lens at sustained top speed.
 */
export class CameraDirector {
  readonly pose = createFoxPose();
  /** Speed lines are showing (sustained top speed, feel on). */
  linesOn = false;
  /** Fox speed 0..1 from the loop (feel on only). */
  speed = 0;
  private feelOn = false;
  private linesArm = 0;
  private lastHeat = 0;
  private wasDashing = false;
  private leaveT = -1;
  private leaveX = 0;
  private leaveY = 0;
  private spotX = 0;
  private spotUntil = -1;
  private focusX = 0;
  private focusUntil = -1;

  constructor(readonly rig: CameraRig) {}

  reset(): void {
    this.linesOn = false;
    this.linesArm = 0;
    this.speed = 0;
    this.spotUntil = this.focusUntil = -1;
    this.leaveT = -1;
    this.lastHeat = 0;
    this.wasDashing = false;
  }

  feelLevels(speed: number): void {
    this.feelOn = true;
    this.speed = speed;
  }

  /** Keep a spot fire (or a spark jump) in frame until render time `until`. */
  spot(x: number, until: number): void {
    this.spotX = x;
    this.spotUntil = until;
  }

  /** Pull the framing toward `x` (a refuge, the stopped front) until render time `until`. */
  focus(x: number, until: number): void {
    this.focusX = x;
    this.focusUntil = until;
  }

  /** A crown flaring near the fox shakes the camera (play only; the caller checks the mode). */
  crownFlare(x: number): void {
    if (Math.abs(x - this.pose.x) < 20) this.rig.addTrauma(0.5);
  }

  update(world: World, mode: RenderMode, alpha: number, dt: number, clock: number, frontX: number | null, insetLive: boolean, rm: boolean): void {
    const terrain = world.terrain;
    const pose = this.pose;
    const rig = this.rig;
    if (mode === 'title') {
      pose.x = DIRECTOR_3D.TITLE_FOX_X;
      pose.y = terrain.heightAt(DIRECTOR_3D.TITLE_FOX_X);
      pose.vx = pose.vy = 0;
      pose.grounded = true;
      pose.dashing = false;
      pose.soakT = 0;
      pose.inWater = false;
      pose.leaveT = -1;
      pose.facing = 1;
      pose.slope = terrain.slopeAt(DIRECTOR_3D.TITLE_FOX_X);
      rig.title(terrain, DIRECTOR_3D.TITLE_FOX_X, dt, rm);
      return;
    }
    foxPose(world.fox, alpha, terrain, pose);
    if (world.over) {
      if (this.leaveT < 0) {
        this.leaveT = 0;
        this.leaveX = pose.x;
        this.leaveY = pose.y;
      }
      this.leaveT = Math.min(DIRECTOR_3D.LEAVE_S, this.leaveT + dt);
      const t = this.leaveT;
      pose.x = this.leaveX + 6 * t;
      pose.y = this.leaveY + 7 * t - 4 * t * t;
      pose.vx = 6;
      pose.vy = 7 - 8 * t;
      pose.grounded = false;
      pose.leaveT = t / DIRECTOR_3D.LEAVE_S;
    } else {
      pose.leaveT = -1;
      if (dt > 0) {
        rig.follow(
          terrain,
          pose.x,
          pose.y,
          pose.vx,
          { frontX, spotX: clock < this.spotUntil ? this.spotX : null, focusX: clock < this.focusUntil ? this.focusX : null, insetLive },
          dt,
          rm,
        );
      }
      if (world.fox.heat >= 0.85 && this.lastHeat < 0.85) rig.addTrauma(0.35);
      if (pose.dashing && !this.wasDashing) rig.addTrauma(0.1);
    }
    this.lastHeat = world.fox.heat;
    this.wasDashing = pose.dashing;
    // Speed lines latch on sustained top speed (hysteresis + arming delay), feel on only.
    const v = Math.abs(world.fox.vx);
    if (!this.feelOn || world.over || mode !== 'play') {
      this.linesOn = false;
      this.linesArm = 0;
    } else if (!this.linesOn) {
      this.linesArm = v >= FEEL.LINES_ON ? this.linesArm + dt : 0;
      if (this.linesArm >= FEEL.LINES_ARM_S) this.linesOn = true;
    } else if (v < FEEL.LINES_OFF) {
      this.linesOn = false;
      this.linesArm = 0;
    }
    rig.widen(0, this.linesOn ? FEEL.FOV_SPEED_DEG * this.speed : 0);
    rig.update(dt, mode, !rm, rm);
  }
}
