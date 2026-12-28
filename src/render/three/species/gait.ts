import { ACTOR_ART } from '../../../config/look/actors/shared';
import { smooth01 } from '../colorMath';
import { smooth } from './kit';

/**
 * M4.9 Track P (physics audit §8): gait timing and leg placement, pure and allocation-free. actors.ts drives the
 * bones with these; every rate is derived from the actual ground speed, so a slowed fox (streams, a lower
 * MOVE.MAX_SPEED) keeps its paws planted without retuning.
 */

const M = ACTOR_ART.MOTION;

/** A follower's leg-cycle cadence (Hz) as a function of ground speed: hz0 + perV·|v|, capped at max. */
export interface Cadence {
  readonly hz0: number;
  readonly perV: number;
  readonly max: number;
}

/** Smooth minimum of a and b with a knee of width k (exactly min(a, b) far from the knee). */
function smoothMin(a: number, b: number, k: number): number {
  const d = a - b;
  return (a + b - Math.sqrt(d * d + k * k)) / 2;
}

/** Fox gallop cycles per second at ground speed `v` (m/s): rising with speed, then capped so stride length carries it. */
export function foxGaitHz(v: number): number {
  const F = M.fox;
  return Math.max(F.hz0, smoothMin(F.hz0 + F.perV * Math.abs(v), F.hzMax, F.hzKnee));
}

/** Fraction of the cycle each paw is on the ground: walk 0.62 → trot → fast gallop 0.2. */
export function foxDuty(v: number): number {
  const F = M.fox;
  const s = Math.abs(v);
  const [d0, d1, d2] = F.duty;
  const [v0, v1, v2] = F.dutyV;
  if (s <= v1) return d0 + (d1 - d0) * Math.max(0, (s - v0) / (v1 - v0));
  return d1 + (d2 - d1) * Math.min(1, (s - v1) / (v2 - v1));
}

/** 0 trot … 1 full gallop (the suspension phase blends in over ACTOR_ART.MOTION.fox.gallopV). */
function gallopK(v: number): number {
  const [a, b] = M.fox.gallopV;
  return smooth(a, b, Math.abs(v));
}

/**
 * Centre-of-mass lift (fox-local units) at cycle phase `u` (0..1, LH footfall at 0) for gallop blend `g`.
 * Trot: low at the hind push (u ≈ 0.05). Gallop: highest in the gathered suspension (u ≈ 0.875, every paw
 * airborne), low in each mid-stance, so the body visibly flies between the fore lift-off and the hind strike.
 */
function gaitBob(u: number, g: number, trotAmp: number): number {
  const F = M.fox;
  const trot = trotAmp * (1 - Math.cos(2 * Math.PI * (u - F.trotLowU)));
  const w = 2 * Math.PI * (u - F.suspensionU);
  const gal = (F.suspension * (1 + F.galH2 * Math.cos(2 * w) + F.galH1 * Math.cos(w))) / 2;
  return trot * (1 - g) + gal * g;
}

/** Highest value `gaitBob` reaches for blend `g` (sizes the crouch). */
const gaitBobMax = (g: number, trotAmp: number): number => 2 * trotAmp * (1 - g) + M.fox.suspension * g;

/**
 * How far the body must sink (local units) so a leg of maximum length `dMax` whose paw sits `x0` ahead of the hip at
 * rest can still reach the ground at both ends of a stance of length `travel`, with the hip `reach + bobMax` high.
 */
export function crouchFor(travel: number, x0: number, reach: number, dMax: number, bobMax: number): number {
  const x = Math.abs(x0) + travel / 2;
  const h = Math.sqrt(Math.max(0, dMax * dMax - x * x));
  return Math.max(0, reach + bobMax - h);
}

/** Result of `pawPath`: the paw's offset ahead of its rest position (local units), its lift 0..1 and stance flag. */
export interface PawPath {
  x: number;
  lift: number;
  /** 0 in stance; swing progress 0..1 otherwise. */
  swing: number;
  stance: boolean;
}

