import { ConeGeometry, Matrix4, OctahedronGeometry } from 'three';
import { DEG, fluff, part } from '../../../../species/kit';
import { piece, rigidBody, rigShape, type RigBone, type RigidBody, type Vec3 } from '../../../rigidSkin';
import { OWLET_3D } from '../../../../../../config/look/actors/owlet';
import { ball, down, headParts, lowerBeakParts, owlColors } from '../owl/head';

/**
 * Actor fidelity spec §5.4 (O1–O6): a downy owl chick, fox-local units, feet at the origin, facing +x.
 * An upright egg body, a wide flat-topped head with a pale ringed face plate, big dark eyes with
 * catchlights, a small hooked beak whose lower half opens on a call, two soft ear tufts, folded wing
 * stubs and grey taloned feet.
 */
let C: ReturnType<typeof owlColors>;

const at = (v: Vec3): Matrix4 => new Matrix4().makeTranslation(v[0], v[1], v[2]);
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

const side = (v: Vec3, k: 1 | -1): Vec3 => [v[0], v[1], v[2] * k];

/**
 * The owlet on the bird skeleton (asset contract §6, M9.985 WP-4): every piece weighted 1 to one bone, standing at
 * rest. The egg body rides `body`; each wing stub its `wing_upper_*` (`wing_lower_*` carries nothing on a chick);
 * each taloned foot its `leg_*`; the head with its face plate and upper beak `head`, the lower beak `beak_lower`
 * (decision 11), hinged at `BEAK_HINGE` (all three values, P18). `tail` carries nothing.
 */
export function owletRig(): RigidBody {
  C = owlColors();
  const s = OWLET_3D.HEAD_S;
  const neck: Vec3 = [OWLET_3D.NECK[0], OWLET_3D.NECK[1], OWLET_3D.NECK[2]];
  const hinge = add(neck, [OWLET_3D.BEAK_HINGE[0] * s, OWLET_3D.BEAK_HINGE[1] * s, OWLET_3D.BEAK_HINGE[2] * s]);
  const bones: RigBone[] = [
    { name: 'body', parent: null, at: [0, 0.1, 0] },
    { name: 'head', parent: 'body', at: neck },
    { name: 'beak_lower', parent: 'head', at: hinge },
    { name: 'wing_upper_r', parent: 'body', at: side(OWLET_3D.SHOULDER, 1) },
    { name: 'wing_upper_l', parent: 'body', at: side(OWLET_3D.SHOULDER, -1) },
    { name: 'wing_lower_r', parent: 'wing_upper_r', at: [-0.02, 0.07, 0.08] },
    { name: 'wing_lower_l', parent: 'wing_upper_l', at: [-0.02, 0.07, -0.08] },
    { name: 'leg_r', parent: 'body', at: side(OWLET_3D.HIP, 1) },
    { name: 'leg_l', parent: 'body', at: side(OWLET_3D.HIP, -1) },
    { name: 'tail', parent: 'body', at: [-0.085, 0.06, 0] },
  ];
  const pieces = [
    piece('body', rigShape([part(fluff(ball(9, 5), 0.06, 0.14, 3), 0.088, 0.1, 0.09, 0, 0.1, 0, down(C.belly, C.buff, C.crown, 0.22, 3))])),
    piece('head', rigShape(headParts(s, 11)), at(neck)),
    piece('beak_lower', rigShape(lowerBeakParts(s)), at(hinge)),
  ];
  for (const [k, b] of [
    [1, 'r'],
    [-1, 'l'],
  ] as const) {
    pieces.push(piece(`wing_upper_${b}`, rigShape([part(new OctahedronGeometry(1, 0), 0.06, 0.07, 0.022, -0.012, 0.105, 0.077 * k, down(C.buff, C.crown, C.bar, 0.3, 7), 12 * k * DEG, 0, -12 * DEG)])));
    pieces.push(piece(`leg_${b}`, rigShape([part(new ConeGeometry(0.018, 0.02, 3), 1, 1, 1, 0.03, 0.01, 0.032 * k, C.feet, 0, 0, -90 * DEG)])));
  }
  return rigidBody(bones, pieces, { socket_back: ['body', -0.02, 0.08, 0], socket_head: ['head', 0, 0.12, 0] });
}
