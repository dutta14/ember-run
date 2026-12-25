import { BoxGeometry, CircleGeometry, Color, ConeGeometry, OctahedronGeometry, SphereGeometry, type BufferGeometry } from 'three';
import { ACTOR_ART } from '../../../config/art/actors';
import { FIXED } from '../../shared/palette';
import { mergeOwned } from '../geometry';
import { DEG, fluff, hash3, ico, lin, part, shape, type Painter, type Shape } from './kit';
import type { ActorBuilder, Limb } from './types';

/**
 * Actor fidelity spec §5.4 (O1–O6): a downy owl chick, fox-local units, feet at the origin, facing +x.
 * An upright egg body, a wide flat-topped head with a pale ringed facial disc, big dark eyes with
 * catchlights, a small hooked beak whose lower half opens on a call, two soft ear tufts, folded wing
 * stubs and grey taloned feet. The head is its own limb so it can hold level and look around.
 */
const OL = ACTOR_ART.OWLET_LOOK;
const OW = ACTOR_ART.OWL_WING;
const C = {
  // M4.5 art review N7: grey-brown down (#7a6a58), not cream, so the pale facial disc and dark eyes carry the read.
  belly: lin(0x9a8a76),
  buff: lin(0x7a6a58),
  crown: lin(0x5e5042),
  bar: lin(0x4a3c30),
  // M96-10: a paler disc (L* 86) is the lightest mass on the bird.
  disc: lin(OL.disc),
  rim: lin(0x2e221a),
  pupil: lin(0x120c08),
  glint: lin(0xfff8ec),
  beak: lin(0x4a423c),
  beakLo: lin(0x5c544c),
  feet: lin(0x7a7068),
  back: lin(FIXED.owlBack),
  backBar: lin(0x4a3a2c),
  under: lin(0xd8ccb8),
  tuft: lin(OL.tuftCol),
  edge: lin(OW.edge),
  primary: lin(OW.primary),
  tip: lin(OW.tip),
};
const tmp = new Color();

/** The 3-band down gradient (O4): light belly → buff → darker crown, with soft hashed mottling. */
const down =
  (lo: Color, mid: Color, hi: Color, mottle: number, salt: number): Painter =>
  (x, y, z, nx) => {
    const t = Math.min(1, Math.max(0, (y + 0.2) / 1.1));
    tmp.copy(lo).lerp(mid, Math.min(1, t * 2)).lerp(hi, Math.max(0, t * 2 - 1));
    // Pale front (breast) fading round to the flanks.
    if (nx > 0.2 && y < 0.5) tmp.lerp(lo, Math.min(1, (nx - 0.2) * 1.5) * 0.6);
    const h = hash3(x, y, z, salt);
    tmp.multiplyScalar(1 + (h - 0.5) * 0.16 - (h > 1 - mottle ? 0.18 : 0));
    return tmp.clone();
  };

/** A shallow dome whose pole faces +x (a facial disc), unit radius. */
const dome = (): BufferGeometry => new SphereGeometry(1, 8, 3, 0, Math.PI * 2, 0, Math.PI / 2);
/** Pale disc fading to the dark rim at its edge (painted, so the ring costs no triangles). */
// M96-10: a thinner rim ramp, so the pale face is larger.
const discPaint: Painter = (_x, y) => tmp.copy(C.rim).lerp(C.disc, Math.min(1, Math.max(0, (y - OL.rim[0]) / OL.rim[1]))).clone();
/** A low-poly ball (`w`×`h` segments) for small fluffy parts, cheaper than ico(1). */
const ball = (w: number, h: number): BufferGeometry => new SphereGeometry(1, w, h);

