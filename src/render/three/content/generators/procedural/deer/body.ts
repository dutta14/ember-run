import { BoxGeometry, CircleGeometry, Color, ConeGeometry, CylinderGeometry, Matrix4, OctahedronGeometry, type BufferGeometry } from 'three';
import { mergeOwned, withOutlineNormals } from '../../../../geometry';
import { DEG, ico, lin, loft, smooth, part, type LoftPainter, type Painter, type Ring } from '../../../../species/kit';
import { deerHeadX, deerHeadY, NECK_UP } from '../../../../species/deerFrame';
import { piece, rigidBody, rigShape, type RigShape, type RigBone, type RigidBody, type Vec3 } from '../../../rigidSkin';
import { DEER_3D, DEER_FRAME_3D, DEER_COLORS_3D } from '../../../../../../config/look/actors/deer';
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

/** Spine rings rump → haunch → tucked waist → deep chest → withers [x, y, z, vertical r, depth r] (today's loft). */
const SPINE: readonly Ring[] = [
  [-0.4, 0.73, 0, 0.05, 0.045],
  [-0.355, 0.725, 0, 0.14, 0.105],
  [-0.24, 0.715, 0, 0.175, 0.135],
  [-0.1, 0.705, 0, 0.145, 0.115],
  [0.04, 0.69, 0, 0.165, 0.125],
  [0.17, 0.68, 0, 0.2, 0.14],
  [0.28, 0.71, 0, 0.165, 0.115],
  [0.34, 0.75, 0, 0.08, 0.07],
];

/** The spine ring at `x`, between its neighbours, scaled by `k` (design spec §1.0.6: the rear tucks 3% inside). */
function ringAt(x: number, k = 1): Ring {
  const i = SPINE.findIndex((r) => r[0] >= x);
  const b = SPINE[Math.max(1, i)] as Ring;
  const a = SPINE[Math.max(0, i - 1)] as Ring;
  const t = (x - a[0]) / (b[0] - a[0] || 1);
  return [x, a[1] + (b[1] - a[1]) * t, 0, (a[3] + (b[3] - a[3]) * t) * k, (a[4] + (b[4] - a[4]) * t) * k];
}

/** Torso front (`body`, rings x ≥ −0.14) and rear (`hind`, rings x ≤ −0.06, with the tail), cut at the tucked waist. */
function deerTorso(): { front: RigShape; rear: RigShape } {
  const front = loft([ringAt(-0.14), ...SPINE.filter((r) => r[0] > -0.14)], 9, torsoPaint, 0.035);
  const rear = loft([...SPINE.filter((r) => r[0] < -0.06), ringAt(-0.06, 0.97)], 9, torsoPaint, 0.035);
  // Short tail, dark on top, white underneath.
  const tail = part(new ConeGeometry(0.035, 0.11, 5), 1, 1, 0.7, -0.42, 0.8, 0, (_x, _y, _z, nx) => (nx > 0.2 ? C.white : C.back), 0, 0, 60 * DEG);
  return { front: rigShape([front]), rear: rigShape([rear, tail]) };
}

/** Neck + head, pivoting at the shoulders (head bob); ears hang off it as a jointed segment. */
function deerNeck(): RigShape {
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
  return rigShape(parts);
}

/** One large, upright ear, base at the origin; the inner (+x) face is pale. */
function deerEar(): RigShape {
  // Pale inner face (+x) with a dark rim, coat on the back (soft blend, not a hard split).
  const paint: Painter = (x, y) =>
    tmp
      .copy(C.coat)
      .lerp(C.earIn, smooth(-0.01, 0.03, x))
      .lerp(C.earRim, smooth(0.06, 0.12, y) * 0.6)
      .clone();
  return rigShape([part(new ConeGeometry(0.078, 0.247, 6), 1, 1, 0.45, 0, 0.12, 0, paint)]);
}

