import { Bone, BufferAttribute, Color, ConeGeometry, Euler, IcosahedronGeometry, Matrix4, OctahedronGeometry, Quaternion, Skeleton, SkinnedMesh, Vector3, type BufferGeometry, type Material, type Object3D } from 'three';
import { ACTOR_ART } from '../../../config/art/actors';
import { legRestX, type GaitLeg } from './gait';
import { FIXED } from '../../shared/palette';
import { mergeOwned, withOutlineNormals } from '../geometry';
import { DEG, eye, lin, loft, part, smooth, type LoftPainter, type Ring } from './kit';
import type { ActorBuilder } from './types';

/**
 * M4.5 A6: the red fox (actor-fidelity-spec §5.1), in fox-local units (feet at y 0, facing +x, torso centre y 0.42).
 * Form and colour live here; the per-frame motion is in actors.ts (`updateFox`), driving the bones below.
 * The fox is one skinned mesh per look layer (lit, contour, halo) over one skeleton (spec §3.5: "merged into
 * skinned groups with a small bone palette"), so the extra parts (ears, two-segment legs, a 10-bone tail) cost
 * no draw calls.
 */
const C = {
  dorsal: lin(0xc4602a),
  mid: lin(FIXED.fox),
  flank: lin(0xec8a48),
  cream: lin(0xf3e6d2),
  // M4.5 final pass: warm dark brown (sRGB ≈ 0.22–0.25), not near-black, so the socks hold against dark ground with the halo off.
  sock: lin(0x45302a),
  tailLine: lin(0x9c4a22),
  tip: lin(0xf6efe4),
  lip: lin(0x3a2418),
  nose: lin(0x140c08),
  iris: lin(0xc98a2a),
  pupil: lin(0x0e0806),
  earIn: lin(0xf0dcc4),
};
const tmp = new Color();

/** Spec §3.2: ventral → mid → flank highlight → dorsal by the smooth normal, dorsal stripe 12% darker. */
function coat(ny: number, nz: number): Color {
  tmp.copy(C.mid).lerp(C.flank, smooth(0.35, 0.85, Math.abs(nz)) * smooth(-0.3, 0.1, ny) * 0.7);
  tmp.lerp(C.dorsal, smooth(0.2, 0.75, ny));
  // M4.5 art review §3.7: the dorsal plane +8% lighter (was a 12% darker stripe) so the back reads against dark trees.
  tmp.multiplyScalar(1 + 0.08 * smooth(0.55, 0.9, ny));
  return tmp;
}
const cream = (c: Color, w: number): Color => c.lerp(C.cream, Math.min(1, Math.max(0, w)));

// ───────────── skeleton (bind pose: every rotation zero) ─────────────

export const FOX_BONE = {
  body: 0,
  hind: 1,
  head: 2,
  earN: 3,
  earF: 4,
  /** Upper legs: fore near (+z), fore far, hind near, hind far. */
  leg: 5,
  /** Lower legs, same order. */
  shin: 9,
  tail: 13,
} as const;
export const FOX_TAIL_N = 10;
const FOX_TAIL_SEG = 0.042;
/** Upper / lower leg lengths: fore (shoulder → carpus → paw) and hind (hip → hock → paw). */
const FOX_LEG = { foreUp: 0.17, foreLo: 0.15, hindUp: 0.21, hindLo: 0.17 } as const;
/** Hind rest angles: the femur back, the hock forward again (a backward hock, spec §3.1). */
export const FOX_HOCK = { up: -0.32, lo: 0.52 } as const;

const BODY: readonly [number, number] = [-0.04, 0.42];
const HEAD_AT = [0.36, 0.13, 0] as const;
const EAR_AT = [-0.005, 0.075, 0.042] as const;
const FORE_HIP = [0.22, -0.08, 0.062] as const;
const HIND_HIP = [-0.2, -0.04, 0.062] as const;
const TAIL_AT = [-0.31, 0.045, 0] as const;

