import { BoxGeometry, CircleGeometry, Color, ConeGeometry, CylinderGeometry, OctahedronGeometry } from 'three';
import { FIXED } from '../../shared/palette';
import { DEG, ico, lin, part, shape, type Painter, type Shape } from './kit';
import type { ActorBuilder, Limb, LimbPose } from './types';

/**
 * Design spec §1: a low-poly doe in fox-local units (the rabbit render scale is 1.5× the fox's, hence `scale`).
 * Owner M4: same "grounded stylized" form as the fox: deep chest, tucked waist, haunch, a neck rising ~55°,
 * a tapered head with large ears, and jointed legs (forearm + cannon, a backward hind hock, dark hooves).
 */
const coat = lin(FIXED.deerCoat);
/** Spec D3: dorsal #94704c, flank #bc9a72 (the M4 coat), ventral #efe6d8; white throat, rump, eye ring, muzzle band. */
const C = {
  coat,
  back: lin(0x94704c),
  side: coat.clone().lerp(new Color(FIXED.foxCream), 0.25),
  belly: lin(0xefe6d8),
  white: lin(0xf6f1e8),
  earIn: lin(0xe6cbb8),
  earRim: lin(0x5a4232),
  hoof: lin(FIXED.foxDark),
  nose: lin(0x1e1612),
  eye: lin(0x140e0a),
  glint: lin(0xfff8ec),
};
const tmp = new Color();
const smooth = (a: number, b: number, v: number): number => {
  const k = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return k * k * (3 - 2 * k);
};

/** Dorsal → flank → ventral by normal, blended (soft-edged, never a hard paint line) so it follows each part's curve. */
const coatPaint: Painter = (_x, _y, _z, _nx, ny) =>
  tmp
    .copy(C.coat)
    .lerp(C.back, smooth(0.3, 0.8, ny))
    .lerp(C.side, smooth(-0.05, -0.35, ny))
    .lerp(C.belly, smooth(-0.4, -0.75, ny))
    .clone();

/** Forearm / gaskin and cannon lengths; leg pivots sit inside the chest and the haunch. */
const UPPER = 0.24;
const CANNON = 0.27;
const FORE_Y = 0.56;
const HIND_Y = 0.535;
/** Resting gaskin slope (backward) and the cannon's matching forward angle: the hock points back. */
const HOCK = 25 * DEG;
const NECK_BASE = [0.3, 0.76, 0] as const;
const NECK_UP = 55 * DEG;
const NECK_LEN = 0.32;
/** Head top in neck-local space (ears pivot here). */
const HEAD = [Math.cos(NECK_UP) * NECK_LEN + 0.03, Math.sin(NECK_UP) * NECK_LEN + 0.05] as const;

function deerBody(): Shape {
  return shape([
    // Deep chest, narrower waist, rounded haunch.
    part(ico(), 0.21, 0.2, 0.14, 0.17, 0.67, 0, coatPaint),
    part(ico(), 0.27, 0.15, 0.12, -0.02, 0.7, 0, coatPaint),
    part(ico(), 0.2, 0.175, 0.135, -0.2, 0.71, 0, coatPaint),
    // White rump patch (soft-edged into the haunch) and a short tail, dark on top, white underneath.
    part(ico(1), 0.045, 0.095, 0.09, -0.365, 0.72, 0, (_x, y, _z, nx) => tmp.copy(C.white).lerp(C.coat, smooth(0.2, 0.9, nx + y * 0.4)).clone()),
    part(new ConeGeometry(0.035, 0.11, 5), 1, 1, 0.7, -0.41, 0.8, 0, (_x, _y, _z, nx) => (nx > 0.2 ? C.white : C.back), 0, 0, 60 * DEG),
  ]);
}

