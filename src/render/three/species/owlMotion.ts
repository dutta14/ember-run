import { ACTOR_ART } from '../../../config/look/actors/shared';
import { DEG, hash3 } from './kit';
import { OWL_MOTION_3D, OWLET_RIDE_3D } from '../../../config/look/actors/owlet';

/** Owl motion (no geometry): carried-owlet seats, look-arounds, the calling idle and the parent's swoop. */
const OL = ACTOR_ART.OWLET_LOOK;

/**
 * Spec O2: carried owlets stand upright on the fox's shoulders, facing forward, feet at the top of the back
 * (fox-body-local units); seat 2 sits back, smaller and yawed toward the camera so both faces show.
 */
export const RIDE_SEATS = [
  // M96-10: 0.92 → 0.80 seats (× the 1.3 render scale = 1.04× the old riding size; the fox's head and ears stay clear).
  { x: OWLET_RIDE_3D.seats.front.x, y: OWLET_RIDE_3D.seats.front.y, z: OWLET_RIDE_3D.seats.front.z, scale: OL.ride, yaw: OWLET_RIDE_3D.seats.front.yawDeg * DEG },
  { x: OWLET_RIDE_3D.seats.back.x, y: OWLET_RIDE_3D.seats.back.y, z: OWLET_RIDE_3D.seats.back.z, scale: OL.ride * OWLET_RIDE_3D.seats.back.scaleBy, yaw: OWLET_RIDE_3D.seats.back.yawDeg * DEG },
] as const;

/** O5: how much of the fox's pitch / bob the carried owlet's head and body cancel. */
export const RIDE_STEADY = { head: OWLET_RIDE_3D.steady.head, body: OWLET_RIDE_3D.steady.body, bob: OWLET_RIDE_3D.steady.bob, lean: OWLET_RIDE_3D.steady.leanDeg * DEG } as const;

/**
 * O5 look-arounds: every 2.5–5 s the head turns 40–70° (toward the camera), 250 ms in, 500 ms hold,
 * 250 ms back. `rest` is the head yaw between looks. Pure function of time and a per-animal salt.
 */
export function lookYaw(t: number, salt: number, rest: number): number {
  const period = 2.5 + 2.5 * hash3(salt, 1, 2);
  const ph = (t + salt * 0.731) % period;
  const amp = (40 + 30 * hash3(salt, Math.floor((t + salt * 0.731) / period), 3)) * DEG;
  const k = ph < 0.25 ? ph / 0.25 : ph < 0.75 ? 1 : ph < 1 ? 1 - (ph - 0.75) / 0.25 : 0;
  const e = k * k * (3 - 2 * k);
  return rest - amp * e;
}

/** O6 calling idle, from the call clock `age` (s since this cycle started; the beak opens at `CALL_OPEN_S`). */
export interface CallPose {
  /** Vertical stretch (1 = rest), from the down puffing and the stretch up. */
  stretch: number;
  /** Body lean (rad, + leans back). */
  lean: number;
  headPitch: number;
  /** Beak 0..1. */
  call: number;
}

const easeOutCubic = (k: number): number => 1 - (1 - k) ** 3;
const easeInOutSine = (k: number): number => 0.5 - 0.5 * Math.cos(Math.PI * k);

export function callPose(age: number, out: CallPose): CallPose {
  const pre = OWL_MOTION_3D.CALL_OPEN_S;
  const call = 0.22;
  const settle = 0.4;
  if (age < pre) {
    const e = easeOutCubic(age / pre);
    out.stretch = 1 + 0.06 * e;
    out.lean = -10 * DEG * e;
    out.headPitch = -6 * DEG * e;
    out.call = 0;
  } else if (age < pre + call) {
    const k = (age - pre) / call;
    const e = easeOutCubic(Math.min(1, k * 2));
    out.stretch = 1.06 + 0.06 * e;
    out.lean = -10 * DEG + 14 * DEG * e;
    out.headPitch = -6 * DEG + 24 * DEG * e;
    out.call = Math.sin(Math.PI * Math.min(1, k * 1.15));
  } else if (age < pre + call + settle) {
    const e = easeInOutSine((age - pre - call) / settle);
    out.stretch = 1.12 - 0.12 * e;
    out.lean = 4 * DEG * (1 - e);
    out.headPitch = 18 * DEG * (1 - e);
    out.call = 0;
  } else {
    out.stretch = 1;
    out.lean = 0;
    out.headPitch = 0;
    out.call = 0;
  }
  return out;
}

