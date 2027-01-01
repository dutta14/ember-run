import type { Bone } from 'three';
import { SHAKE_3D } from '../../../config/look/actors/shake';
import type { FoxPose } from '../../shared/view3d';
import type { ActorFx } from '../actorsFx';
import { smoothstep } from '../colorMath';
import { FOX_BONE, FOX_LIMB, FOX_TAIL_N } from '../species/foxSkeleton';
import { DEG } from '../species/kit';
import { spray } from './leaverFx';

type Play = 'stand' | 'run';
const LEGS = FOX_BONE.shin - FOX_BONE.leg;

/**
 * M9.99 (design-spec §3, pm-spec 44–50): the fox shakes the water off, an overlay on its drawn bones after the gait pose.
 * It reads the drawn pose's `inWater`, `soakT`, speed and footing, and writes only bone rotations (the spine's roll,
 * the head, ears and tail; during the standing shake, each upper leg's roll so its paw stays put). It never touches the
 * root, the body frame, the camera, the sim or input; its one other effect is `dry`, a render-side cut to the drawn soak.
 */
export class FoxShake {
  private wasIn = false;
  private armStand = false;
  private armRun = false;
  private exitAge = 0;
  private stillT = 0;
  private play: Play | null = null;
  private t = 0;
  /** The overlay's weight: 1 while playing, falling to 0 over `CANCEL_S` once cancelled. */
  private k = 0;
  private fading = false;
  /** Droplets flung in the playing shake. */
  private drops = 0;
  /** Share of the drawn soak shaken off since the fox last left the water (0 under reduced motion). */
  dry = 0;

  /** As built: nothing armed or playing, dry (P19). */
  reset(): void {
    this.wasIn = this.armStand = this.armRun = this.fading = false;
    this.exitAge = this.stillT = this.t = this.k = this.dry = this.drops = 0;
    this.play = null;
  }

  /** The overlay's weight now (0 when nothing plays); allocation-free, for per-frame readers. */
  get weight(): number {
    return this.play ? this.k : 0;
  }

  /** What is playing now, and how far in (s); null when nothing is. */
  get playing(): { kind: Play; t: number; k: number } | null {
    return this.play ? { kind: this.play, t: this.t, k: this.k } : null;
  }

  /** One drawn frame of `dt` s: the triggers off the pose, then the clock. Reduced motion starts neither shake. */
  step(p: FoxPose, dt: number, reduced: boolean): void {
    const F = SHAKE_3D.fox;
    const speed = Math.abs(p.vx);
    if (reduced) {
      this.armStand = this.armRun = false;
      this.wasIn = p.inWater;
      // On mid-shake, the overlay and its dry ease out over `BLEND_S` (decision 19, as the followers'), never a snap.
      if (this.play) {
        this.fading = true;
        this.t += dt;
        this.k -= dt / SHAKE_3D.BLEND_S;
        if (this.k <= 0) this.play = null;
      }
      this.dry = Math.max(0, this.dry - dt / SHAKE_3D.BLEND_S);
      return;
    }
    if (p.inWater) {
      if (this.play) this.fading = true;
      this.armStand = this.armRun = false;
      this.dry = Math.max(0, this.dry - dt / F.CANCEL_S);
    } else if (this.wasIn && p.soakT > 0) {
      this.armStand = true;
      this.armRun = speed > F.STAND_SPEED;
      this.exitAge = this.stillT = 0;
    }
    this.wasIn = p.inWater;
    if (this.play) {
      this.t += dt;
      if (this.play === 'stand' && (speed > F.STAND_SPEED || !p.grounded)) this.fading = true;
      if (this.fading) this.k -= dt / F.CANCEL_S;
      if (this.k <= 0 || this.t >= (this.play === 'stand' ? F.S : F.run.S)) this.play = null;
    }
    if (p.inWater) return;
    if (this.armRun) {
      this.exitAge += dt;
      if (p.soakT <= 0) this.armRun = false;
      else if (this.exitAge >= F.run.DELAY_S && p.grounded && !this.play) this.start('run');
    }
    if (this.armStand) {
      this.stillT = p.grounded && speed <= F.STAND_SPEED ? this.stillT + dt : 0;
      if (p.soakT <= 0) this.armStand = false;
      else if (this.stillT >= F.STAND_HOLD && !this.play) this.start('stand');
    }
    if (this.play === 'stand') this.dry = Math.max(this.dry, F.DRY * smoothstep(F.ON, F.OFF, this.t));
    else if (this.play === 'run') this.dry = Math.max(this.dry, F.run.DRY * Math.min(1, this.t / F.run.S));
  }

  private start(kind: Play): void {
    this.play = kind;
    this.t = 0;
    this.k = 1;
    this.fading = false;
    this.drops = 0;
    if (kind === 'run') this.armRun = false;
    else this.armStand = false;
  }

  /**
   * The playing shake's droplets (design §3), flung sideways off the body centred at (`x`, `y`, `z`) facing `facing`
   * (±1 along x), `len` long. None once it's cancelled; none under reduced motion (nothing plays).
   */
  fling(fxs: ActorFx, x: number, y: number, z: number, facing: number, len: number, S: number): void {
    if (!this.play || this.fading) return;
    const d = this.play === 'stand' ? SHAKE_3D.drops.fox : SHAKE_3D.drops.foxRun;
    this.drops = spray(fxs, d, this.t, this.drops, this.play === 'stand' ? 1 : 2, x, y, z, facing < 0 ? Math.PI : 0, len, S);
  }

