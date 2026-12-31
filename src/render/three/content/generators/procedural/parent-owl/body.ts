import { BoxGeometry, ConeGeometry, OctahedronGeometry, type BufferGeometry, type Color } from 'three';
import { ACTOR_ART } from '../../../../../../config/look/actors/shared';
import { DEG, fluff, hash3, ico, part, shape, type Painter, type Shape } from '../../../../species/kit';
import type { FollowerParts, Limb } from '../../../../species/types';
import { OWLET_3D, OWLET_POSE_3D } from '../../../../../../config/look/actors/owlet';
import { head, owlColors } from '../owl/head';

const OW = ACTOR_ART.OWL_WING;
let C: ReturnType<typeof owlColors>;

/* The parent owl (P1–P3). */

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
    C = owlColors();
    return parentBody();
  },
  limbs: () => {
    C = owlColors();
    return [wings()];
  },
};
