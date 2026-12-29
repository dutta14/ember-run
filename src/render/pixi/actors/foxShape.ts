import type { Graphics } from 'pixi.js';
import { smoothstep } from '../../shared/palette';
import type { Camera } from '../camera';
import type { FoxPose } from '../foxPose';
import type { ViewFlags } from '../terrainView';
import { PALETTE } from '../../../config/look/palette';

/** Fox-local metres → screen pixels, for one body placement. */
interface BodyMap {
  lx: (mx: number, my: number) => number;
  ly: (mx: number, my: number) => number;
}

function ellipse(g: Graphics, L: BodyMap, cx: number, cy: number, rx: number, ry: number): void {
  const pts: number[] = [];
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const x = cx + Math.cos(a) * rx;
    const y = cy + Math.sin(a) * ry;
    pts.push(L.lx(x, y), L.ly(x, y));
  }
  g.poly(pts);
}

/** The fox's body: which way it faces, the squash as it turns, and its silhouette. */
export class FoxShape {
  facing = 1;
  private flipT = 1;

  /** Face the way the fox runs, with a short squash on the flip. */
  turn(vx: number, dt: number, flags: ViewFlags): void {
    const want = vx < -0.5 ? -1 : vx > 0.5 ? 1 : this.facing;
    if (want !== this.facing) {
      this.facing = want;
      this.flipT = flags.reducedMotion ? 1 : 0;
    }
    this.flipT = Math.min(1, this.flipT + dt / 0.12);
  }

  /** Body silhouette in fox-local metres → screen. */
  body(cam: Camera, pose: FoxPose, S: number, rot: number, sxScale: number, syScale: number, ox: number): BodyMap {
    const f = this.facing * this.flipScale();
    const cos = Math.cos(rot);
    const sin = Math.sin(rot);
    const lx = (mx: number, my: number): number => {
      const x = mx * sxScale * S;
      const y = my * syScale * S;
      return cam.sx(pose.x + ox + (x * cos - y * sin) * f);
    };
    const ly = (mx: number, my: number): number => {
      const x = mx * sxScale * S;
      const y = my * syScale * S;
      return cam.sy(pose.y + x * sin + y * cos);
    };
    return { lx, ly };
  }

  private flipScale(): number {
    if (this.flipT >= 1) return 1;
    // 1 → 0.8 → −1 squash read: shrink then flip
    return this.flipT < 0.4 ? 1 - 0.5 * (this.flipT / 0.4) : 0.8;
  }

