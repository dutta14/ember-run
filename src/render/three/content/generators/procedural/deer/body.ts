import { BoxGeometry, CircleGeometry, Color, ConeGeometry, CylinderGeometry, OctahedronGeometry } from 'three';
import { ACTOR_ART } from '../../../../../../config/look/actors/shared';
import { airKey } from '../../../../species/gait';
import { DEG, ico, lin, loft, smooth, part, shape, type LoftPainter, type Painter, type Shape } from '../../../../species/kit';
import { deerHeadX, deerHeadY, NECK_UP } from '../../../../species/deerFrame';
import type { FollowerParts, Limb, LimbPose } from '../../../../species/types';
import { DEER_3D, DEER_FRAME_3D, DEER_COLORS_3D, DEER_POSE_3D } from '../../../../../../config/look/actors/deer';
import { PALETTE } from '../../../../../../config/look/palette';

/**
 * Design spec §1: a low-poly doe in fox-local units (the rabbit render scale is 1.5× the fox's, hence `scale`).
 * Owner M4: same "grounded stylized" form as the fox: deep chest, tucked waist, haunch, a neck rising ~55°,
 * a tapered head with large ears, and jointed legs (forearm + cannon, a backward hind hock, dark hooves).
 */
/**
 * Spec D3: dorsal #94704c, flank #bc9a72 (the M4 coat), ventral #efe6d8; white throat, rump, eye ring, muzzle band.
 * Filled from config each time the actor is built (decision 28), so a live edit shows on the next build.
 */
export function deerColors() {
  // M4.5 art review A4: back #8a5a3a → flank #c9a27a, belly #e8dcc8 only below 35% of the body height.
  const coat = lin(DEER_3D.coat);
  return {
    coat,
    // M4.5 final pass: a darker back for more value separation from the flank under fire light.
    back: lin(DEER_COLORS_3D.back),
    side: coat.clone().lerp(new Color(PALETTE.FIXED.foxCream), DEER_COLORS_3D.sideCreamMix),
    belly: lin(DEER_COLORS_3D.belly),
    white: lin(DEER_COLORS_3D.white),
    earIn: lin(DEER_COLORS_3D.earIn),
    earRim: lin(DEER_COLORS_3D.earRim),
    hoof: lin(DEER_COLORS_3D.hoof),
    // M4.5 final pass: lower leg / hock tone (lighter than the back) and the pale inner leg.
    shank: lin(DEER_COLORS_3D.shank),
    inner: lin(DEER_COLORS_3D.inner),
    nose: lin(DEER_COLORS_3D.nose),
    eye: lin(DEER_COLORS_3D.eye),
    glint: lin(DEER_COLORS_3D.glint),
  };
}
let C: ReturnType<typeof deerColors>;
const tmp = new Color();

/** Dorsal → flank → ventral by normal, blended (soft-edged, never a hard paint line) so it follows each part's curve. */
const coatPaint: Painter = (_x, _y, _z, _nx, ny) =>
  tmp
    .copy(C.coat)
    .lerp(C.back, smooth(0.3, 0.8, ny))
    .lerp(C.side, smooth(-0.05, -0.35, ny))
    .lerp(C.belly, smooth(-0.4, -0.75, ny))
    .clone();

const AIR = ACTOR_ART.MOTION.air.deer.legs;

/** Resting gaskin slope (backward) and the cannon's matching forward angle: the hock points back. */
const hock = (): number => DEER_POSE_3D.hockDeg * DEG;

/**
 * D5: torso colour by height through the body (y 0.5 belly … 0.9 withers), not by each part's normal, so the
 * zones run as continuous soft bands: a dark dorsal saddle, the warm flank, a cream belly below 35%, and a
 * white rump patch feathered into the haunch.
 */
const torsoPaint: LoftPainter = (x, y, _z, nx) => {
  const h = (y - 0.5) / 0.4;
  tmp.copy(C.coat).lerp(C.back, smooth(0.3, 0.8, h)).lerp(C.belly, smooth(0.35, 0.15, h));
  return tmp.lerp(C.white, smooth(-0.28, -0.37, x) * smooth(-0.1, -0.5, nx) * smooth(0.95, 0.5, h));
};

function deerBody(): Shape {
  // Spine rings rump → haunch → tucked waist → deep chest → withers [x, y, z, vertical r, depth r].
  const torso = loft(
    [
      [-0.4, 0.73, 0, 0.05, 0.045],
      [-0.355, 0.725, 0, 0.14, 0.105],
      [-0.24, 0.715, 0, 0.175, 0.135],
      [-0.1, 0.705, 0, 0.145, 0.115],
      [0.04, 0.69, 0, 0.165, 0.125],
      [0.17, 0.68, 0, 0.2, 0.14],
      [0.28, 0.71, 0, 0.165, 0.115],
      [0.34, 0.75, 0, 0.08, 0.07],
    ],
    9,
    torsoPaint,
    0.035,
  );
  return shape([
    torso,
    // Short tail, dark on top, white underneath.
    part(new ConeGeometry(0.035, 0.11, 5), 1, 1, 0.7, -0.42, 0.8, 0, (_x, _y, _z, nx) => (nx > 0.2 ? C.white : C.back), 0, 0, 60 * DEG),
  ]);
}

