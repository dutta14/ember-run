import { Color, CylinderGeometry, Matrix4, OctahedronGeometry, type BufferGeometry } from 'three';
import { mergeOwned } from '../../../../geometry';
import { DEG, eye, ico, lin, loft, part, smooth, type LoftPainter, type Painter, type Ring } from '../../../../species/kit';
import { piece, rigidBody, rigShape, type RigShape, type RigBone, type RigidBody, type Vec3 } from '../../../rigidSkin';
import { PALETTE } from '../../../../../../config/look/palette';
import { RABBIT_COLORS_3D } from '../../../../../../config/look/actors/rabbit';

/**
 * M4.5 A7: the cottontail (actor-fidelity-spec §5.2), rabbit-local units (feet y 0, facing +x).
 * A lofted pear body (haunch mass at the rear, a short neck), an agouti coat (darker ticked back, warm
 * flank, cream belly), long ears with a dark rim and pink inner, a white scut and a big eye with a catchlight.
 * Filled from config each time the actor is built (decision 28), so a live edit shows on the next build.
 */
export function rabbitColors() {
  return {
    back: lin(RABBIT_COLORS_3D.back),
    // Art review A7: flank L −10% so it separates from the cream halo/backdrop in fire.
    flank: lin(RABBIT_COLORS_3D.flank),
    belly: lin(PALETTE.FIXED.rabbitBelly),
    cream: lin(RABBIT_COLORS_3D.cream),
    rim: lin(RABBIT_COLORS_3D.rim),
    earIn: lin(RABBIT_COLORS_3D.earIn),
    scut: lin(RABBIT_COLORS_3D.scut),
    nose: lin(RABBIT_COLORS_3D.nose),
    eye: lin(RABBIT_COLORS_3D.eye),
    ring: lin(RABBIT_COLORS_3D.ring),
    foot: lin(RABBIT_COLORS_3D.foot),
  };
}
let C: ReturnType<typeof rabbitColors>;

const tmp = new Color();

/** Agouti: ticked dark back → warm flank → cream belly, blended by the surface normal. */
const coat: LoftPainter = (_x, _y, _z, _nx, ny) => {
  tmp.copy(C.flank).lerp(C.back, smooth(0.2, 0.85, ny));
  return tmp.lerp(C.belly, smooth(-0.2, -0.65, ny));
};

/** `coat` for a `part` (no spine parameter). */
const coatPart: Painter = (x, y, z, nx, ny, nz) => coat(x, y, z, nx, ny, nz, 0);

/** Head: the flank colour with a cream muzzle and eye area underneath. */
const headCoat: LoftPainter = (x, _y, _z, _nx, ny) => {
  coat(x, 0, 0, 0, ny, 0, 0);
  return tmp.lerp(C.cream, smooth(-0.1, -0.6, ny) * 0.8 + smooth(0.17, 0.215, x) * 0.35);
};

/** Spine rings [x, y, z, vertical radius, depth radius]: scut end → haunch → waist → shoulder → neck (today's loft). */
const SPINE: readonly Ring[] = [
  [-0.16, 0.12, 0, 0.035, 0.035],
  [-0.135, 0.13, 0, 0.085, 0.08],
  [-0.075, 0.135, 0, 0.1, 0.095],
  [-0.005, 0.135, 0, 0.085, 0.078],
  [0.055, 0.16, 0, 0.068, 0.062],
  [0.09, 0.195, 0, 0.05, 0.048],
];

/** The ring at `x` on the spine, between its neighbours, scaled by `k` (design spec §1.0.6: the rear tucks 3% inside). */
function ringAt(x: number, k = 1): Ring {
  const i = SPINE.findIndex((r) => r[0] >= x);
  const b = SPINE[Math.max(1, i)] as Ring;
  const a = SPINE[Math.max(0, i - 1)] as Ring;
  const t = (x - a[0]) / (b[0] - a[0] || 1);
  return [x, a[1] + (b[1] - a[1]) * t, 0, (a[3] + (b[3] - a[3]) * t) * k, (a[4] + (b[4] - a[4]) * t) * k];
}

