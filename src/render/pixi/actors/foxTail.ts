import { Graphics } from 'pixi.js';
import type { Camera } from '../camera';
import type { FoxPose } from '../foxPose';
import { PALETTE } from '../../../config/look/palette';
import { FOX_TAIL_2D, FOX_TAIL_MOTION_2D } from '../../../config/look/pixi/actors';

const TAIL_N = 8;

/** The fox's tail: a chain of points springing after its root, drawn as one bushy shape with a pale tip. */
export class FoxTail {
  /** The dash trail is drawn here first, so it sits under the tail. */
  readonly g = new Graphics();
  private readonly x = new Float32Array(TAIL_N);
  private readonly y = new Float32Array(TAIL_N);
  private ready = false;

  reset(): void {
    this.ready = false;
  }

  get tipX(): number | undefined {
    return this.x[TAIL_N - 1];
  }

  get tipY(): number | undefined {
    return this.y[TAIL_N - 1];
  }

  update(pose: FoxPose, S: number, facing: number, time: number, dt: number): void {
    const f = facing;
    const rootX = pose.x + FOX_TAIL_MOTION_2D.update.rootX * S * f;
    const rootY = pose.y + FOX_TAIL_MOTION_2D.update.rootY * S;
    const seg = (FOX_TAIL_2D.TAIL_LEN * S) / (TAIL_N - 1);
    if (!this.ready) {
      for (let i = 0; i < TAIL_N; i++) {
        this.x[i] = rootX - i * seg * f;
        this.y[i] = rootY + i * FOX_TAIL_MOTION_2D.update.y;
      }
      this.ready = true;
    }
    this.x[0] = rootX;
    this.y[0] = rootY;
    const k = 1 - Math.pow(1 - FOX_TAIL_MOTION_2D.update.kPowX, dt * FOX_TAIL_MOTION_2D.update.kPowY);
    const speed = Math.min(1, Math.abs(pose.vx) / FOX_TAIL_MOTION_2D.update.speedMinValues);
    const droop = FOX_TAIL_MOTION_2D.update.droop * S * (1 - speed);
    const sway = FOX_TAIL_MOTION_2D.update.sway * Math.sin(time * FOX_TAIL_MOTION_2D.update.swaySinX);
    for (let i = 1; i < TAIL_N; i++) {
      const px = this.x[i - 1] ?? rootX;
      const py = this.y[i - 1] ?? rootY;
      const tx = px - seg * f;
      const ty = py + FOX_TAIL_MOTION_2D.update.ty * S * speed - droop + sway * i * FOX_TAIL_MOTION_2D.update.ty2;
      let x = this.x[i] ?? tx;
      let y = this.y[i] ?? ty;
      x += (tx - x) * k;
      y += (ty - y) * k;
      const dx = x - px;
      const dy = y - py;
      const d = Math.hypot(dx, dy) || 1;
      if (d > seg * FOX_TAIL_MOTION_2D.update.n) {
        x = px + (dx / d) * seg * FOX_TAIL_MOTION_2D.update.x;
        y = py + (dy / d) * seg * FOX_TAIL_MOTION_2D.update.y2;
      }
      this.x[i] = x;
      this.y[i] = y;
    }
  }

  draw(cam: Camera, S: number, alpha: number): void {
    const g = this.g;
    const left: number[] = [];
    const right: number[] = [];
    const tipLeft: number[] = [];
    const tipRight: number[] = [];
    for (let i = 0; i < TAIL_N; i++) {
      const x = this.x[i] ?? 0;
      const y = this.y[i] ?? 0;
      const nx0 = (this.x[Math.min(TAIL_N - 1, i + 1)] ?? x) - (this.x[Math.max(0, i - 1)] ?? x);
      const ny0 = (this.y[Math.min(TAIL_N - 1, i + 1)] ?? y) - (this.y[Math.max(0, i - 1)] ?? y);
      const len = Math.hypot(nx0, ny0) || 1;
      const u = i / (TAIL_N - 1);
      // Bushy: widest a third of the way along, tapering to the tip.
      const w = ((FOX_TAIL_MOTION_2D.draw.w + FOX_TAIL_MOTION_2D.draw.w2 * Math.sin(Math.PI * Math.min(1, u * FOX_TAIL_MOTION_2D.draw.wMinValues)) - FOX_TAIL_MOTION_2D.draw.w3 * u) * S) / 2;
      const nx = (-ny0 / len) * w;
      const ny = (nx0 / len) * w;
      const sxL = cam.sx(x + nx);
      const syL = cam.sy(y + ny);
      const sxR = cam.sx(x - nx);
      const syR = cam.sy(y - ny);
      left.push(sxL, syL);
      right.unshift(sxR, syR);
      if (u >= FOX_TAIL_MOTION_2D.draw.n) {
        tipLeft.push(sxL, syL);
        tipRight.unshift(sxR, syR);
      }
    }
    const tipX = cam.sx(this.x[TAIL_N - 1] ?? 0);
    const tipY = cam.sy(this.y[TAIL_N - 1] ?? 0);
    const pts = [...left, tipX, tipY];
    for (let i = 0; i < right.length; i += 2) pts.push(right[i] ?? 0, right[i + 1] ?? 0);
    g.poly(pts).fill({ color: PALETTE.FIXED.fox, alpha });
    const tip = [...tipLeft, tipX, tipY];
    for (let i = 0; i < tipRight.length; i += 2) tip.push(tipRight[i] ?? 0, tipRight[i + 1] ?? 0);
    g.poly(tip).fill({ color: PALETTE.FIXED.foxTailTip, alpha });
  }
}