type V3 = readonly [number, number, number];
/** Bone table: parent index (−1 = the fox root) and the parent-relative position. */
const BONES: readonly (readonly [parent: number, pos: V3])[] = [
  [-1, [BODY[0], BODY[1], 0]],
  [0, [0, 0, 0]],
  [0, HEAD_AT],
  [2, EAR_AT],
  [2, [EAR_AT[0], EAR_AT[1], -EAR_AT[2]]],
  [0, FORE_HIP],
  [0, [FORE_HIP[0], FORE_HIP[1], -FORE_HIP[2]]],
  [1, HIND_HIP],
  [1, [HIND_HIP[0], HIND_HIP[1], -HIND_HIP[2]]],
  [5, [0, -FOX_LEG.foreUp, 0]],
  [6, [0, -FOX_LEG.foreUp, 0]],
  [7, [0, -FOX_LEG.hindUp, 0]],
  [8, [0, -FOX_LEG.hindUp, 0]],
  [1, TAIL_AT],
  ...Array.from({ length: FOX_TAIL_N - 1 }, (_, i) => [FOX_BONE.tail + i, [-FOX_TAIL_SEG, 0, 0]] as const),
];

// ───────────── parts, each in its bone's local frame ─────────────

/** Ring helper with the centre shifted into a bone frame. */
const at = (o: readonly [number, number], rings: readonly Ring[]): Ring[] => rings.map(([x, y, z, ry, rz]) => [x - o[0], y - o[1], z, ry, rz] as const);

/** Chest half (waist → shoulders) plus the neck and its cream ruff; fox coordinates shifted to the body bone. */
function frontParts(): BufferGeometry[] {
  const chest: LoftPainter = (_x, _y, _z, _nx, ny, nz, t) => cream(coat(ny, nz), smooth(-0.3, -0.65, ny) + smooth(0.55, 0.95, t) * smooth(0.25, -0.35, ny)).clone();
  const neck: LoftPainter = (_x, _y, _z, nx, ny, nz) => cream(coat(ny, nz), smooth(0.0, -0.45, ny) + smooth(0.3, 0.8, nx) * smooth(0.35, -0.1, ny)).clone();
  return [
    loft(
      at(BODY, [
        [-0.09, 0.44, 0, 0.1, 0.085],
        [-0.01, 0.428, 0, 0.12, 0.095],
        [0.07, 0.41, 0, 0.142, 0.104],
        [0.14, 0.4, 0, 0.15, 0.108],
        [0.21, 0.412, 0, 0.134, 0.098],
        [0.265, 0.435, 0, 0.1, 0.08],
      ]),
      9,
      chest,
    ),
    // Neck: 35° forward lean, the cream ruff wider than the head.
    loft(
      at(BODY, [
        [0.19, 0.45, 0, 0.118, 0.1],
        [0.26, 0.5, 0, 0.108, 0.1],
        [0.33, 0.55, 0, 0.078, 0.074],
      ]),
      8,
      neck,
    ),
  ];
}

/** Haunch half (tail root → waist), overlapping the chest half at the waist so the spine can flex without a gap. */
function hindParts(): BufferGeometry[] {
  const haunch: LoftPainter = (_x, _y, _z, _nx, ny, nz) => cream(coat(ny, nz), smooth(-0.35, -0.7, ny)).clone();
  return [
    loft(
      at(BODY, [
        [-0.375, 0.452, 0, 0.055, 0.05],
        [-0.325, 0.432, 0, 0.11, 0.088],
        [-0.25, 0.418, 0, 0.13, 0.1],
        [-0.17, 0.426, 0, 0.12, 0.094],
        [-0.09, 0.44, 0, 0.1, 0.085],
        [-0.02, 0.442, 0, 0.098, 0.084],
      ]),
      9,
      haunch,
    ),
  ];
}