/** Head geometry, pivot at the neck (O1: 0.16 wide × 0.10 tall, flat on top; O3 disc, eyes, beak). */
function head(s: number, salt: number): Shape {
  const parts = [
    part(fluff(ball(8, 4), 0.07, 0, salt), 0.072 * s, 0.06 * s, 0.083 * s, 0, 0.045 * s, 0, down(C.belly, C.buff, C.crown, 0.3, salt)),
    // Pale disc with a dark rim (the ringed disc is what reads "owl" at 1×).
    part(dome(), 0.026 * s, OL.discR[0] * s, OL.discR[1] * s, 0.05 * s, 0.042 * s, 0, discPaint, 0, 0, -90 * DEG),
    // Hooked upper beak, pointing down and forward.
    part(new ConeGeometry(0.011 * s, 0.028 * s, 3), 1, 1, 1, 0.083 * s, 0.026 * s, 0, C.beak, 0, 0, 156 * DEG),
  ];
  for (const side of [1, -1] as const) {
    const ry = (90 - 24 * side) * DEG;
    const ex = 0.076 * s;
    const ez = OL.eyeZ * side * s;
    // Big dark eyes (owlet chicks read by their black eyes and the catchlight, not an iris ring).
    parts.push(part(new CircleGeometry(OL.pupilR * s, 9), 1, 1, 1, ex + 0.006 * s, 0.05 * s, ez + 0.002 * side * s, C.pupil, 0, ry, 0));
    parts.push(part(new CircleGeometry(0.012 * s, 5), 1, 1, 1, ex + 0.01 * s, 0.063 * s, ez + 0.008 * side * s, C.glint, 0, ry, 0));
    // Ear tufts: M96-10 taller, darker and splayed 26° so the tips clear the crown and the head reads as two points.
    parts.push(part(new ConeGeometry(OL.tuft[0] * s, OL.tuft[1] * s, 3), 1, 1, 0.6, 0.01 * s, OL.tuftY * s, 0.045 * side * s, C.tuft, OL.tuftSplay * side * DEG, 0, 8 * DEG));
  }
  return shape(parts);
}

/** The lower mandible: a separate small cone that swings open on a call (O6). */
function lowerBeak(s: number): BufferGeometry {
  return mergeOwned([part(new ConeGeometry(0.008 * s, 0.017 * s, 3), 1, 1, 1, 0.002 * s, -0.008 * s, 0, C.beakLo, 0, 0, 160 * DEG)]);
}

/** The chick's body: an upright fluffy egg, folded wing stubs and two taloned feet. */
function owletBody(): Shape {
  const parts = [part(fluff(ball(9, 5), 0.06, 0.14, 3), 0.088, 0.1, 0.09, 0, 0.1, 0, down(C.belly, C.buff, C.crown, 0.22, 3))];
  for (const side of [1, -1] as const) {
    parts.push(part(new OctahedronGeometry(1, 0), 0.06, 0.07, 0.022, -0.012, 0.105, 0.077 * side, down(C.buff, C.crown, C.bar, 0.3, 7), 12 * side * DEG, 0, -12 * DEG));
    parts.push(part(new ConeGeometry(0.018, 0.02, 3), 1, 1, 1, 0.03, 0.01, 0.032 * side, C.feet, 0, 0, -90 * DEG));
  }
  return shape(parts);
}

/** Head pivot on the chick's body. */
const NECK = [0.006, 0.165, 0] as const;
/** O1: the chick is top-heavy, its head as wide as its body, so the face reads at gameplay zoom. */
const HEAD_S = 1.3;
/** Lower beak hinge in head-local space. */
const BEAK_HINGE = [0.08, 0.03, 0] as const;

const headLimb = (s: number, salt: number, neck: readonly [number, number, number]): Limb => {
  const h = head(s, salt);
  const lo = lowerBeak(s);
  return {
    geo: h.geo,
    hull: h.hull,
    anchors: [neck],
    pose: (_i, p, out) => out.set(0, p.headYaw, p.headPitch),
    lower: {
      geo: lo,
      hull: null,
      anchors: [[BEAK_HINGE[0] * s, BEAK_HINGE[1] * s, 0]],
      pose: (_i, _j, p, out) => out.set(0, 0, -25 * DEG * p.call),
    },
  };
};

const owletBase: ActorBuilder = {
  body: owletBody,
  limbs: () => [headLimb(HEAD_S, 11, NECK)],
  // M96-10: rendered ×1.3 so the face reads at gameplay zoom (render only; the sim is untouched).
  scale: OL.scale / 1.5,
  cadence: ACTOR_ART.MOTION.cadence.owlet,
  air: ACTOR_ART.MOTION.air.owlet,
  hop: 0.02,
  squash: true,
  lanes: [0.3],
  top: 0.32,
  foldDrop: 0,
  // M4.5 A2 fix: own look row (small contour on the grey-brown down) instead of the default.
  look: { contour: 'small', coat: 0x7a6a58, length: 0.22, lift: ACTOR_ART.LOOK.liftBy.owlet, senseW: 0.5 },
};

