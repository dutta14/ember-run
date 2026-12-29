import type { Graphics } from 'pixi.js';
import type { Camera } from '../camera';
import type { FoxPose } from '../foxPose';
import type { ViewFlags } from '../terrainView';
import type { FoxTail } from './foxTail';
import { PALETTE } from '../../../config/look/palette';

const TRAIL_N = 14;

/** The pale streak the tail tip leaves behind at speed. */
export class FoxTrail {
  private readonly x = new Float32Array(TRAIL_N);
  private readonly y = new Float32Array(TRAIL_N);
  private head = 0;
  private count = 0;
  private clock = 0;
  private alpha = 0;

  reset(): void {
    this.count = 0;
  }

  draw(g: Graphics, tail: FoxTail, cam: Camera, S: number, pose: FoxPose, dt: number, flags: ViewFlags): void {
    this.clock += dt;
    while (this.clock >= 0.016) {
      this.clock -= 0.016;
      this.x[this.head] = tail.tipX ?? pose.x;
      this.y[this.head] = tail.tipY ?? pose.y;
      this.head = (this.head + 1) % TRAIL_N;
      this.count = Math.min(TRAIL_N, this.count + 1);
    }
    const want = !flags.reducedMotion && Math.abs(pose.vx) > 5 && pose.leaveT < 0 ? 1 : 0;
    this.alpha += (want - this.alpha) * Math.min(1, dt / 0.15);
    if (this.alpha < 0.02 || this.count < 3) return;
    for (let k = 0; k < this.count - 1; k++) {
      const i0 = (this.head - 1 - k + TRAIL_N * 2) % TRAIL_N;
      const i1 = (this.head - 2 - k + TRAIL_N * 2) % TRAIL_N;
      const u = k / (TRAIL_N - 1);
      g.moveTo(cam.sx(this.x[i0] ?? 0), cam.sy(this.y[i0] ?? 0))
        .lineTo(cam.sx(this.x[i1] ?? 0), cam.sy(this.y[i1] ?? 0))
        .stroke({ width: Math.max(1, 0.1 * S * cam.ppm * (1 - u)), color: PALETTE.FIXED.foxTailTip, alpha: 0.35 * (1 - u) * this.alpha, cap: 'round' });
    }
  }
}