/** The head wedge (skull 0.13 wide → a fine 0.04 muzzle, a visible stop), white mask, black nose, amber eyes. */
function headParts(): BufferGeometry[] {
  const face: LoftPainter = (x, y, _z, _nx, ny, nz) => {
    const c = coat(ny, nz);
    // White mask: the muzzle's lower half and the cheek blaze up to under the eye; feathered, never a hard line.
    const mask = smooth(0.0, 0.06, x) * smooth(0.012, -0.012, y - 0.004 * (1 - x / 0.2)) + smooth(-0.3, -0.7, ny);
    cream(c, mask);
    // Dark lip line along the muzzle's lower edge.
    if (x > 0.09) c.lerp(C.lip, smooth(-0.35, -0.75, ny) * smooth(0.09, 0.15, x) * 0.7);
    return c.clone();
  };
  const parts = [
    loft(
      [
        [-0.055, 0.02, 0, 0.042, 0.04],
        [-0.01, 0.03, 0, 0.07, 0.064],
        [0.04, 0.032, 0, 0.066, 0.06],
        [0.085, 0.012, 0, 0.044, 0.04],
        [0.14, -0.006, 0, 0.03, 0.026],
        [0.192, -0.016, 0, 0.019, 0.017],
      ],
      8,
      face,
      0.02,
    ),
    part(new OctahedronGeometry(0.019, 0), 1.1, 0.85, 1.05, 0.203, -0.012, 0, C.nose),
  ];
  for (const side of [1, -1] as const) parts.push(...eye(0.058, 0.045, 0.051 * side, side, 0.055, 0.03, C.pupil, { iris: C.iris, tilt: 0.28 }));
  return parts;
}

/** One ear (0.13 tall, 0.08 wide): black back, cream inner fur facing forward (+x). */
function earPart(): BufferGeometry {
  return part(new ConeGeometry(0.04, 0.13, 4), 1, 1, 0.45, 0, 0.06, 0, (x, y) => tmp.copy(C.sock).lerp(C.earIn, smooth(-0.005, 0.02, x) * smooth(0.06, 0.0, y)).clone(), 0, Math.PI / 4, -12 * DEG);
}

/** Upper leg: a tapered loft along −y; hind thighs are thick and flow into the haunch. Socks start low on the fore. */
function upperLeg(hind: boolean): BufferGeometry {
  const L = hind ? FOX_LEG.hindUp : FOX_LEG.foreUp;
  const r0 = hind ? 0.062 : 0.045;
  const paint: LoftPainter = (_x, _y, _z, _nx, ny, nz, t) => {
    const c = coat(ny * 0.5, nz);
    if (!hind) c.lerp(C.sock, smooth(0.6, 0.95, t));
    return c.clone();
  };
  return loft(
    [
      [0, 0.02, 0, r0, r0 * 0.85],
      [hind ? 0.012 : 0, -L * 0.45, 0, r0 * 0.7, r0 * 0.6],
      [0, -L, 0, 0.024, 0.022],
    ],
    6,
    paint,
  );
}

/** Lower leg (cannon / hock → paw), black sock feathered over 0.04 u, with a paw mass. */
function lowerLeg(hind: boolean): BufferGeometry[] {
  const L = hind ? FOX_LEG.hindLo : FOX_LEG.foreLo;
  const sock: LoftPainter = (_x, _y, _z, _nx, ny, nz, t) => coat(ny * 0.5, nz).lerp(C.sock, hind ? smooth(0.25, 0.55, t) : 1).clone();
  return [
    loft(
      [
        [0, 0.01, 0, 0.024, 0.022],
        [0, -L * 0.5, 0, 0.019, 0.018],
        [0, -L, 0, 0.017, 0.016],
      ],
      5,
      sock,
    ),
    part(new IcosahedronGeometry(1, 0), 0.034, 0.018, 0.026, 0.014, -L - 0.004, 0, C.sock),
  ];
}

/** Tail segment `i` of 10 (0.42 u brush, thickest at 40%, white tip 18%, dark dorsal line on the first half). */
const tailRadius = (u: number): number => 0.075 * Math.sin(Math.PI * Math.min(1, Math.max(0, u)) ** 0.75) * (u < 0.4 ? 0.55 + 0.45 * (u / 0.4) : 1) + 0.012;

function tailPart(i: number): BufferGeometry {
  const L = FOX_TAIL_SEG;
  const N = FOX_TAIL_N;
  const paint: LoftPainter = (_x, _y, _z, _nx, ny, nz, t) => {
    const u = (i + t) / N;
    const c = coat(ny, nz);
    c.lerp(C.tailLine, smooth(0.45, 0.85, ny) * smooth(0.55, 0.35, u));
    return c.lerp(C.tip, smooth(0.78, 0.86, u)).clone();
  };
  const r = (k: number): number => tailRadius((i + k) / N);
  return loft(
    [
      [0.006, 0, 0, r(0) * 1.05, r(0)],
      [-L * 0.5, 0, 0, r(0.5) * 1.05, r(0.5)],
      [-L - 0.006, 0, 0, r(1) * 1.05, r(1)],
    ],
    7,
    paint,
  );
}

