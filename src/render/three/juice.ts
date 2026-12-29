import { Color } from 'three';
import type { Surface } from '../../game/feel';
import { FIRE_ART } from '../../config/look/fire';
import { Batch } from './batch';
import type { Frame } from './frame';
import type { FogUniforms } from './materials';
import { JUICE_3D } from '../../config/look/three/fire';
import { PALETTE } from '../../config/look/palette';
import { liveColor } from './liveColor';

/** Particle families, one draw call each. */
const GLOW = 0;
const PUFF = 1;
const RING = 2;

const CAP = 360;

export const C_DUST_GRASS = liveColor(() => JUICE_3D.C_DUST_GRASS);
const C_DUST_ASH = liveColor(() => PALETTE.FIXED.ashTop);
const C_DROP = liveColor(() => PALETTE.FIXED.droplet);
export const C_STREAK = liveColor(() => JUICE_3D.C_STREAK);
const C_EMBER = liveColor(() => PALETTE.FIXED.emberCore);
const C_EMBER_GLOW = liveColor(() => PALETTE.FIXED.emberGlow);
const C_COOL = liveColor(() => PALETTE.FIXED.coolRing);
export const C_MOTE = liveColor(() => JUICE_3D.C_MOTE);
export const C_PALE = liveColor(() => JUICE_3D.C_PALE);
export const C_BACKBURN = liveColor(() => JUICE_3D.C_BACKBURN);

/**
 * M3 juice: short-lived one-shot particles (landing dust, dash/speed streaks, ember pickup
 * flash, follower pop, refuge burst, backburn-lit ring, pale gutter smoke). Struct-of-arrays
 * pool, no per-frame allocation; the oldest particle is recycled when the pool is full.
 */
export class JuiceView {
  readonly glows: Batch;
  readonly puffs: Batch;
  readonly rings: Batch;
  private readonly kind = new Uint8Array(CAP);
  private readonly px = new Float32Array(CAP);
  private readonly py = new Float32Array(CAP);
  private readonly pz = new Float32Array(CAP);
  private readonly vx = new Float32Array(CAP);
  private readonly vy = new Float32Array(CAP);
  private readonly age = new Float32Array(CAP);
  private readonly life = new Float32Array(CAP);
  private readonly s0 = new Float32Array(CAP);
  private readonly s1 = new Float32Array(CAP);
  /** Width/height ratio (streaks are long and thin). */
  private readonly stretch = new Float32Array(CAP);
  private readonly cr = new Float32Array(CAP);
  private readonly cg = new Float32Array(CAP);
  private readonly cb = new Float32Array(CAP);
  private readonly a0 = new Float32Array(CAP);
  private readonly grav = new Float32Array(CAP);
  private readonly gain = new Float32Array(CAP);
  /** M4.9: 1 = carried by the wind (ember sparks, dust), 0 = ballistic (streaks, droplets, motes). */
  private readonly drift = new Uint8Array(CAP);
  private live = 0;
  private next = 0;
  private seed = 1;
  /** Pale smoke over a guttering front: [x0, until]. */
  private gutterX = 0;
  private gutterY = 0;
  private gutterUntil = -1;
  private gutterAcc = 0;
  private linesAcc = 0;
  private time = 0;
  reducedMotion = false;
  reducedFlash = false;

  constructor(fog: FogUniforms, time: { value: number }) {
    this.glows = new Batch({ cap: CAP, facing: 'sph', shape: 'soft', additive: true, fog, time, renderOrder: 22 });
    this.puffs = new Batch({ cap: CAP, facing: 'sph', shape: 'smoke', additive: false, fog, time, renderOrder: 18 });
    this.rings = new Batch({ cap: 32, facing: 'flat', shape: 'ring', additive: true, fog, time, renderOrder: 17 });
  }

  get count(): number {
    return this.live;
  }

  reset(): void {
    this.life.fill(0);
    this.live = 0;
    this.gutterUntil = -1;
    this.linesAcc = 0;
  }

  private rand(): number {
    // xorshift; visual-only, never touches the sim RNG.
    let s = this.seed;
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    this.seed = s >>> 0 || 1;
    return (this.seed & 0xffff) / 0xffff;
  }

  private emit(k: number, x: number, y: number, z: number, vx: number, vy: number, life: number, s0: number, s1: number, c: Color, a: number, grav = 0, stretch = 1, gain = 1): number {
    let i = -1;
    for (let n = 0; n < CAP; n++) {
      const j = (this.next + n) % CAP;
      if ((this.life[j] ?? 0) <= 0 || (this.age[j] ?? 0) >= (this.life[j] ?? 0)) {
        i = j;
        break;
      }
    }
    if (i < 0) i = this.next;
    this.next = (i + 1) % CAP;
    this.kind[i] = k;
    this.px[i] = x;
    this.py[i] = y;
    this.pz[i] = z;
    this.vx[i] = vx;
    this.vy[i] = vy;
    this.age[i] = 0;
    this.life[i] = life;
    this.s0[i] = s0;
    this.s1[i] = s1;
    this.cr[i] = c.r;
    this.cg[i] = c.g;
    this.cb[i] = c.b;
    this.a0[i] = a;
    this.grav[i] = grav;
    this.stretch[i] = stretch;
    this.gain[i] = gain;
    this.drift[i] = k === PUFF ? 1 : 0;
    return i;
  }