/**
 * The paw's path at cycle phase `u` (footfall at 0). In stance (u < duty) it slides back by exactly `travel`, the
 * distance the body covers meanwhile, so it holds still on the ground; in the swing it eases forward and up again.
 */
export function pawPath(u: number, duty: number, travel: number, out: PawPath): PawPath {
  const k = u - Math.floor(u);
  if (k < duty) {
    out.x = travel * (0.5 - k / duty);
    out.lift = 0;
    out.swing = 0;
    out.stance = true;
  } else {
    const s = (k - duty) / (1 - duty);
    out.x = travel * (smooth(0, 1, s) - 0.5);
    out.lift = Math.sin(Math.PI * s);
    out.swing = s;
    out.stance = false;
  }
  return out;
}

/** Two-bone leg angles: `a` the upper bone (rad, + swings the paw forward), `k` the joint (relative to the upper bone). */
export interface LegAngles {
  a: number;
  k: number;
}

/**
 * Analytic two-bone IK in the hip's plane (x forward, y up): bones of length `l1` (hip → joint) and `l2`
 * (joint → paw sole), both hanging along −y at zero angle. `bend` ±1 picks the joint's side (+ folds the paw back
 * under the body, as a hock does); 0 < |bend| < 1 eases between the two solutions. Out-of-reach targets clamp
 * to the nearest reachable point on the same ray.
 */
export function legIK(px: number, py: number, l1: number, l2: number, bend: number, out: LegAngles): LegAngles {
  const dMin = Math.abs(l1 - l2) + 1e-4;
  const dMax = l1 + l2 - 1e-4;
  const d = Math.min(dMax, Math.max(dMin, Math.hypot(px, py)));
  const c = (d * d - l1 * l1 - l2 * l2) / (2 * l1 * l2);
  const k = Math.acos(Math.max(-1, Math.min(1, c))) * bend;
  const phi = Math.atan2(px, -py);
  out.a = phi - Math.atan2(l2 * Math.sin(k), l1 + l2 * Math.cos(k));
  out.k = k;
  return out;
}

/** The forward offset of a two-bone leg's paw at rest angles (a, k), for the rest-pose foot position. */
export const legRestX = (l1: number, l2: number, a: number, k: number): number => l1 * Math.sin(a) + l2 * Math.sin(a + k);

/** One IK leg of a galloping rig: bone lengths, rest paw offset and hip height, rest angles, footfall and air keys. */
export interface GaitLeg {
  readonly fore: boolean;
  readonly l1: number;
  readonly l2: number;
  readonly x0: number;
  readonly reach: number;
  readonly restUp: number;
  readonly restLo: number;
  /** Footfall offset in the cycle (0..1). */
  readonly footfall: number;
  readonly airUp: Key3;
  readonly airLo: Key3;
}

/** Per-frame body state the legs are solved against (caller-owned scratch; no allocation). */
export interface GaitFrame {
  moving: boolean;
  /** Cycle phase 0..1, the stance duty factor and the stance travel (local units). */
  u: number;
  duty: number;
  travel: number;
  /** Body bob and crouch (local units), hip height offset (bob − crouch). */
  bob: number;
  crouch: number;
  hipH: number;
  /** Gait nod (rad, part of `pitch`), total body pitch and haunch flex (rad). */
  gaitPitch: number;
  pitch: number;
  flex: number;
  calm: number;
  /** Smoothed airborne blend 0..1 and jump phase 0..1. */
  air: number;
  jump: number;
}

/** How far the body sinks (capped at MOTION.fox.crouchMax) so every stance paw of `legs` reaches the ground. */
function gaitCrouch(legs: readonly GaitLeg[], travel: number, bobMax: number): number {
  let c = 0;
  for (const g of legs) c = Math.max(c, crouchFor(travel, g.x0, g.reach, g.l1 + g.l2, bobMax));
  return Math.min(M.fox.crouchMax, c);
}