/** Front torso (`body`) and rear torso (`hind`), cut at the waist and overlapping 0.065 ru (design spec §1.1). */
function torso(): { front: RigShape; rear: RigShape } {
  const front = loft([ringAt(-0.07), ...SPINE.filter((r) => r[0] > -0.07)], 7, coat, 0.07);
  const rear = loft([...SPINE.filter((r) => r[0] < -0.005), ringAt(-0.005, 0.97)], 7, coat, 0.07);
  return { front: rigShape([front]), rear: rigShape([rear]) };
}

function rabbitHead(): RigShape {
  const head = loft(
    [
      [0.075, 0.215, 0, 0.045, 0.045],
      [0.11, 0.222, 0, 0.066, 0.056],
      [0.15, 0.215, 0, 0.06, 0.052],
      [0.19, 0.2, 0, 0.042, 0.036],
      [0.212, 0.193, 0, 0.02, 0.018],
    ],
    7,
    headCoat,
    0.04,
  );
  const parts: BufferGeometry[] = [head, part(new OctahedronGeometry(0.014, 0), 1, 0.8, 1.1, 0.214, 0.197, 0, C.nose)];
  // Big dark eye (0.04 u) with a cream ring and catchlight, both sides so the turn-around reads.
  for (const side of [1, -1] as const) parts.push(...eye(0.142, 0.232, 0.05 * side, side, 0.04, 0.034, C.eye, { ring: C.ring, tilt: 8 * DEG }));
  return rigShape(parts);
}

/** Leg pivots (design spec §1.1, rabbit units), near (+z, `_r`) first; the near foreleg sits 0.01 ahead so both show. */
export const RABBIT_LEGS = {
  shoulder: [
    [0.05, 0.12, 0.03],
    [0.04, 0.12, -0.03],
  ],
  /** Foreleg length (shoulder → wrist) and its rest lean forward of plumb. */
  fore: 0.1,
  foreLeanDeg: 7,
  knee: [-0.07, 0.07, 0.058],
  /** Shank length (knee → hock) and its rest slope below horizontal, back from the knee. */
  shank: 0.085,
  shankDeg: 40,
  /** Long foot (hock → toe), 0.29 of the body length. */
  foot: 0.11,
} as const;

const dir = (deg: number, back: boolean): [number, number] => [(back ? -1 : 1) * Math.sin(deg * DEG), -Math.cos(deg * DEG)];

/** Wrist (fore) and hock (hind) heads in the bind pose, which is the sitting rest pose. */
export function rabbitJoints(side: 0 | 1): { shoulder: Vec3; wrist: Vec3; knee: Vec3; hock: Vec3 } {
  const L = RABBIT_LEGS;
  const sh = L.shoulder[side];
  const [fx, fy] = dir(L.foreLeanDeg, false);
  const z = side === 0 ? 1 : -1;
  const knee: Vec3 = [L.knee[0], L.knee[1], L.knee[2] * z];
  const a = L.shankDeg * DEG;
  return {
    shoulder: sh,
    wrist: [sh[0] + fx * L.fore, sh[1] + fy * L.fore, sh[2]],
    knee,
    hock: [knee[0] - Math.cos(a) * L.shank, knee[1] - Math.sin(a) * L.shank, knee[2]],
  };
}

/** Foreleg (`fore_upper`): a 5-sided taper from inside the chest to the wrist, flank outside, cream front below half. */
function foreleg(at: Vec3): RigShape {
  const L = RABBIT_LEGS.fore;
  const top = 0.03;
  const paint: Painter = (x, y) => tmp.copy(C.flank).lerp(C.cream, smooth(0, -0.03, y) * smooth(-0.004, 0.008, x)).clone();
  const g = part(new CylinderGeometry(0.013, 0.009, L + top, 5, 1, true), 1, 1, 0.85, 0, (top - L) / 2, 0, paint);
  return rigShape([g.applyMatrix4(new Matrix4().makeRotationZ(RABBIT_LEGS.foreLeanDeg * DEG).setPosition(at[0], at[1], at[2]))]);
}