/** Parts per bone, in bone-local coordinates. */
function partsByBone(): BufferGeometry[][] {
  const out: BufferGeometry[][] = BONES.map(() => []);
  const push = (b: number, ...g: BufferGeometry[]): void => {
    out[b]?.push(...g);
  };
  push(FOX_BONE.body, ...frontParts());
  push(FOX_BONE.hind, ...hindParts());
  push(FOX_BONE.head, ...headParts());
  push(FOX_BONE.earN, earPart());
  push(FOX_BONE.earF, earPart());
  for (let i = 0; i < 4; i++) {
    const hind = i >= 2;
    push(FOX_BONE.leg + i, upperLeg(hind));
    push(FOX_BONE.shin + i, ...lowerLeg(hind));
  }
  for (let i = 0; i < FOX_TAIL_N; i++) push(FOX_BONE.tail + i, tailPart(i));
  return out;
}

/** Bind-pose bone matrices (fox-local), from the bone table. */
function bindMatrices(): Matrix4[] {
  const m: Matrix4[] = [];
  BONES.forEach(([parent, p], i) => {
    const local = new Matrix4().makeTranslation(p[0], p[1], p[2]);
    m[i] = parent < 0 ? local : (m[parent]?.clone() ?? new Matrix4()).multiply(local);
  });
  return m;
}

/** The whole fox in bind pose, merged, with a `skinIndex`/`skinWeight` per vertex (rigid: one bone each). */
/** The fox's bind-pose body geometry and (with `withHull`) its contour hull, in bone-weighted local units. */
export function foxGeometry(withHull: boolean): { geo: BufferGeometry; hull: BufferGeometry | null } {
  const binds = bindMatrices();
  const all: BufferGeometry[] = [];
  const hulls: BufferGeometry[] = [];
  partsByBone().forEach((parts, b) => {
    const bm = binds[b] ?? new Matrix4();
    for (const g of parts) {
      g.applyMatrix4(bm);
      const n = g.getAttribute('position').count;
      const idx = new Uint16Array(n * 4);
      const w = new Float32Array(n * 4);
      for (let v = 0; v < n; v++) {
        idx[v * 4] = b;
        w[v * 4] = 1;
      }
      g.setAttribute('skinIndex', new BufferAttribute(idx, 4));
      g.setAttribute('skinWeight', new BufferAttribute(w, 4));
      g.computeBoundingSphere();
      // Eyes, nose and paws get no contour of their own (spec §2.1), like `shape()`.
      if (withHull && (g.boundingSphere?.radius ?? 0) >= 0.03) hulls.push(g.clone());
      all.push(g);
    }
  });
  return { geo: mergeOwned(all), hull: withHull ? withOutlineNormals(mergeOwned(hulls)) : null };
}

export interface FoxRig {
  /** Bones in FOX_BONE order; `bones[0]` (the body) is the root to add under the fox's group. */
  bones: Bone[];
  meshes: SkinnedMesh[];
  geos: BufferGeometry[];
}

/**
 * Build the skeleton and one skinned mesh per layer: `lit` on the body geometry, every `hulls` material on the hull.
 * `shape` shares one `foxGeometry` between rigs (M8 content instances); the rig's `geos` then lists only what it built.
 */
