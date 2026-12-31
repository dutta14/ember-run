import { ACTOR_ART } from '../../../config/look/actors/shared';
import { DEG, hash3 } from './kit';
import { smooth01 } from '../colorMath';
import { OWL_MOTION_3D, OWLET_RIDE_3D } from '../../../config/look/actors/owlet';
import { OWLET_IDLE_3D } from '../../../config/look/actors/motion';

/** Owl motion (no geometry): carried-owlet seats, look-arounds, the calling idle and the parent's swoop. */
const OL = ACTOR_ART.OWLET_LOOK;

/**
 * Spec O2: carried owlets stand upright on the fox's shoulders, facing forward, feet at the top of the back
 * (fox-body-local units); seat 2 sits back, smaller and yawed toward the camera so both faces show.
 */
export const RIDE_SEATS = [
  // M96-10: 0.92 → 0.80 seats (× the 1.3 render scale = 1.04× the old riding size; the fox's head and ears stay clear).
  {
    get x(): number {
      return OWLET_RIDE_3D.seats.front.x;
    },
    get y(): number {
      return OWLET_RIDE_3D.seats.front.y;
    },
    get z(): number {
      return OWLET_RIDE_3D.seats.front.z;
    },
    get scale(): number {
      return OL.ride;
    },
    get yaw(): number {
      return OWLET_RIDE_3D.seats.front.yawDeg * DEG;
    },
  },
  {
    get x(): number {
      return OWLET_RIDE_3D.seats.back.x;
    },
    get y(): number {
      return OWLET_RIDE_3D.seats.back.y;
    },
    get z(): number {
      return OWLET_RIDE_3D.seats.back.z;
    },
    get scale(): number {
      return OL.ride * OWLET_RIDE_3D.seats.back.scaleBy;
    },
    get yaw(): number {
      return OWLET_RIDE_3D.seats.back.yawDeg * DEG;
    },
  },
] as const;

/** O5: how much of the fox's pitch / bob the carried owlet's head and body cancel. */
export const RIDE_STEADY = {
  get head(): number {
    return OWLET_RIDE_3D.steady.head;
  },
  get body(): number {
    return OWLET_RIDE_3D.steady.body;
  },
  get bob(): number {
    return OWLET_RIDE_3D.steady.bob;
  },
  get lean(): number {
    return OWLET_RIDE_3D.steady.leanDeg * DEG;
  },
};

/**
 * O5 look-arounds: every 2.5–5 s the head turns 40–70° (toward the camera), 250 ms in, 500 ms hold,
 * 250 ms back. `rest` is the head yaw between looks. Pure function of time and a per-animal salt.
 */