/** Fore paw (`fore_lower`): a flat ico, toe forward, its sole on the ground; under `OUTLINE.minPart`, so no hull. */
const forePaw = (at: Vec3): { geo: BufferGeometry; hull: null } => ({ geo: part(ico(0), 0.0175, 0.007, 0.01, at[0] + 0.012, Math.max(0.007, at[1] - 0.012), at[2], C.foot), hull: null });

/**
 * Haunch (`hind`): the thigh as a faceted teardrop lofted along the femur, blunt at the rump (its upper half inside the
 * rear torso) and tapering to the shank's radius at the knee, painted with the coat so the flank's agouti runs onto it.
 * The bind pose's knee sits ahead of the hip, so the femur runs from the rump down and forward. `RABBIT_HAUNCH` rows
 * are [along the femur 0..1, radius side-on, radius in depth].
 */
export const RABBIT_HAUNCH = {
  rump: [-0.138, 0.168],
  /** Depth of the near haunch's centre line; its outer face clears the flank by about the depth radius. */
  z: 0.062,
  rings: [
    [0, 0.018, 0.014],
    [0.2, 0.038, 0.024],
    [0.45, 0.043, 0.027],
    [0.72, 0.03, 0.022],
    [1, 0.016, 0.014],
  ],
} as const;

function haunch(z: number): RigShape {
  const H = RABBIT_HAUNCH;
  const k = RABBIT_LEGS.knee;
  const rings: Ring[] = H.rings.map(([t, ry, rz]) => [H.rump[0] + (k[0] - H.rump[0]) * t, H.rump[1] + (k[1] - H.rump[1]) * t, H.z * z, ry, rz]);
  return rigShape([loft(rings, 7, coat, 0.05)]);
}

/**
 * Shank (`hind_upper`): knee (inside the haunch) → hock, with the hock knob 0.008 behind the line. Its top reaches only
 * `top` above the knee: any further and the top ring swings out of the haunch as the knee flexes at a run (M9.985 decision 35).
 */
function shank(knee: Vec3, hock: Vec3): RigShape {
  const top = 0.006;
  const len = RABBIT_LEGS.shank + top;
  const g = part(new CylinderGeometry(0.017, 0.011, len, 5, 1, true), 1, 1, 0.7, 0, -len / 2 + top, 0, coatPart);
  g.applyMatrix4(new Matrix4().makeRotationZ(-(90 - RABBIT_LEGS.shankDeg) * DEG).setPosition(knee[0], knee[1], knee[2]));
  return rigShape([g, part(ico(0), 0.016, 0.016, 0.016, hock[0] - 0.008, hock[1] + 0.004, hock[2], C.foot)]);
}

/** Long foot (`hind_lower`): heel at the hock, flat on the ground, toe forward. */
const longFoot = (hock: Vec3): RigShape => rigShape([part(ico(0), RABBIT_LEGS.foot / 2, 0.0095, 0.014, hock[0] + RABBIT_LEGS.foot / 2, 0.0095, hock[2], C.foot)]);

/** One ear, base at the origin, pointing +y: agouti back, pink inner (+x) face, dark rim at the tip. */
function rabbitEar(): BufferGeometry {
  const paint: LoftPainter = (_x, _y, _z, nx, _ny, _nz, t) => {
    tmp.copy(C.flank).lerp(C.earIn, smooth(0.2, 0.6, nx) * smooth(0.95, 0.6, t));
    return tmp.lerp(C.rim, smooth(0.72, 0.92, t));
  };
  return mergeOwned([
    loft(
      [
        [0, 0, 0, 0.016, 0.012],
        [0, 0.05, 0, 0.028, 0.011],
        [0, 0.11, 0, 0.026, 0.01],
        [0, 0.15, 0, 0.015, 0.008],
        [0, 0.168, 0, 0.004, 0.004],
      ],
      5,
      paint,
      0.03,
    ),
  ]);
}