interface SwoopPose {
  /** Parent offset from the owlet's ground spot (m), and its opacity 0..1 (a dithered fade). */
  px: number;
  py: number;
  pz: number;
  parent: number;
  /** Wing stroke (rad, + up): a 5° glide, two deep beats at the pickup, then a lighter climb. */
  flap: number;
  /** How far the owlet has moved from the ground to the talons (0..1, a 100 ms pick), and its size 0..1. */
  pick: number;
  owlet: number;
}

const HOLD_S = ACTOR_ART.OWL_WING.holdS;
const BEATS_AT = OWL_MOTION_3D.PICK_S + HOLD_S;

const bez = (u: number, i: 0 | 1 | 2): number => {
  const v = 1 - u;
  return v * v * v * OWL_MOTION_3D.P[0][i] + 3 * v * v * u * OWL_MOTION_3D.P[1][i] + 3 * v * u * u * OWL_MOTION_3D.P[2][i] + u * u * u * OWL_MOTION_3D.P[3][i];
};

/** Wing stroke at swoop time `t`: glide at a 5° dihedral, two full beats, then a shallow climb-out beat. */
function swoopFlap(t: number): number {
  const b = t - BEATS_AT;
  // M96-10: wings fully spread (flap 0) through the pickup, so the dark leading edge and the fingers read.
  const hold = Math.abs(t - OWL_MOTION_3D.PICK_S);
  if (hold <= HOLD_S) return 0;
  if (b < 0) return 5 * DEG * Math.min(1, (hold - HOLD_S) / OWL_MOTION_3D.HOLD_EASE_S);
  if (b < 2 * OWL_MOTION_3D.BEAT_S) return 5 * DEG * Math.min(1, b / OWL_MOTION_3D.HOLD_EASE_S) + 50 * DEG * Math.cos((b / OWL_MOTION_3D.BEAT_S) * Math.PI * 2) * Math.sin(Math.PI * Math.min(1, b / (2 * OWL_MOTION_3D.BEAT_S))) ** 0.3;
  if (b >= 2 * OWL_MOTION_3D.BEAT_S) return 8 * DEG + 22 * DEG * Math.cos(((b - 2 * OWL_MOTION_3D.BEAT_S) / 0.36) * Math.PI * 2);
  return 5 * DEG;
}

/**
 * Parent-owl swoop at `t` seconds of `total` (design spec §2): a cubic Bézier glide that picks the owlet at
 * 0.5 s. Reduced motion: no arc and no shrinking; the parent fades in standing in front of the owlet
 * (mantling it, wings half open), holds, and fades out once the owlet is hidden behind it.
 */
export function swoopPose(t: number, total: number, reducedMotion: boolean): SwoopPose {
  if (reducedMotion) {
    const fadeIn = Math.min(1, t / 0.3);
    const fadeOut = t < 0.75 ? 1 : Math.max(0, 1 - (t - 0.75) / 0.4);
    return { px: 0.05, py: 0, pz: 0.35, parent: fadeIn * fadeOut, flap: 35 * DEG, pick: 0, owlet: t < 0.6 ? 1 : 0 };
  }
  const u = Math.min(1, Math.max(0, t / total));
  const e = 0.5 - 0.5 * Math.cos(Math.PI * u);
  const tail = Math.min(1, Math.max(0, (total - t) / 0.25));
  return { px: bez(e, 0), py: bez(e, 1), pz: bez(e, 2), parent: tail, flap: swoopFlap(t), pick: Math.min(1, Math.max(0, (t - OWL_MOTION_3D.PICK_S) / 0.1)), owlet: tail };
}