/**
 * Fill the body half of `s` for a fox at ground speed `speed` (m/s), render `scale`, cadence `hz` and cycle phase `u`:
 * duty factor and stance travel from the real speed; on the ground the body sinks just enough that every stance paw
 * of `legs` reaches it, and a gallop flies through a gathered suspension (all four paws up). `run` 0..1 scales the
 * spine flex; `load` carried animals deepen the trot bob. Leaves `pitch`, `air` and `jump` to the caller.
 */
export function foxGait(s: GaitFrame, legs: readonly GaitLeg[], speed: number, scale: number, hz: number, u: number, load: number, grounded: boolean, run: number): GaitFrame {
  const F = M.fox;
  s.u = u;
  s.duty = foxDuty(speed);
  s.travel = s.moving ? (speed / scale) * (s.duty / hz) : 0;
  s.bob = 0;
  s.crouch = 0;
  s.gaitPitch = 0;
  s.flex = 0;
  if (grounded && s.moving) {
    const gal = gallopK(speed);
    const trotAmp = F.trotBob * (1 + F.trotLoadK * load);
    s.crouch = gaitCrouch(legs, s.travel, gaitBobMax(gal, trotAmp) * s.calm);
    // Trot: low at the hind push. Gallop: high in the suspension; gathered (spine arched) late in the cycle.
    s.bob = gaitBob(u, gal, trotAmp) * s.calm;
    s.gaitPitch = F.nod * Math.sin(2 * Math.PI * (u - F.nodU)) * s.calm;
    s.flex = F.flex * run * Math.cos(2 * Math.PI * (u - F.flexU)) * s.calm;
  }
  s.hipH = s.bob - s.crouch;
  return s;
}

/**
 * Bone angles for leg `g`: two-bone IK onto a planted paw in stance (no slide, no float), a lifted swing, the rest
 * pose when still, and the airborne keys (take-off → apex → reach) blended in by `s.air`. `paw` is scratch.
 */
export function foxLegTarget(g: GaitLeg, s: GaitFrame, paw: PawPath, out: LegAngles): LegAngles {
  let a: number;
  let k: number;
  if (s.moving) {
    pawPath(s.u - g.footfall, s.duty, s.travel, paw);
    const py = -(g.reach + s.hipH) + M.fox.swingLift * g.reach * paw.lift * s.calm;
    // Hocks always fold back; the fore leg flexes at the elbow in stance and folds its carpus back in the swing.
    const bend = g.fore ? 1 - 2 * smooth01(paw.swing / M.fox.kneeFlip) : 1;
    legIK(g.x0 + paw.x, py, g.l1, g.l2, bend, out);
    // The frame rotates with the body pitch (and the haunch with the flex); undo it so the paw holds still.
    a = out.a - s.pitch - (g.fore ? 0 : s.flex);
    k = out.k;
  } else {
    a = g.restUp - s.pitch;
    k = g.restLo;
  }
  out.a = a + (airKey(g.airUp, s.jump) - a) * s.air;
  out.k = k + (airKey(g.airLo, s.jump) - k) * s.air;
  return out;
}

/** Landing squash (fraction of height) for a touchdown at normal speed `impact` (m/s) carrying `load` animals. */
export function landSquash(impact: number, load: number): number {
  const L = M.land;
  const t = Math.max(0, Math.min(1, (impact - L.i0) / L.range));
  return (L.base + L.perImpact * t) * (1 + L.loadK * load);
}

/** A follower's leg-cycle cadence (Hz) at ground speed `v`; 0 (no gait clock) without a cadence table. */
export function followerHz(c: Cadence | undefined, v: number): number {
  return c ? Math.min(c.max, c.hz0 + c.perV * Math.abs(v)) : 0;
}