/** Ear (`ear_*`): built upright at its base; its rest splay and lean are the pose's, so a live edit shows at once. */
const ear = (at: Vec3): { geo: BufferGeometry; hull: null } => ({ geo: rabbitEar().applyMatrix4(new Matrix4().makeTranslation(at[0], at[1], at[2])), hull: null });

/** Ear bases, near (`ear_r`) then far. */
export const RABBIT_EARS: readonly Vec3[] = [
  [0.105, 0.26, 0.022],
  [0.1, 0.26, -0.022],
];

/**
 * The rabbit on the quadruped skeleton (decision 3, P14): every piece weighted 1 to one bone, in the sitting rest pose.
 * The haunch rides `hind`, the shank `hind_upper` (pivot at the knee), the long foot `hind_lower` (pivot at the hock;
 * decision 10); the foreleg `fore_upper`, the paw `fore_lower`. The scut is on `tail_0`; `tail_1` carries nothing.
 */
export function rabbitRig(): RigidBody {
  C = rabbitColors();
  const near = rabbitJoints(0);
  const far = rabbitJoints(1);
  const bones: RigBone[] = [
    { name: 'body', parent: null, at: [0.02, 0.135, 0] },
    { name: 'hind', parent: 'body', at: [-0.03, 0.13, 0] },
    { name: 'head', parent: 'body', at: [0.075, 0.205, 0] },
    { name: 'ear_r', parent: 'head', at: RABBIT_EARS[0] as Vec3 },
    { name: 'ear_l', parent: 'head', at: RABBIT_EARS[1] as Vec3 },
    { name: 'fore_upper_r', parent: 'body', at: near.shoulder },
    { name: 'fore_upper_l', parent: 'body', at: far.shoulder },
    { name: 'hind_upper_r', parent: 'hind', at: near.knee },
    { name: 'hind_upper_l', parent: 'hind', at: far.knee },
    { name: 'fore_lower_r', parent: 'fore_upper_r', at: near.wrist },
    { name: 'fore_lower_l', parent: 'fore_upper_l', at: far.wrist },
    { name: 'hind_lower_r', parent: 'hind_upper_r', at: near.hock },
    { name: 'hind_lower_l', parent: 'hind_upper_l', at: far.hock },
    { name: 'tail_0', parent: 'hind', at: [-0.155, 0.15, 0] },
    { name: 'tail_1', parent: 'tail_0', at: [-0.172, 0.175, 0] },
  ];
  const t = torso();
  const pieces = [
    piece('body', t.front),
    piece('hind', t.rear),
    piece('hind', haunch(1)),
    piece('hind', haunch(-1)),
    piece('head', rabbitHead()),
    // White scut, cocked up at the rump.
    piece('tail_0', rigShape([part(ico(0), 0.05, 0.05, 0.045, -0.172, 0.175, 0.012, C.scut)])),
    piece('ear_r', ear(RABBIT_EARS[0] as Vec3)),
    piece('ear_l', ear(RABBIT_EARS[1] as Vec3)),
  ];
  for (const [s, j] of [
    ['r', near],
    ['l', far],
  ] as const) {
    pieces.push(piece(`fore_upper_${s}`, foreleg(j.shoulder)), piece(`fore_lower_${s}`, forePaw(j.wrist)), piece(`hind_upper_${s}`, shank(j.knee, j.hock)), piece(`hind_lower_${s}`, longFoot(j.hock)));
  }
  return rigidBody(bones, pieces, { socket_back: ['body', -0.02, 0.1, 0], socket_head: ['head', 0.03, 0.06, 0], socket_mouth: ['head', 0.13, -0.02, 0] });
}