export function buildFoxRig(parent: Object3D, lit: Material, hulls: readonly Material[], shape?: ReturnType<typeof foxGeometry>): FoxRig {
  const { geo, hull } = shape ?? foxGeometry(hulls.length > 0);
  const bones = BONES.map(([, p]) => {
    const b = new Bone();
    b.position.set(p[0], p[1], p[2]);
    return b;
  });
  BONES.forEach(([pi], i) => {
    const b = bones[i];
    const pb = pi >= 0 ? bones[pi] : undefined;
    if (b && pb) pb.add(b);
  });
  const root = bones[0];
  if (root) parent.add(root);
  parent.updateMatrixWorld(true);
  const skeleton = new Skeleton(bones);
  const meshes: SkinnedMesh[] = [];
  const mk = (g: BufferGeometry, m: Material): void => {
    const s = new SkinnedMesh(g, m);
    s.frustumCulled = false;
    parent.add(s);
    s.updateMatrixWorld(true);
    s.bind(skeleton, new Matrix4());
    meshes.push(s);
  };
  mk(geo, lit);
  if (hull) for (const m of hulls) mk(hull, m);
  return { bones, meshes, geos: shape ? [] : hull ? [geo, hull] : [geo] };
}

// ───────────── motion helpers (pure; actors.ts drives the bones with them) ─────────────

/** Rotary gallop footfalls (spec §5.1): LH 0, RH 0.10, LF 0.45, RF 0.55, in FOX_BONE.leg order (LF, RF, LH, RH). */
const FOX_FOOTFALL = [0.45, 0.55, 0, 0.1] as const;

const ROT = new Euler();
const QT = new Quaternion();
const V = new Vector3();
/** Hip-to-paw reach of each leg in bind pose (fore vs hind, rest angles included). */
export const FOX_REACH = {
  fore: FOX_LEG.foreUp + FOX_LEG.foreLo + 0.02,
  hind: (() => {
    QT.setFromEuler(ROT.set(0, 0, FOX_HOCK.up));
    V.set(0, -FOX_LEG.hindUp, 0).applyQuaternion(QT);
    const y1 = V.y;
    QT.setFromEuler(ROT.set(0, 0, FOX_HOCK.up + FOX_HOCK.lo));
    V.set(0, -FOX_LEG.hindLo - 0.02, 0).applyQuaternion(QT);
    return -(y1 + V.y);
  })(),
} as const;

/**
 * M4.9 two-bone leg chains for the IK gait (species/gait.ts legIK): upper and lower bone (paw sole included, local
 * units) and the paw's rest offset ahead of the hip.
 */
export const FOX_LIMB = {
  fore: { l1: FOX_LEG.foreUp, l2: FOX_LEG.foreLo + 0.02, x0: 0 },
  hind: { l1: FOX_LEG.hindUp, l2: FOX_LEG.hindLo + 0.02, x0: legRestX(FOX_LEG.hindUp, FOX_LEG.hindLo + 0.02, FOX_HOCK.up, FOX_HOCK.lo) },
} as const;

/** M4.9: the fox's four IK legs (LF, RF, LH, RH) for gait.ts `foxLegTarget`/`gaitCrouch`. */
export const FOX_LEGS: readonly GaitLeg[] = [0, 1, 2, 3].map((i) => {
  const fore = i < 2;
  const air = ACTOR_ART.MOTION.air.fox.legs;
  return {
    fore,
    ...(fore ? FOX_LIMB.fore : FOX_LIMB.hind),
    reach: fore ? FOX_REACH.fore : FOX_REACH.hind,
    restUp: fore ? 0 : FOX_HOCK.up,
    restLo: fore ? 0 : FOX_HOCK.lo,
    footfall: FOX_FOOTFALL[i] ?? 0,
    airUp: fore ? air.foreUp : air.hindUp,
    airLo: fore ? air.foreLo : air.hindLo,
  };
});

/** The fox's ActorBuilder (table metadata and the bind-pose mesh for budgets); the rig itself is skinned. */
export const fox: ActorBuilder = {
  body: () => {
    const { geo, hull } = foxGeometry(true);
    return { geo, hull: hull ?? geo };
  },
  limbs: () => [],
  scale: 1,
  // Unused for the fox (actors.ts drives its gallop with foxGaitHz); the same ACTOR_ART.MOTION.fox curve for the table.
  air: ACTOR_ART.MOTION.air.fox,
  hop: 0,
  squash: true,
  lanes: [0],
  top: 0.77,
  foldDrop: 0,
  look: { contour: 'large', coat: FIXED.fox, length: 0.8, lift: ACTOR_ART.LOOK.liftBy.fox, senseW: 0.9 },
};
