import { ConeGeometry, OctahedronGeometry } from 'three';
import { DEG, fluff, part, shape, type Shape } from '../../../../species/kit';
import type { FollowerParts, Limb } from '../../../../species/types';
import { OWLET_3D, OWLET_POSE_3D } from '../../../../../../config/look/actors/owlet';
import { ball, down, head, lowerBeak, owlColors } from '../owl/head';

/**
 * Actor fidelity spec §5.4 (O1–O6): a downy owl chick, fox-local units, feet at the origin, facing +x.
 * An upright egg body, a wide flat-topped head with a pale ringed facial disc, big dark eyes with
 * catchlights, a small hooked beak whose lower half opens on a call, two soft ear tufts, folded wing
 * stubs and grey taloned feet. The head is its own limb so it can hold level and look around.
 */
let C: ReturnType<typeof owlColors>;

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
    C = owlColors();
    return owletBody();
  },
  limbs: () => {
    C = owlColors();
    return [headLimb(OWLET_3D.HEAD_S, 11, OWLET_3D.NECK)];
  },
};