/** Neck + head, pivoting at the shoulders (head bob); ears hang off it as a jointed segment. */
function deerNeck(): Shape {
  const nx = Math.cos(NECK_UP);
  const ny = Math.sin(NECK_UP);
  const hx = deerHeadX();
  const hy = deerHeadY();
  const parts = [
    part(new CylinderGeometry(0.06, 0.14, DEER_FRAME_3D.NECK_LEN + 0.08, 7, 1), 1, 1, 0.8, (nx * DEER_FRAME_3D.NECK_LEN) / 2, (ny * DEER_FRAME_3D.NECK_LEN) / 2, 0, (_x, _y, _z, nnx) => tmp.copy(C.coat).lerp(C.back, smooth(0.1, -0.6, nnx)).lerp(C.side, smooth(0.4, 0.8, nnx)).clone(), 0, 0, NECK_UP - 90 * DEG),
    // White throat patch under the jaw (D6: large enough to read at 1×).
    part(ico(0), 0.05, 0.08, 0.06, nx * DEER_FRAME_3D.NECK_LEN + 0.03, ny * DEER_FRAME_3D.NECK_LEN - 0.05, 0, (_x, _y, _z, nnx) => tmp.copy(C.coat).lerp(C.white, smooth(-0.1, 0.5, nnx)).clone(), 0, 0, -30 * DEG),
    // Skull and a tapered muzzle angled down; the muzzle has a pale band behind the dark nose (D3).
    part(ico(), 0.095, 0.075, 0.065, hx - 0.01, hy - 0.03, 0, (_x, _y, _z, _nx, nny) => tmp.copy(C.coat).lerp(C.back, smooth(0.4, 0.9, nny)).lerp(C.belly, smooth(-0.3, -0.7, nny)).clone()),
    part(new CylinderGeometry(0.028, 0.058, 0.15, 7, 2), 1, 1, 0.9, hx + 0.1, hy - 0.08, 0, (_x, y, _z, _nx, nny) => (y > 0.035 ? C.white : nny < -0.4 && y < 0 ? C.belly : C.coat), 0, 0, -120 * DEG),
    part(new OctahedronGeometry(0.03, 0), 1.2, 0.9, 1.15, hx + 0.168, hy - 0.122, 0, C.nose),
  ];
  // D4: a 0.05 u eye on each side of the head, 40% of the head length from the poll, with a white ring and a catchlight.
  for (const side of [1, -1] as const) {
    const ry = side > 0 ? 0 : Math.PI;
    const ez = 0.061 * side;
    const ex = hx + 0.035;
    const ey = hy - 0.012;
    parts.push(part(new CircleGeometry(0.029, 10), 1, 0.85, 1, ex, ey, ez, C.belly, 0, ry, 0.35));
    parts.push(part(new CircleGeometry(0.025, 10), 1, 0.85, 1, ex, ey, ez + 0.002 * side, C.eye, 0, ry, 0.35));
    parts.push(part(new CircleGeometry(0.007, 5), 1, 1, 1, ex + 0.008, ey + 0.008, ez + 0.004 * side, C.glint, 0, ry, 0));
  }
  return shape(parts);
}

/** One large, upright ear, base at the origin; the inner (+x) face is pale. */
function deerEar(): Shape {
  // Pale inner face (+x) with a dark rim, coat on the back (soft blend, not a hard split).
  const paint: Painter = (x, y) =>
    tmp
      .copy(C.coat)
      .lerp(C.earIn, smooth(-0.01, 0.03, x))
      .lerp(C.earRim, smooth(0.06, 0.12, y) * 0.6)
      .clone();
  return shape([part(new ConeGeometry(0.078, 0.247, 6), 1, 1, 0.45, 0, 0.12, 0, paint)]);
}

/** Forearm (fore) / gaskin (hind): thick at the top, tapering to the knee or hock. */
function upperLeg(): Shape {
  return shape([
    // D6: a muscled forearm / gaskin tapering 1.0 → 0.55 into a bony knee / hock knob set 0.02 behind the line.
    part(new CylinderGeometry(0.048, 0.026, DEER_3D.UPPER, 6, 1), 1, 1, 1, 0, -DEER_3D.UPPER / 2, 0, (x, y, z, nx, ny, nz) => coatPaint(x, y, z, nx, ny, nz).clone().lerp(C.inner, 0.45 * smooth(0.1, -0.6, nx) * smooth(-0.04, -DEER_3D.UPPER, y))),
    part(ico(0), 0.026, 0.03, 0.026, -0.012, -DEER_3D.UPPER, 0, C.shank),
  ]);
}