  /** Lays the overlay on the posed bones (indexed by `FOX_BONE`); every channel it owns is written, 0 when idle. */
  apply(b: readonly Bone[]): void {
    const F = SHAKE_3D.fox;
    const k = this.play ? this.k : 0;
    const t = this.t;
    const stand = this.play === 'stand' && k > 0;
    const run = this.play === 'run' && k > 0;
    const R = F.run;
    // The standing wave, region `i` (head 0, body 1, hind 2, tail 3 on) `LAG_S` behind the one in front.
    const wave = (lag: number): number => {
      const tau = t - F.ON - lag;
      const len = F.OFF - F.ON;
      return smoothstep(0, F.RISE_S, tau) * (1 - smoothstep(len - F.DECAY_S, len, tau)) * Math.sin(2 * Math.PI * F.HZ * tau);
    };
    const shiver = (lag: number): number => bump(t - lag, 0, R.S) * Math.sin(2 * Math.PI * R.HZ * (t - lag));
    const set = stand ? smoothstep(0, F.ON, t) * (1 - smoothstep(F.OFF, F.S, t)) : 0;
    const body = k * (stand ? F.BODY * DEG * wave(F.LAG_S) : run ? R.BODY * DEG * shiver(0) : 0);
    const hind = k * (stand ? F.HIND * DEG * wave(2 * F.LAG_S) : 0);
    const head = k * (stand ? F.HEAD * DEG * wave(0) : 0);
    bone(b, FOX_BONE.body).rotation.x = body;
    const hb = bone(b, FOX_BONE.hind);
    hb.rotation.x = hind;
    const hd = bone(b, FOX_BONE.head);
    hd.rotation.x = head;
    hd.rotation.z -= k * F.HEAD_DOWN * DEG * set;
    const flap = k * (stand ? F.EAR * DEG * wave(F.LAG_S) : run ? R.EAR * DEG * bump(t, 0, R.S) : 0);
    const back = k * F.EARS_BACK * DEG * set;
    bone(b, FOX_BONE.earN).rotation.z += back + flap;
    bone(b, FOX_BONE.earF).rotation.z += back - (stand ? flap : 0);
    const tailLag = (2 + 1) * F.LAG_S;
    for (let i = 0; i < FOX_TAIL_N; i++) {
      const step = i * F.TAIL_STEP_S;
      const lat = k * (stand ? (F.TAIL / FOX_TAIL_N) * DEG * wave(tailLag + step) : run ? (R.TAIL / FOX_TAIL_N) * DEG * shiver(step) : 0);
      bone(b, FOX_BONE.tail + i).rotation.y += lat;
    }
    bone(b, FOX_BONE.tail).rotation.z -= k * (stand ? F.FLAG * DEG * bump(t, F.OFF, F.S - F.OFF) : 0);
    for (let i = 0; i < LEGS; i++) {
      const upper = bone(b, FOX_BONE.leg + i);
      upper.rotation.x = stand ? plantedRoll(upper, bone(b, FOX_BONE.shin + i), i < 2 ? 0 : hb.rotation.z, i < 2 ? body : body + hind, i < 2) : 0;
    }
  }
}

function bone(b: readonly Bone[], i: number): Bone {
  const x = b[i];
  if (!x) throw new Error(`fox bone ${i}`);
  return x;
}

/** One bump 0 → 1 → 0 over [`at`, `at + len`]. */
function bump(t: number, at: number, len: number): number {
  const u = (t - at) / len;
  return u <= 0 || u >= 1 ? 0 : Math.sin(Math.PI * u);
}

/**
 * The roll φ (rad) of an upper leg about the body's long axis that keeps its paw's lateral place (the body frame's z)
 * where it stood before the spine rolled by `psi` about the same axis. The leg's bends (`a` hip, `k` knee) lie in its
 * parent's x–y plane; a hind leg's parent (the hind) is flexed by `flex` before the roll. Solves
 * A·cos φ + B·sin φ = T for the root nearest 0. What remains is a hair of height (the planted-feet test is horizontal).
 */
function plantedRoll(upper: Bone, shin: Bone, flex: number, psi: number, fore: boolean): number {
  if (psi === 0) return 0;
  const limb = fore ? FOX_LIMB.fore : FOX_LIMB.hind;
  const a = upper.rotation.z;
  const ak = a + shin.rotation.z;
  const vx = limb.l1 * Math.sin(a) + limb.l2 * Math.sin(ak);
  const vy = -(limb.l1 * Math.cos(a) + limb.l2 * Math.cos(ak));
  const { x: hx, y: hy, z: hz } = upper.position;
  const A = vy * Math.sin(psi) * Math.cos(flex);
  const B = vy * Math.cos(psi);
  const T = hz * (1 - Math.cos(psi)) - Math.sin(psi) * (Math.sin(flex) * (hx + vx) + Math.cos(flex) * hy);
  const r = Math.hypot(A, B);
  if (r === 0) return 0;
  const beta = Math.atan2(B, A);
  const d = Math.acos(Math.max(-1, Math.min(1, T / r)));
  const p = wrap(beta + d);
  const q = wrap(beta - d);
  return Math.abs(p) <= Math.abs(q) ? p : q;
}

const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
