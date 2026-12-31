import { OWLET_RIDE_3D } from '../../../config/look/actors/owlet';
import { springStep, type SpringState } from '../../shared/view3d';

/**
 * P21 (M9.99 WP-4): one rider's seat height on a damped spring behind `socket_back`. The spring follows the socket's
 * height above the fox's root, so the offset is the stride's lag (a steady run reads as a slight sway) plus a dip kicked
 * in on take-off and landing. Clamped to `MAX` × S so the feet always stay on the back (criterion 59); off (exactly 0,
 * the rigid seat) under reduced motion.
 */
export class RiderSpring {
  private readonly s: SpringState = { value: 0, vel: 0 };
  private live = false;
  private grounded = true;

  /** Forget the spring: the next `step` starts at rest on the socket (P19 replays). */
  reset(): void {
    this.s.value = 0;
    this.s.vel = 0;
    this.live = false;
    this.grounded = true;
  }

  /**
   * The seat's vertical offset (world m) this frame. `rel`: the socket's height above the fox's root; `S`: the fox's
   * scale; `landImpact`: the sim's touchdown speed (m/s). `cont`: the seat was drawn on the previous frame too.
   */
  step(rel: number, S: number, grounded: boolean, landImpact: number, dt: number, reduced: boolean, cont: boolean): number {
    const c = OWLET_RIDE_3D.spring;
    const s = this.s;
    if (reduced || !this.live || !cont) {
      s.value = rel;
      s.vel = 0;
      this.live = true;
      this.grounded = grounded;
      return 0;
    }
    if (this.grounded && !grounded) s.vel -= c.TAKEOFF_V * S;
    if (!this.grounded && grounded) s.vel -= c.LAND_V * S * Math.min(1, Math.max(0, landImpact) / c.LAND_REF);
    this.grounded = grounded;
    springStep(s, rel, c.K, c.ZETA, dt);
    const max = c.MAX * S;
    const off = s.value - rel;
    if (Math.abs(off) <= max) return off;
    const k = Math.sign(off);
    s.value = rel + k * max;
    if (s.vel * k > 0) s.vel = 0;
    return k * max;
  }
}