/** Slim cannon bone with a small dark hoof. */
function cannon(): Shape {
  return shape([
    // Slim cannon (→ 0.45 of the forearm top), darkening toward the hoof.
    part(new CylinderGeometry(0.024, 0.02, DEER_3D.CANNON, 5, 1), 1, 1, 1, 0, -DEER_3D.CANNON / 2, 0, (_x, y, _z, nx) => tmp.copy(C.coat).lerp(C.shank, smooth(-0.05, -0.2, y)).lerp(C.inner, 0.55 * smooth(0.1, -0.6, nx)).clone()),
    part(new BoxGeometry(0.045, 0.035, 0.035), 1, 1, 1, 0.006, -DEER_3D.CANNON - 0.012, 0, C.hoof),
  ]);
}

/** Fore-left, fore-right, hind-left, hind-right. Walk/trot: diagonal pairs (0 & 3, 1 & 2) move together. */
const hips = (): Limb['anchors'] => [
  [0.22, DEER_FRAME_3D.FORE_Y, 0.075],
  [0.22, DEER_FRAME_3D.FORE_Y, -0.075],
  [-0.22, DEER_3D.HIND_Y, 0.075],
  [-0.22, DEER_3D.HIND_Y, -0.075],
];

const isFore = (i: number): boolean => i < 2;
const legPhase = (i: number, p: LimbPose): number => p.phase + (i === 0 || i === 3 ? 0 : Math.PI);

const legs = (): Limb => {
  const up = upperLeg();
  const lo = cannon();
  return {
    geo: up.geo,
    hull: up.hull,
    anchors: hips(),
    pose: (i, p, out) => {
      const swing = Math.sin(legPhase(i, p)) * DEER_FRAME_3D.SWING * p.stride;
      const rest = isFore(i) ? 0 : -hock();
      // M4.9 owner bug: off the ground the trot gives way to the bound (take-off → tucked/trailing → reach).
      const gait = rest + swing + (airKey(isFore(i) ? AIR.foreUp : AIR.hindUp, p.jump) - rest - swing) * p.air;
      // Lying down: forearms fold back under the chest, gaskins swing forward under the belly.
      const fold = isFore(i) ? DEER_POSE_3D.legs.fold : DEER_POSE_3D.legs.fold2;
      out.set(0, 0, gait * (1 - p.fold) + fold * p.fold);
    },
    lower: {
      geo: lo.geo,
      hull: lo.hull,
      anchors: [[0, -DEER_3D.UPPER, 0]],
      pose: (i, _j, p, out) => {
        // Lift: the fore knee flexes (hoof back), the hind hock closes (hoof up under the body).
        const lift = Math.max(0, Math.cos(legPhase(i, p))) * Math.min(1, p.stride);
        const step = isFore(i) ? DEER_POSE_3D.legs.lower.pose.step * lift : hock() + DEER_POSE_3D.legs.lower.pose.step2 * lift;
        const walk = step + (airKey(isFore(i) ? AIR.foreLo : AIR.hindLo, p.jump) - step) * p.air;
        const fold = isFore(i) ? DEER_POSE_3D.legs.lower.pose.fold : DEER_POSE_3D.legs.lower.pose.fold2;
        out.set(0, 0, walk * (1 - p.fold) + fold * p.fold);
      },
    },
  };
};

const neck = (): Limb => {
  const n = deerNeck();
  const ear = deerEar();
  return {
    geo: n.geo,
    hull: n.hull,
    anchors: [DEER_FRAME_3D.NECK_BASE],
    // Head bob twice per stride; the head comes up a touch when alert (`ear` > 0).
    pose: (_i, p, out) => out.set(0, 0, DEER_POSE_3D.neck.setZ * Math.sin(2 * p.phase) * p.stride + DEER_POSE_3D.neck.setZ2 * p.ear - DEER_POSE_3D.neck.setZ3 * p.fold),
    lower: {
      geo: ear.geo,
      hull: ear.hull,
      anchors: [
        [deerHeadX() - 0.05, deerHeadY() + 0.02, 0.05],
        [deerHeadX() - 0.05, deerHeadY() + 0.02, -0.05],
      ],
      pose: (_i, j, p, out) => {
        const side = j === 0 ? 1 : -1;
        // Each ear flicks on its own ~3 s rhythm (a 0.12 s twitch).
        const period = DEER_POSE_3D.neck.lower.pose.period + j * DEER_POSE_3D.neck.lower.pose.period2;
        const flick = (p.t + j * DEER_POSE_3D.neck.lower.pose.flick) % period < DEER_POSE_3D.neck.lower.pose.flick2 ? 0.5 : 0;
        out.set(side * (DEER_POSE_3D.neck.lower.pose.setX * DEG + flick), 0, DEER_POSE_3D.neck.lower.pose.setZ * DEG + p.ear * DEER_POSE_3D.neck.lower.pose.setZ2);
      },
    },
  };
};

export const deer: FollowerParts = {
  body: () => {
    C = deerColors();
    return deerBody();
  },
  limbs: () => {
    C = deerColors();
    return [legs(), neck()];
  },
};