// ───────────────────────────── parent owl (P1–P3) ─────────────────────────────

/** Barred feathers: owl-brown with darker bars every ~0.04 u across the span, pale trailing edge. */
const barred =
  (base: Color, bar: Color, axis: 'x' | 'z', period: number): Painter =>
  (x, y, z) => {
    const u = axis === 'x' ? x : z;
    const k = Math.sin((u / period) * Math.PI * 2 + y * 3) > 0.55;
    return (k ? bar : base).clone().multiplyScalar(0.94 + 0.12 * hash3(x, y, z, 9));
  };

/** Wing: arm card from the shoulder (along +z), the hand segment carries 5 separate primaries. */
const ARM = 0.17;
/** M96-10: the dark leading edge card (0.014 thick, 0.02 deep) along the front of the arm / hand. */
const leadingEdge = (x: number, z: number, len: number): BufferGeometry => part(new BoxGeometry(1, 1, 1), 0.02, 0.014, len, x, 0, z, C.edge);
/** M96-10: dark primaries with paler tips (the outer end, local +z). */
const primaryPaint: Painter = (_x, _y, z) => (z > 0.5 ? C.tip : C.primary);
function wingArm(): Shape {
  return shape([part(fluff(ico(1), 0.05, 0, 21), 0.075, 0.014, ARM / 2 + 0.01, -0.02, 0, ARM / 2, barred(C.back, C.backBar, 'z', 0.04)), leadingEdge(0.05, ARM / 2, ARM)]);
}
function wingHand(): Shape {
  const parts = [part(ico(0), 0.07, 0.012, 0.07, -0.03, 0, 0.06, barred(C.back, C.backBar, 'z', 0.04)), leadingEdge(0.035, 0.05, 0.11)];
  for (let k = 0; k < 5; k++) {
    // Fingered tip: five long primaries fanned from the leading edge back (M96-10: wider fan, gaps between the fingers).
    const a = (OW.fan[0] + k * OW.fan[1]) * DEG;
    const len = 0.13 - k * 0.012;
    parts.push(part(new OctahedronGeometry(1, 0), OW.primaryW, 0.006, len / 2, 0.02 - k * 0.024 - Math.sin(a) * len * 0.5, 0, 0.11 + Math.cos(a) * len * 0.45, primaryPaint, 0, a, 0));
  }
  return shape(parts);
}

function parentBody(): Shape {
  const s = 1;
  const parts = [
    // Adult: a longer, less round body, a longer tail, talons forward for the pickup.
    part(fluff(ico(1), 0.04, 0.06, 31), 0.1, 0.075, 0.07, -0.01, 0.11, 0, (x, y, z, nx, ny) => (ny < -0.3 || nx > 0.5 ? C.under.clone().multiplyScalar(0.92 + 0.12 * hash3(x, y, z, 2)) : barred(C.back, C.backBar, 'x', 0.05)(x, y, z, nx, ny, 0))),
    part(new ConeGeometry(0.05, 0.13, 5), 1, 1, 0.45, -0.15, 0.1, 0, barred(C.back, C.backBar, 'x', 0.03), 0, 0, 100 * DEG),
  ];
  for (const side of [1, -1] as const) {
    parts.push(part(new ConeGeometry(0.008, 0.05, 4), 1, 1, 1, 0.05, 0.03, 0.022 * side, C.feet, 0, 0, 120 * DEG));
  }
  const h = head(0.85 * s, 41);
  h.hull.dispose();
  return shape([...parts, h.geo.translate(0.06, 0.14, 0)]);
}

const wings = (): Limb => {
  const arm = wingArm();
  const hand = wingHand();
  const side = (i: number): number => (i === 0 ? 1 : -1);
  return {
    geo: arm.geo,
    hull: null,
    // The far wing is the near one turned over (π about x): same leading edge, mirrored in z.
    anchors: [
      [0, 0.15, 0.05],
      [0, 0.15, -0.05],
    ],
    pose: (i, p, out) => out.set(side(i) > 0 ? -p.flap : Math.PI + p.flap, 0, 0),
    lower: {
      geo: hand.geo,
      hull: null,
      anchors: [[0, 0, ARM]],
      // The hand lags the arm, so the wing curves through each stroke.
      pose: (i, _j, p, out) => out.set((side(i) > 0 ? -1 : 1) * 0.55 * p.flap, 0, 0),
    },
  };
};