  draw(g: Graphics, cam: Camera, pose: FoxPose, S: number, rot: number, alpha: number, legA: number, legB: number, sxS: number, syS: number, bob: number, n: number, ox = 0, silhouetteOnly: number | null = null): void {
    const L = this.body(cam, pose, S, rot, sxS, syS, ox);
    const ppmS = cam.ppm * S;
    if (silhouetteOnly !== null) {
      ellipse(g, L, -0.02, 0.42 + bob, 0.31, 0.15);
      ellipse(g, L, 0.34, 0.55 + bob, 0.15, 0.15);
      g.fill({ color: silhouetteOnly, alpha });
      return;
    }
    // Legs: hips at y 0.30, swing ±35°.
    const leg = (hx: number, ang: number): void => {
      const len = 0.24;
      const x2 = hx + Math.sin(ang) * len;
      const y2 = 0.3 + bob - Math.cos(ang) * len;
      g.moveTo(L.lx(hx, 0.3 + bob), L.ly(hx, 0.3 + bob)).lineTo(L.lx(x2, y2), L.ly(x2, y2));
    };
    leg(-0.22, legA);
    leg(-0.14, -legA);
    leg(0.12, legB);
    leg(0.2, -legB);
    g.stroke({ width: Math.max(1.5, 0.05 * ppmS), color: PALETTE.FIXED.foxDark, alpha, cap: 'round' });
    // Rim light from the fire side.
    if (n > 0.02) {
      const R = this.body(cam, pose, S, rot, sxS, syS, ox - 0.03 * S * this.facing);
      ellipse(g, R, -0.02, 0.44 + bob, 0.33, 0.16);
      ellipse(g, R, 0.34, 0.56 + bob, 0.16, 0.16);
      g.fill({ color: PALETTE.FIXED.rim, alpha: 0.6 * n * alpha });
    }
    // Body, head, snout, ears
    ellipse(g, L, -0.02, 0.42 + bob, 0.31, 0.15);
    ellipse(g, L, 0.34, 0.55 + bob, 0.15, 0.15);
    g.poly([L.lx(0.44, 0.6 + bob), L.ly(0.44, 0.6 + bob), L.lx(0.56, 0.5 + bob), L.ly(0.56, 0.5 + bob), L.lx(0.42, 0.47 + bob), L.ly(0.42, 0.47 + bob)]);
    g.poly([L.lx(0.24, 0.66 + bob), L.ly(0.24, 0.66 + bob), L.lx(0.34, 0.68 + bob), L.ly(0.34, 0.68 + bob), L.lx(0.28, 0.82 + bob), L.ly(0.28, 0.82 + bob)]);
    g.poly([L.lx(0.34, 0.67 + bob), L.ly(0.34, 0.67 + bob), L.lx(0.43, 0.65 + bob), L.ly(0.43, 0.65 + bob), L.lx(0.39, 0.8 + bob), L.ly(0.39, 0.8 + bob)]);
    g.fill({ color: PALETTE.FIXED.fox, alpha });
    const outlineA = smoothstep(0.3, 0.7, n) * 0.6;
    if (pose.soakT > 0) {
      ellipse(g, L, -0.02, 0.42 + bob, 0.31, 0.15);
      ellipse(g, L, 0.34, 0.55 + bob, 0.15, 0.15);
      g.stroke({ width: 1.5, color: PALETTE.FIXED.soak, alpha: 0.9 * Math.min(1, pose.soakT / 3) * alpha });
    } else if (outlineA > 0.01) {
      ellipse(g, L, -0.02, 0.42 + bob, 0.31, 0.15);
      ellipse(g, L, 0.34, 0.55 + bob, 0.15, 0.15);
      g.stroke({ width: 1.5, color: PALETTE.FIXED.ink, alpha: outlineA * alpha });
    }
    // Ear tips, chest, muzzle tip, nose, eye
    g.poly([L.lx(0.26, 0.76 + bob), L.ly(0.26, 0.76 + bob), L.lx(0.3, 0.765 + bob), L.ly(0.3, 0.765 + bob), L.lx(0.28, 0.82 + bob), L.ly(0.28, 0.82 + bob)]);
    g.poly([L.lx(0.37, 0.745 + bob), L.ly(0.37, 0.745 + bob), L.lx(0.41, 0.74 + bob), L.ly(0.41, 0.74 + bob), L.lx(0.39, 0.8 + bob), L.ly(0.39, 0.8 + bob)]);
    g.fill({ color: PALETTE.FIXED.foxDark, alpha });
    ellipse(g, L, 0.2, 0.38 + bob, 0.11, 0.1);
    g.poly([L.lx(0.5, 0.53 + bob), L.ly(0.5, 0.53 + bob), L.lx(0.56, 0.5 + bob), L.ly(0.56, 0.5 + bob), L.lx(0.49, 0.48 + bob), L.ly(0.49, 0.48 + bob)]);
    g.fill({ color: PALETTE.FIXED.foxCream, alpha });
    g.circle(L.lx(0.56, 0.5 + bob), L.ly(0.56, 0.5 + bob), Math.max(1.2, 0.025 * ppmS)).fill({ color: PALETTE.FIXED.ink, alpha });
    g.circle(L.lx(0.4, 0.58 + bob), L.ly(0.4, 0.58 + bob), Math.max(1.2, 0.022 * ppmS)).fill({ color: PALETTE.FIXED.ink, alpha });
  }
}