/** Neck + head, pivoting at the shoulders (head bob); ears hang off it as a jointed segment. */
function deerNeck(): Shape {
  const nx = Math.cos(NECK_UP);
  const ny = Math.sin(NECK_UP);
  const [hx, hy] = HEAD;
  const parts = [
    part(new CylinderGeometry(0.06, 0.1, NECK_LEN + 0.08, 7, 1), 1, 1, 0.8, (nx * NECK_LEN) / 2, (ny * NECK_LEN) / 2, 0, (x, _y, _z, nnx) => (nnx > 0.5 && x > 0 ? C.side : C.coat), 0, 0, NECK_UP - 90 * DEG),
    // White throat patch (0.06 u) under the jaw.
    part(ico(0), 0.04, 0.06, 0.05, nx * NECK_LEN + 0.03, ny * NECK_LEN - 0.05, 0, (_x, _y, _z, nnx) => tmp.copy(C.coat).lerp(C.white, smooth(-0.1, 0.5, nnx)).clone(), 0, 0, -30 * DEG),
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
    parts.push(part(new CircleGeometry(0.031, 10), 1, 0.85, 1, ex, ey, ez, C.white, 0, ry, 0.35));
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
      .lerp(C.earRim, smooth(0.04, 0.09, y) * 0.6)
      .clone();
  return shape([part(new ConeGeometry(0.06, 0.19, 6), 1, 1, 0.45, 0, 0.095, 0, paint)]);
}

/** Forearm (fore) / gaskin (hind): thick at the top, tapering to the knee or hock. */
function upperLeg(): Shape {
  return shape([
    part(new CylinderGeometry(0.026, 0.045, UPPER, 6, 1), 1, 1, 1, 0, -UPPER / 2, 0, coatPaint),
    part(ico(0), 0.028, 0.03, 0.028, 0, -UPPER, 0, C.coat),
  ]);
}

/** Slim cannon bone with a small dark hoof. */
function cannon(): Shape {
  return shape([
    part(new CylinderGeometry(0.017, 0.022, CANNON, 5, 1), 1, 1, 1, 0, -CANNON / 2, 0, (_x, y) => (y < -CANNON * 0.3 ? C.back : C.coat)),
    part(new BoxGeometry(0.045, 0.035, 0.035), 1, 1, 1, 0.006, -CANNON - 0.012, 0, C.hoof),
  ]);
}

/** Fore-left, fore-right, hind-left, hind-right. Walk/trot: diagonal pairs (0 & 3, 1 & 2) move together. */
const HIPS = [
  [0.22, FORE_Y, 0.075],
  [0.22, FORE_Y, -0.075],
  [-0.22, HIND_Y, 0.075],
  [-0.22, HIND_Y, -0.075],
] as const;

const isFore = (i: number): boolean => i < 2;
const legPhase = (i: number, p: LimbPose): number => p.phase + (i === 0 || i === 3 ? 0 : Math.PI);

const legs = (): Limb => {
  const up = upperLeg();
  const lo = cannon();
  return {
    geo: up.geo,
    hull: up.hull,
    anchors: HIPS,
    pose: (i, p, out) => {
      const swing = Math.sin(legPhase(i, p)) * 0.42 * p.stride;
      const rest = isFore(i) ? 0 : -HOCK;
      // Lying down: forearms fold back under the chest, gaskins swing forward under the belly.
      const fold = isFore(i) ? -0.25 : 1.25;
      out.set(0, 0, (rest + swing) * (1 - p.fold) + fold * p.fold);
    },
    lower: {
      geo: lo.geo,
      hull: lo.hull,
      anchors: [[0, -UPPER, 0]],
      pose: (i, _j, p, out) => {
        // Lift: the fore knee flexes (hoof back), the hind hock closes (hoof up under the body).
        const lift = Math.max(0, Math.cos(legPhase(i, p))) * p.stride;
        const walk = isFore(i) ? -1.1 * lift : HOCK + 0.8 * lift;
        const fold = isFore(i) ? -2.5 : -2.6;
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
    anchors: [NECK_BASE],
    // Head bob twice per stride; the head comes up a touch when alert (`ear` > 0).
    pose: (_i, p, out) => out.set(0, 0, -0.06 * Math.sin(2 * p.phase) * p.stride + 0.4 * p.ear - 0.05 * p.fold),
    lower: {
      geo: ear.geo,
      hull: ear.hull,
      anchors: [
        [HEAD[0] - 0.05, HEAD[1] + 0.02, 0.05],
        [HEAD[0] - 0.05, HEAD[1] + 0.02, -0.05],
      ],
      pose: (_i, j, p, out) => {
        const side = j === 0 ? 1 : -1;
        // Each ear flicks on its own ~3 s rhythm (a 0.12 s twitch).
        const period = 2.6 + j * 0.9;
        const flick = (p.t + j * 1.3) % period < 0.12 ? 0.5 : 0;
        out.set(side * (30 * DEG + flick), 0, -10 * DEG + p.ear * 0.25);
      },
    },
  };
};

export const deer: ActorBuilder = {
  body: deerBody,
  limbs: () => [legs(), neck()],
  scale: 1 / 1.5,
  hop: 0.025,
  squash: false,
  lanes: [-0.55, -0.75],
  top: NECK_BASE[1] + HEAD[1] + 0.14,
  foldDrop: 0.36,
};