export function lookYaw(t: number, salt: number, rest: number): number {
  const period = OWLET_IDLE_3D.lookYaw.period + OWLET_IDLE_3D.lookYaw.period2 * hash3(salt, 1, 2);
  const ph = (t + salt * 0.731) % period;
  const amp = (OWLET_IDLE_3D.lookYaw.amp + OWLET_IDLE_3D.lookYaw.amp2 * hash3(salt, Math.floor((t + salt * 0.731) / period), 3)) * DEG;
  const k = ph < OWLET_IDLE_3D.lookYaw.k ? ph / OWLET_IDLE_3D.lookYaw.k : ph < OWLET_IDLE_3D.lookYaw.k3 ? 1 : ph < 1 ? 1 - (ph - OWLET_IDLE_3D.lookYaw.k3) / (1 - OWLET_IDLE_3D.lookYaw.k3) : 0;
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
  const call = OWLET_IDLE_3D.callPose.call;
  const settle = OWLET_IDLE_3D.callPose.settle;
  if (age < pre) {
    const e = easeOutCubic(age / pre);
    out.stretch = 1 + OWLET_IDLE_3D.callPose.stretch * e;
    out.lean = OWLET_IDLE_3D.callPose.lean * DEG * e;
    out.headPitch = OWLET_IDLE_3D.callPose.headPitch * DEG * e;
    out.call = 0;
  } else if (age < pre + call) {
    const k = (age - pre) / call;
    const e = easeOutCubic(Math.min(1, k * 2));
    out.stretch = OWLET_IDLE_3D.callPose.stretch2 + OWLET_IDLE_3D.callPose.stretch3 * e;
    out.lean = OWLET_IDLE_3D.callPose.lean2 * DEG + OWLET_IDLE_3D.callPose.lean3 * DEG * e;
    out.headPitch = OWLET_IDLE_3D.callPose.headPitch2 * DEG + OWLET_IDLE_3D.callPose.headPitch3 * DEG * e;
    out.call = Math.sin(Math.PI * Math.min(1, k * OWLET_IDLE_3D.callPose.callMinValues));
  } else if (age < pre + call + settle) {
    const e = easeInOutSine((age - pre - call) / settle);
    out.stretch = OWLET_IDLE_3D.callPose.stretch4 - OWLET_IDLE_3D.callPose.stretch5 * e;
    out.lean = OWLET_IDLE_3D.callPose.lean4 * DEG * (1 - e);
    out.headPitch = OWLET_IDLE_3D.callPose.headPitch4 * DEG * (1 - e);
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

const bez = (u: number, i: 0 | 1 | 2): number => {
  const v = 1 - u;
  return v * v * v * OWL_MOTION_3D.P[0][i] + 3 * v * v * u * OWL_MOTION_3D.P[1][i] + 3 * v * u * u * OWL_MOTION_3D.P[2][i] + u * u * u * OWL_MOTION_3D.P[3][i];
};

/**
 * Wing stroke at swoop time `t`: glide at a 5° dihedral, spread through the pickup, one power beat, then the climb-out
 * beat (P17, design spec §3.5). The power beat ends at the top of its stroke, where the climb starts at the same angle
 * and at rest, its mean and amplitude easing to the climb's over `HOLD_EASE_S`, so it plays inside `OWLET.SWOOP_S`.
 */
function swoopFlap(t: number): number {
  const holdS = ACTOR_ART.OWL_WING.holdS;
  const F = OWLET_IDLE_3D.swoopFlap;
  const b = t - (OWL_MOTION_3D.PICK_S + holdS);
  // M96-10: wings fully spread (flap 0) through the pickup, so the dark leading edge and the fingers read.
  const hold = Math.abs(t - OWL_MOTION_3D.PICK_S);
  if (hold <= holdS) return 0;
  if (b < 0) return F.ret * DEG * Math.min(1, (hold - holdS) / OWL_MOTION_3D.HOLD_EASE_S);
  const beat = OWL_MOTION_3D.BEAT_S;
  if (b < beat) return F.ret * DEG * Math.min(1, b / OWL_MOTION_3D.HOLD_EASE_S) + F.ret3 * DEG * Math.cos((b / beat) * Math.PI * 2) * Math.sin(Math.PI * Math.min(1, b / (2 * beat))) ** F.ret4;
  const c = b - beat;
  const w = smooth01(c / OWL_MOTION_3D.HOLD_EASE_S);
  const mean = F.ret + (F.ret5 - F.ret) * w;
  const amp = F.ret3 + (F.ret6 - F.ret3) * w;
  return (mean + amp * Math.cos((c / F.cosX) * Math.PI * 2)) * DEG;
}

/**
 * Parent-owl swoop at `t` seconds of `total` (design spec §2): a cubic Bézier glide that picks the owlet at
 * 0.5 s. Reduced motion: no arc and no shrinking; the parent fades in standing in front of the owlet
 * (mantling it, wings half open), holds, and fades out once the owlet is hidden behind it.
 */
export function swoopPose(t: number, total: number, reducedMotion: boolean): SwoopPose {
  if (reducedMotion) {
    const fadeIn = Math.min(1, t / OWLET_IDLE_3D.swoopPose.fadeInMinValues);
    const fadeOut = t < OWLET_IDLE_3D.swoopPose.fadeOut ? 1 : Math.max(0, 1 - (t - OWLET_IDLE_3D.swoopPose.fadeOut) / OWLET_IDLE_3D.swoopPose.fadeOutMaxValues2);
    return { px: OWLET_IDLE_3D.swoopPose.px, py: 0, pz: OWLET_IDLE_3D.swoopPose.pz, parent: fadeIn * fadeOut, flap: OWLET_IDLE_3D.swoopPose.flap * DEG, pick: 0, owlet: t < OWLET_IDLE_3D.swoopPose.owlet ? 1 : 0 };
  }
  const u = Math.min(1, Math.max(0, t / total));
  const e = 0.5 - 0.5 * Math.cos(Math.PI * u);
  const tail = Math.min(1, Math.max(0, (total - t) / OWLET_IDLE_3D.swoopPose.tailMaxValues));
  return { px: bez(e, 0), py: bez(e, 1), pz: bez(e, 2), parent: tail, flap: swoopFlap(t), pick: Math.min(1, Math.max(0, (t - OWL_MOTION_3D.PICK_S) / OWLET_IDLE_3D.swoopPose.pick.maxValues)), owlet: tail };
}