  /** Landing dust (grass), ash puffs (burnt ground) or droplets (water); i = intensity 0..1. */
  land(x: number, y: number, z: number, i: number, surface: Surface): void {
    const n = Math.round((this.reducedMotion ? 2 : 3) + (this.reducedMotion ? 2 : 6) * i);
    for (let k = 0; k < n; k++) {
      const side = k % 2 === 0 ? 1 : -1;
      const sp = (1.2 + 2.6 * i) * (0.5 + this.rand());
      if (surface === 'water') {
        this.emit(GLOW, x + side * 0.2 * this.rand(), y + 0.1, z + 0.3, side * sp * 0.5, 2 + 3 * i * this.rand(), 0.5, 0.12, 0.08, C_DROP(), 0.9, -14, 1, 1.1);
      } else {
        const c = surface === 'ash' ? C_DUST_ASH() : C_DUST_GRASS();
        this.emit(PUFF, x + side * 0.15, y + 0.15, z + 0.4 + 0.3 * this.rand(), side * sp, 0.4 + 0.8 * this.rand(), 0.55 + 0.3 * i, 0.35 + 0.2 * i, 0.9 + 0.9 * i, c, (surface === 'ash' ? 0.75 : 0.55) * (0.6 + 0.4 * i), -0.6);
      }
    }
  }

  /** Dash burst: a few bright streaks left behind the fox. */
  dash(x: number, y: number, dir: number): void {
    const n = this.reducedMotion ? 2 : 5;
    for (let k = 0; k < n; k++) {
      this.emit(GLOW, x - dir * (0.3 + 0.4 * k), y + 0.3 + 0.9 * this.rand(), 0.6, -dir * (6 + 4 * this.rand()), 0, 0.28, 0.07, 0.05, C_STREAK(), 0.55, 0, 22, 1.1);
    }
  }

  /** Continuous speed lines while fast (`speed` 0..1). Rate-limited, thin, low alpha. */
  speedLines(x: number, y: number, vx: number, speed: number, dt: number): void {
    if (speed <= 0 || this.reducedMotion) {
      this.linesAcc = 0;
      return;
    }
    this.linesAcc += dt * (6 + 10 * speed);
    const dir = vx >= 0 ? 1 : -1;
    while (this.linesAcc >= 1) {
      this.linesAcc -= 1;
      const z = this.rand() < 0.5 ? 1.4 + this.rand() : -0.8 - this.rand();
      this.emit(GLOW, x + dir * (2 + 5 * this.rand()), y + 0.2 + 2.2 * this.rand(), z, -dir * (14 + 6 * speed), 0, 0.22, 0.05, 0.035, C_STREAK(), 0.18 + 0.2 * speed, 0, 40, 1);
    }
  }

  /** Ember picked up: a warm flash at the fox's back plus a few sparks. */
  emberFlash(x: number, y: number): void {
    const a = this.reducedFlash ? 0.35 : 0.7;
    this.emit(GLOW, x, y, 0.6, 0, 0.4, 0.35, 0.6, 2.2, C_EMBER_GLOW(), a, 0, 1, 1.3);
    this.emit(GLOW, x, y, 0.62, 0, 0.4, 0.2, 0.2, 0.8, C_EMBER(), a, 0, 1, 1.6);
    const n = this.reducedMotion ? 3 : 7;
    for (let k = 0; k < n; k++) {
      const ang = (k / n) * Math.PI * 2 + this.rand();
      this.drift[this.emit(GLOW, x, y, 0.62, Math.cos(ang) * 3, Math.sin(ang) * 3 + 1.5, 0.5, 0.1, 0.04, C_EMBER(), 0.9, -4, 1, 2.4)] = 1;
    }
  }

  /** Backburn lit: a low amber ring on the ground where the ember fell. */
  backburnLit(x: number, y: number): void {
    this.emit(RING, x, y + 0.06, 0.2, 0, 0, 0.7, 0.4, 3.2, C_BACKBURN(), this.reducedFlash ? 0.4 : 0.7, 0, 1, 0.12);
  }

  /** Follower joined: a small cool pop above the rabbit. */
  followerPop(x: number, y: number): void {
    this.emit(GLOW, x, y + 0.6, 0.3, 0, 0.6, 0.35, 0.3, 1.6, C_MOTE(), this.reducedFlash ? 0.3 : 0.55, 0, 1, 1);
    const n = this.reducedMotion ? 2 : 6;
    for (let k = 0; k < n; k++) {
      const ang = Math.PI * (0.12 + 0.76 * (k / Math.max(1, n - 1)));
      this.emit(GLOW, x, y + 0.6, 0.3, Math.cos(ang) * 2.6, Math.sin(ang) * 2.6, 0.5, 0.15, 0.06, C_MOTE(), 0.9, -3, 1, 1.4);
    }
  }