/** Forearm (fore) / gaskin (hind): thick at the top, tapering to the knee or hock. */
function upperLeg(): RigShape {
  return rigShape([
    // D6: a muscled forearm / gaskin tapering 1.0 → 0.55 into a bony knee / hock knob set 0.02 behind the line.
    part(new CylinderGeometry(0.048, 0.026, DEER_3D.UPPER, 6, 1), 1, 1, 1, 0, -DEER_3D.UPPER / 2, 0, (x, y, z, nx, ny, nz) => coatPaint(x, y, z, nx, ny, nz).clone().lerp(C.inner, 0.45 * smooth(0.1, -0.6, nx) * smooth(-0.04, -DEER_3D.UPPER, y))),
    part(ico(0), 0.026, 0.03, 0.026, -0.012, -DEER_3D.UPPER, 0, C.shank),
  ]);
}

/** Slim cannon bone with a small dark hoof. */
function cannon(): RigShape {
  return rigShape([
    // Slim cannon (→ 0.45 of the forearm top), darkening toward the hoof.
    part(new CylinderGeometry(0.024, 0.02, DEER_3D.CANNON, 5, 1), 1, 1, 1, 0, -DEER_3D.CANNON / 2, 0, (_x, y, _z, nx) => tmp.copy(C.coat).lerp(C.shank, smooth(-0.05, -0.2, y)).lerp(C.inner, 0.55 * smooth(0.1, -0.6, nx)).clone()),
    part(new BoxGeometry(0.045, 0.035, 0.035), 1, 1, 1, 0.006, -DEER_3D.CANNON - 0.012, 0, C.hoof),
  ]);
}

/**
 * Upper-leg muscle cap (P13): an `ico(1)` high inside the torso that turns with the leg. Painted by the torso's own
 * bands at bind-pose body coordinates, then by `coatPaint` below the belly line, so the flank colour runs onto the leg.
 */
function cap(pivot: Vec3, c: Vec3, r: Vec3): BufferGeometry {
  return bandPaint(part(ico(1), r[0], r[1], r[2], pivot[0] + c[0], pivot[1] + c[1], pivot[2] + c[2], C.coat));
}

/**
 * Hind thigh (decision 29): a faceted teardrop lofted along the femur, from a blunt top sunk inside the rump down to
 * the gaskin, so the leg reads as a thigh rather than a ball hung under the belly. Rings are [t, ry, rz].
 */
export const DEER_THIGH = { top: [-0.03, 0.13] as const, bottom: [0.005, -0.1] as const, rings: [[0, 0.035, 0.025], [0.25, 0.07, 0.04], [0.55, 0.06, 0.038], [1, 0.03, 0.03]] as const };

function thigh(pivot: Vec3): BufferGeometry {
  const { top, bottom, rings } = DEER_THIGH;
  const r: Ring[] = rings.map(([t, ry, rz]) => [pivot[0] + top[0] + (bottom[0] - top[0]) * t, pivot[1] + top[1] + (bottom[1] - top[1]) * t, pivot[2], ry, rz]);
  return bandPaint(loft(r, 7, () => C.coat, 0));
}

function bandPaint(g: BufferGeometry): BufferGeometry {
  const pos = g.getAttribute('position');
  const nor = g.getAttribute('normal');
  const col = g.getAttribute('color');
  const k = new Color();
  for (let i = 0; i < pos.count; i++) {
    const [x, y, z, nx, ny, nz] = [pos.getX(i), pos.getY(i), pos.getZ(i), nor.getX(i), nor.getY(i), nor.getZ(i)];
    const ring = ringAt(x);
    const belly = ring[1] - ring[3];
    k.copy(torsoPaint(x, y, z, nx, ny, nz, 0)).lerp(coatPaint(x, y, z, nx, ny, nz), smooth(belly + 0.02, belly - 0.02, y));
    col.setXYZ(i, k.r, k.g, k.b);
  }
  return g;
}