/**
 * Leg-swing scale 0..strideMax for a jointed follower whose hoof covers `strideM` (animal units) per cycle at full
 * swing, so the hooves keep pace with the ground at `v` (m/s) and render scale `Sa`. Without a stride length
 * (hoppers) it falls back to the old 0..1 ramp.
 */
export function followerStride(v: number, hz: number, strideM: number | undefined, Sa: number): number {
  const s = Math.abs(v);
  if (strideM === undefined || strideM <= 0) return Math.min(1, s / M.hopRampV);
  return Math.min(M.strideMax, s / Math.max(1e-3, hz * strideM * Sa));
}

// ───────────── airborne pose (owner bug: no "walking in the air") ─────────────

export type Key3 = readonly [number, number, number];

/** Jointed-leg airborne keys [take-off, apex, landing] (rad, bone-local; ACTOR_ART.MOTION.air.<species>.legs). */
export interface AirLegs {
  readonly foreUp: Key3;
  readonly foreLo: Key3;
  readonly hindUp: Key3;
  readonly hindLo: Key3;
}

/** A species' airborne pose table: body pitch keys, plus leg keys where the rig has jointed legs. */
export interface AirPose {
  readonly pitch: Key3;
  readonly legs?: AirLegs;
}

/** Key value at jump phase `j` (0 take-off, 0.5 apex, 1 landing), eased between keys. */
export function airKey(k: Key3, j: number): number {
  const c = Math.max(0, Math.min(1, j));
  if (c < 0.5) return k[0] + (k[1] - k[0]) * smooth(0, 1, c * 2);
  return k[1] + (k[2] - k[1]) * smooth(0, 1, c * 2 - 1);
}

/** Jump phase target from vertical speed: rising fast → 0, apex → 0.5, falling fast → 1. */
function jumpPhase(vy: number): number {
  return Math.max(0, Math.min(1, 0.5 - (0.5 * vy) / M.air.vRef));
}

/** Linear ramp of a 0..1 blend toward 1 (`up`) or 0 by `step`. */
export function ramp01(cur: number, up: boolean, step: number): number {
  return up ? Math.min(1, cur + step) : Math.max(0, cur - step);
}

/** An animal's airborne state: blend, jump phase, last airborne vertical speed and time since touchdown. */
export interface AirState {
  air: number;
  jump: number;
  airVy: number;
  landT: number;
}

/**
 * Advance `m` one frame: remember the vertical speed while airborne, restart the touchdown clock on landing, ramp the
 * blend and low-pass the jump phase. Returns the eased airborne blend.
 */
export function stepAir(m: AirState, airborne: boolean, vy: number, dt: number): number {
  if (airborne) m.airVy = vy;
  else if (m.air > 0.5 && m.landT > M.air.blendS) m.landT = 0;
  m.air = ramp01(m.air, airborne, dt / M.air.blendS);
  m.jump += (jumpPhase(vy) - m.jump) * (1 - Math.exp(-dt / M.air.jumpTau));
  m.landT += dt;
  return smooth01(m.air);
}

/** Landing envelope 1 → 0: held for MOTION.land.holdS, then eased back over recoverS (`t` s since touchdown). */
export function landEnvelope(t: number): number {
  const L = M.land;
  if (t < L.holdS) return 1;
  return Math.max(0, 1 - (t - L.holdS) / L.recoverS);
}

/** Touchdown squash fraction for `m` now: the impact-scaled landing squash times its hold/recover envelope. */
export function landDrop(m: AirState, calm: number): number {
  const land = landEnvelope(m.landT) * calm;
  return land > 0 ? landSquash(Math.max(0, -m.airVy), 0) * land : 0;
}

/** Gate P1-2: body pitch clamped to ±MOTION.wade.pitchMax, blended in by the bank proximity `k` (0..1). */
export function wadePitch(pitch: number, k: number): number {
  const W = M.wade;
  return pitch + (Math.max(-W.pitchMax, Math.min(W.pitchMax, pitch)) - pitch) * smooth01(k);
}