  /** Refuge banked: a wide cool ring on the water and motes rising out of it. */
  bankedBurst(x: number, y: number, w: number): void {
    const B = FIRE_ART.BANK_BURST;
    const a = this.reducedFlash ? B.aReduced : B.a;
    this.emit(RING, x, y + 0.05, 0, 0, 0, 1.1, w * 0.5, w * 1.6, C_COOL(), a, 0, 1, B.width);
    this.emit(RING, x, y + 0.05, 0, 0, 0, 1.4, w * 0.3, w * 1.1, C_MOTE(), a * B.moteK, 0, 1, B.width * 0.6);
    const n = this.reducedMotion ? 5 : 14;
    for (let k = 0; k < n; k++) {
      this.emit(GLOW, x + (this.rand() - 0.5) * w, y + 0.2, (this.rand() - 0.5) * 1.5, (this.rand() - 0.5) * 0.6, 1.2 + 1.6 * this.rand(), 1.4 + 0.8 * this.rand(), 0.12, 0.06, C_MOTE(), 0.8, 0.2, 1, 1.3);
    }
  }

  /** §4.1b: a front guttering at a gap starting at `x0` sends up pale, thinning smoke for a while. */
  gutter(x0: number, y: number): void {
    this.gutterX = x0;
    this.gutterY = y;
    this.gutterUntil = this.time + 6;
    this.gutterAcc = 0;
  }

  update(f: Frame): void {
    this.time = f.time;
    const dt = f.dt;
    if (dt > 0 && this.time < this.gutterUntil) {
      this.gutterAcc += dt * 5;
      while (this.gutterAcc >= 1) {
        this.gutterAcc -= 1;
        const x = this.gutterX - 5 * this.rand();
        const left = (this.gutterUntil - this.time) / 6;
        this.emit(PUFF, x, this.gutterY + 0.8 + this.rand(), -1 + 1.6 * this.rand(), 0.4 * f.wind, 1.2 + 0.8 * this.rand(), 3.2, 1.2, 4.2, C_PALE(), 0.42 * left + 0.12, 0.15);
      }
    }
    const ED = FIRE_ART.EMBER_DRIFT;
    const gl = this.glows;
    const pf = this.puffs;
    const rg = this.rings;
    gl.begin();
    pf.begin();
    rg.begin();
    let live = 0;
    for (let i = 0; i < CAP; i++) {
      const L = this.life[i] ?? 0;
      if (L <= 0) continue;
      let a = this.age[i] ?? 0;
      a += dt;
      this.age[i] = a;
      if (a >= L) {
        this.life[i] = 0;
        continue;
      }
      live++;
      const u = a / L;
      this.vy[i] = (this.vy[i] ?? 0) + (this.grav[i] ?? 0) * dt;
      // M4.9: dust and ember sparks drag toward the wind (dust harder); streaks, droplets and motes glide.
      const k = this.kind[i] ?? 0;
      if (this.drift[i] === 1) {
        const vx0 = this.vx[i] ?? 0;
        const dust = k === PUFF;
        this.vx[i] = vx0 + (f.wind * (dust ? ED.dustK : ED.k) - vx0) * (1 - Math.exp(-dt * (dust ? ED.dustRate : ED.rate)));
      }
      const x = (this.px[i] ?? 0) + (this.vx[i] ?? 0) * dt;
      const y = (this.py[i] ?? 0) + (this.vy[i] ?? 0) * dt;
      this.px[i] = x;
      this.py[i] = y;
      const s = (this.s0[i] ?? 0) + ((this.s1[i] ?? 0) - (this.s0[i] ?? 0)) * (1 - (1 - u) * (1 - u));
      const fade = (this.a0[i] ?? 0) * (u < 0.1 && k === PUFF ? u * 10 : 1) * (1 - u) * (k === RING ? 1 : 1 - u * 0.3);
      const r = this.cr[i] ?? 1;
      const g = this.cg[i] ?? 1;
      const b = this.cb[i] ?? 1;
      const z = this.pz[i] ?? 0;
      if (k === GLOW) gl.push(x, y, z, s * (this.stretch[i] ?? 1), s, r, g, b, fade, 0, this.gain[i] ?? 1, 0, i);
      else if (k === PUFF) pf.push(x, y, z, s, s, r, g, b, fade, 0, 0, 0, i * 0.37);
      else rg.push(x, y, z, s * 2, s * 2, r, g, b, fade, 0, this.gain[i] ?? 0.1, 1, i);
    }
    this.live = live;
    gl.end();
    pf.end();
    rg.end();
  }

  dispose(): void {
    this.glows.dispose();
    this.puffs.dispose();
    this.rings.dispose();
  }
}