/** Leg pivots (design spec §1.2), near (`_r`, +z) first: pulled in to z ±0.06 so the caps sit flush with the torso. */
export const deerHips = (): { fore: readonly [Vec3, Vec3]; hind: readonly [Vec3, Vec3] } => ({
  fore: [
    [0.22, DEER_FRAME_3D.FORE_Y, 0.06],
    [0.22, DEER_FRAME_3D.FORE_Y, -0.06],
  ],
  hind: [
    [-0.22, DEER_3D.HIND_Y, 0.06],
    [-0.22, DEER_3D.HIND_Y, -0.06],
  ],
});

/** Ear bases in the animal's frame (on the head), near first. */
const earAt = (side: 1 | -1): Vec3 => [DEER_FRAME_3D.NECK_BASE[0] + deerHeadX() - 0.05, DEER_FRAME_3D.NECK_BASE[1] + deerHeadY() + 0.02, 0.05 * side];

const at = (v: Vec3): Matrix4 => new Matrix4().makeTranslation(v[0], v[1], v[2]);

/**
 * The deer on the quadruped skeleton (decision 3, P13): every piece weighted 1 to one bone. The bind pose stands every
 * leg straight down from its pivot; the rest hock (`hockDeg`) and ear set are the pose's, so live edits show at once.
 */
export function deerRig(): RigidBody {
  C = deerColors();
  const hips = deerHips();
  const lo = (v: Vec3): Vec3 => [v[0], v[1] - DEER_3D.UPPER, v[2]];
  const nb = DEER_FRAME_3D.NECK_BASE;
  const legs = [
    ['fore', 'r', hips.fore[0]],
    ['fore', 'l', hips.fore[1]],
    ['hind', 'r', hips.hind[0]],
    ['hind', 'l', hips.hind[1]],
  ] as const;
  const bones: RigBone[] = [
    { name: 'body', parent: null, at: [0.1, 0.7, 0] },
    { name: 'hind', parent: 'body', at: [-0.1, 0.705, 0] },
    { name: 'head', parent: 'body', at: [nb[0], nb[1], nb[2]] },
    { name: 'ear_r', parent: 'head', at: earAt(1) },
    { name: 'ear_l', parent: 'head', at: earAt(-1) },
    ...legs.map(([k, s, p]): RigBone => ({ name: `${k}_upper_${s}`, parent: k === 'fore' ? 'body' : 'hind', at: p })),
    ...legs.map(([k, s, p]): RigBone => ({ name: `${k}_lower_${s}`, parent: `${k}_upper_${s}`, at: lo(p) })),
    { name: 'tail_0', parent: 'hind', at: [-0.4, 0.78, 0] },
    { name: 'tail_1', parent: 'tail_0', at: [-0.45, 0.8, 0] },
  ];
  const t = deerTorso();
  const pieces = [piece('body', t.front), piece('hind', t.rear), piece('head', deerNeck(), at(nb)), piece('ear_r', deerEar(), at(earAt(1))), piece('ear_l', deerEar(), at(earAt(-1)))];
  for (const [k, s, p] of legs) {
    const up = upperLeg();
    const c = k === 'fore' ? cap(p, [0, 0.03, 0], [0.07, 0.1, 0.035]) : thigh(p);
    const g = up.geo.applyMatrix4(at(p));
    const capHull = withOutlineNormals(c.clone());
    const placed = piece(`${k}_upper_${s}`, { geo: mergeOwned([g, c]), hull: up.hull ? mergeOwned([up.hull.applyMatrix4(at(p)), capHull]) : capHull });
    pieces.push(placed, piece(`${k}_lower_${s}`, cannon(), at(lo(p))));
  }
  return rigidBody(bones, pieces, { socket_back: ['body', 0, 0.2, 0], socket_head: ['head', deerHeadX(), deerHeadY() + 0.05, 0], socket_mouth: ['head', deerHeadX() + 0.15, deerHeadY() - 0.1, 0] });
}
