import { OWLET_RIDE_3D } from '../../../config/look/actors/owlet';
import { springStep, type SpringState } from '../../shared/view3d';

/** What the seat springs follow this frame (world m and rad, the fox's scale `S`). */
export interface SeatIn {
  /** The socket's height above the fox's root. */
  rel: number;
  /** The socket's fore-aft place ahead of the fox's root (along its facing). */
  fore: number;
  /** The back's pitch (rad). */
  pitch: number;
  S: number;
  grounded: boolean;
  /** The sim's touchdown speed (m/s). */
  landImpact: number;
  /** The fox's shake overlay's weight (0..1). */
  shake: number;
  dt: number;
  /** Reduced motion or the Low tier: the rigid M9.985 seat. */
  rigid: boolean;
  /** The seat was drawn on the previous frame too. */
  cont: boolean;
}

/** The sprung seat's offsets from the rigid one: up (m), forward along the facing (m), and the body's pitch lag (rad). */
export interface SeatOut {
  dy: number;
  dx: number;
  pitch: number;
  /** How far the wing stubs open (°): in the air (sprung seats only) and in the fox's shake. */
  stub: number;
}

/**
 * P21 (M9.99 WP-4): one rider's seat on damped springs behind `socket_back`: its height, its place along the back and
 * its body's pitch each follow the socket through a spring (k = ω², ζ), so the offsets are the stride's lag plus a dip
 * kicked in on take-off and landing. Each is clamped (`MAX`, `FORE_MAX` × S, `PITCH_MAX`°) so the feet always stay on
 * the back (criterion 59; the pitch pivots on the feet). Off (exactly 0, the rigid seat) under reduced motion and at Low.
 * The wing stubs ease open in the air and in the fox's shake.
 */
export class RiderSpring {
  private readonly up: SpringState = { value: 0, vel: 0 };
  private readonly fore: SpringState = { value: 0, vel: 0 };
  private readonly tilt: SpringState = { value: 0, vel: 0 };
  private stub = 0;
  private live = false;
  private grounded = true;

  /** Forget the springs: the next `step` starts at rest on the socket (P19 replays). */
  reset(): void {
    for (const s of [this.up, this.fore, this.tilt]) s.value = s.vel = 0;
    this.stub = 0;
    this.live = false;
    this.grounded = true;
  }

  /** This frame's offsets into `out`. */
  step(p: SeatIn, out: SeatOut): SeatOut {
    const c = OWLET_RIDE_3D.spring;
    const stub = c.STUB_SHAKE * p.shake + (p.rigid || p.grounded ? 0 : c.STUB_AIR);
    this.stub = p.cont ? this.stub + (stub - this.stub) * Math.min(1, p.dt / c.STUB_S) : stub;
    out.stub = this.stub;
    if (p.rigid || !this.live || !p.cont) {
      rest(this.up, p.rel);
      rest(this.fore, p.fore);
      rest(this.tilt, p.pitch);
      this.live = true;
      this.grounded = p.grounded;
      out.dy = out.dx = out.pitch = 0;
      return out;
    }
    if (this.grounded && !p.grounded) this.up.vel -= c.TAKEOFF_V * p.S;
    if (!this.grounded && p.grounded) this.up.vel -= c.LAND_V * p.S * Math.min(1, Math.max(0, p.landImpact) / c.LAND_REF);
    this.grounded = p.grounded;
    out.dy = follow(this.up, p.rel, c.MAX * p.S, p.dt);
    out.dx = follow(this.fore, p.fore, c.FORE_MAX * p.S, p.dt);
    out.pitch = follow(this.tilt, p.pitch, (c.PITCH_MAX * Math.PI) / 180, p.dt);
    return out;
  }
}

function rest(s: SpringState, at: number): void {
  s.value = at;
  s.vel = 0;
}

/** Spring `s` toward `target` and return its lag, clamped to ±`max` (the spring stops at the clamp). */
function follow(s: SpringState, target: number, max: number, dt: number): number {
  const c = OWLET_RIDE_3D.spring;
  springStep(s, target, c.K, c.ZETA, dt);
  const off = s.value - target;
  if (Math.abs(off) <= max) return off;
  const k = Math.sign(off);
  s.value = target + k * max;
  if (s.vel * k > 0) s.vel = 0;
  return k * max;
}
