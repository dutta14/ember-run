import { BoxGeometry, CircleGeometry, Color, ConeGeometry, OctahedronGeometry, SphereGeometry, type BufferGeometry } from 'three';
import { ACTOR_ART } from '../../../config/look/actors/shared';
import { mergeOwned } from '../geometry';
import { DEG, fluff, hash3, ico, lin, part, shape, type Painter, type Shape } from './kit';
import type { FollowerParts, Limb } from './types';
import { OWLET_3D, OWLET_COLORS_3D, OWLET_POSE_3D } from '../../../config/look/actors/owlet';
import { PALETTE } from '../../../config/look/palette';

/**
 * Actor fidelity spec §5.4 (O1–O6): a downy owl chick, fox-local units, feet at the origin, facing +x.
 * An upright egg body, a wide flat-topped head with a pale ringed facial disc, big dark eyes with
 * catchlights, a small hooked beak whose lower half opens on a call, two soft ear tufts, folded wing
 * stubs and grey taloned feet. The head is its own limb so it can hold level and look around.
 */
const OL = ACTOR_ART.OWLET_LOOK;
const OW = ACTOR_ART.OWL_WING;
/** Filled from config each time the actor is built (decision 28), so a live edit shows on the next build. */
export function owletColors() {
  return {
    // M4.5 art review N7: grey-brown down (#7a6a58), not cream, so the pale facial disc and dark eyes carry the read.
    belly: lin(OWLET_COLORS_3D.belly),
    buff: lin(OWLET_COLORS_3D.buff),
    crown: lin(OWLET_COLORS_3D.crown),
    bar: lin(OWLET_COLORS_3D.bar),
    // M96-10: a paler disc (L* 86) is the lightest mass on the bird.
    disc: lin(OL.disc),
    rim: lin(OWLET_COLORS_3D.rim),
    pupil: lin(OWLET_COLORS_3D.pupil),
    glint: lin(OWLET_COLORS_3D.glint),
    beak: lin(OWLET_COLORS_3D.beak),
    beakLo: lin(OWLET_COLORS_3D.beakLo),
    feet: lin(OWLET_COLORS_3D.feet),
    back: lin(PALETTE.FIXED.owlBack),
    backBar: lin(OWLET_COLORS_3D.backBar),
    under: lin(OWLET_COLORS_3D.under),
    tuft: lin(OL.tuftCol),
    edge: lin(OW.edge),
    primary: lin(OW.primary),
    tip: lin(OW.tip),
  };
}
let C: ReturnType<typeof owletColors>;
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
      anchors: [[OWLET_3D.BEAK_HINGE[0] * s, OWLET_3D.BEAK_HINGE[1] * s, 0]],
      pose: (_i, _j, p, out) => out.set(0, 0, OWLET_POSE_3D.headLimb.lower.pose.setZ * DEG * p.call),
    },
  };
};

export const owlet: FollowerParts = {
  body: () => {
    C = owletColors();
    return owletBody();
  },
  limbs: () => {
    C = owletColors();
    return [headLimb(OWLET_3D.HEAD_S, 11, OWLET_3D.NECK)];
  },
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

/** M96-10: the dark leading edge card (0.014 thick, 0.02 deep) along the front of the arm / hand. */
const leadingEdge = (x: number, z: number, len: number): BufferGeometry => part(new BoxGeometry(1, 1, 1), 0.02, 0.014, len, x, 0, z, C.edge);
/** M96-10: dark primaries with paler tips (the outer end, local +z). */
const primaryPaint: Painter = (_x, _y, z) => (z > 0.5 ? C.tip : C.primary);
function wingArm(): Shape {
  return shape([part(fluff(ico(1), 0.05, 0, 21), 0.075, 0.014, OWLET_3D.ARM / 2 + 0.01, -0.02, 0, OWLET_3D.ARM / 2, barred(C.back, C.backBar, 'z', 0.04)), leadingEdge(0.05, OWLET_3D.ARM / 2, OWLET_3D.ARM)]);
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
      anchors: [[0, 0, OWLET_3D.ARM]],
      // The hand lags the arm, so the wing curves through each stroke.
      pose: (i, _j, p, out) => out.set((side(i) > 0 ? -1 : 1) * OWLET_POSE_3D.wings.lower.pose.setX * p.flap, 0, 0),
    },
  };
};

/** The parent owl (A2 swoop): not a follower species, ~2.2× the owlet, barred back, real fingered wings. */
export const parentOwl: FollowerParts = {
  body: () => {
    C = owletColors();
    return parentBody();
  },
  limbs: () => {
    C = owletColors();
    return [wings()];
  },
};