/** The parent owl (A2 swoop): not a follower species, ~2.2× the owlet, barred back, real fingered wings. */
export const parentOwl: ActorBuilder = {
  ...owletBase,
  body: parentBody,
  limbs: () => [wings()],
  // M96-10: its absolute size is unchanged by the owlet's ×1.3 render scale.
  scale: (1 / 1.5) * 2.2,
  // Its own look (no rim lift: the swoop is airborne, the lower-leg rim has no ground to lift from).
  look: { contour: 'large', coat: ACTOR_ART.LOOK.parentCoat, length: 1 },
};

export const owlet: ActorBuilder = { ...owletBase, parent: parentOwl };

/**
 * Spec O2: carried owlets stand upright on the fox's shoulders, facing forward, feet at the top of the back
 * (fox-body-local units); seat 2 sits back, smaller and yawed toward the camera so both faces show.
 */
export const RIDE_SEATS = [
  // M96-10: 0.92 → 0.80 seats (× the 1.3 render scale = 1.04× the old riding size; the fox's head and ears stay clear).
  { x: 0.06, y: 0.555, z: 0, scale: OL.ride, yaw: -42 * DEG },
  { x: -0.11, y: 0.55, z: 0.03, scale: OL.ride * 0.92, yaw: -55 * DEG },
] as const;

/** O5: how much of the fox's pitch / bob the carried owlet's head and body cancel. */
export const RIDE_STEADY = { head: 0.9, body: 0.55, bob: 0.7, lean: 6 * DEG } as const;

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
export const CALL_OPEN_S = 0.15;

const easeOutCubic = (k: number): number => 1 - (1 - k) ** 3;
const easeInOutSine = (k: number): number => 0.5 - 0.5 * Math.cos(Math.PI * k);

export function callPose(age: number, out: CallPose): CallPose {
  const pre = CALL_OPEN_S;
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

const P = [
  [-3, 7, -6],
  [-1, 1.2, -2],
  [1.5, 0.6, -1],
  [5, 8, -9],
] as const;
const PICK_S = 0.5;
/** P3: two 0.28 s wingbeats, after the M96-10 spread-wing hold at the pickup (± OWL_WING.holdS). */
const BEAT_S = 0.28;
const HOLD_S = ACTOR_ART.OWL_WING.holdS;
const BEATS_AT = PICK_S + HOLD_S;
/** Glide dihedral eases to flat over this long either side of the hold (no snap). */
const HOLD_EASE_S = 0.1;

const bez = (u: number, i: 0 | 1 | 2): number => {
  const v = 1 - u;
  return v * v * v * P[0][i] + 3 * v * v * u * P[1][i] + 3 * v * u * u * P[2][i] + u * u * u * P[3][i];
};

/** Wing stroke at swoop time `t`: glide at a 5° dihedral, two full beats, then a shallow climb-out beat. */
function swoopFlap(t: number): number {
  const b = t - BEATS_AT;
  // M96-10: wings fully spread (flap 0) through the pickup, so the dark leading edge and the fingers read.
  const hold = Math.abs(t - PICK_S);
  if (hold <= HOLD_S) return 0;
  if (b < 0) return 5 * DEG * Math.min(1, (hold - HOLD_S) / HOLD_EASE_S);
  if (b < 2 * BEAT_S) return 5 * DEG * Math.min(1, b / HOLD_EASE_S) + 50 * DEG * Math.cos((b / BEAT_S) * Math.PI * 2) * Math.sin(Math.PI * Math.min(1, b / (2 * BEAT_S))) ** 0.3;
  if (b >= 2 * BEAT_S) return 8 * DEG + 22 * DEG * Math.cos(((b - 2 * BEAT_S) / 0.36) * Math.PI * 2);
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
  return { px: bez(e, 0), py: bez(e, 1), pz: bez(e, 2), parent: tail, flap: swoopFlap(t), pick: Math.min(1, Math.max(0, (t - PICK_S) / 0.1)), owlet: tail };
}
