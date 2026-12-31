import { Bone, BufferAttribute, Color, ConeGeometry, IcosahedronGeometry, Matrix4, OctahedronGeometry, Skeleton, SkinnedMesh, type BufferGeometry, type Material, type Object3D } from 'three';
import { mergeOwned, withOutlineNormals } from '../../../../geometry';
import { DEG, eye, lin, loft, part, smooth, type LoftPainter, type Ring } from '../../../../species/kit';
import { FOX_BONE, FOX_TAIL_N } from '../../../../species/foxSkeleton';
import { FOX_3D, FOX_SKELETON_3D, FOX_COLORS_3D } from '../../../../../../config/look/actors/fox';
import { PALETTE } from '../../../../../../config/look/palette';

/**
 * M4.5 A6: the red fox (actor-fidelity-spec §5.1), in fox-local units (feet at y 0, facing +x, torso centre y 0.42).
 * Form and colour live here; the per-frame motion is in actors/fox.ts (`FoxActor`), driving the bones below.
 * The fox is one skinned mesh per look layer (lit, contour, halo) over one skeleton (spec §3.5: "merged into
 * skinned groups with a small bone palette"), so the extra parts (ears, two-segment legs, a 10-bone tail) cost
 * no draw calls.
 */
/** Filled from config each time the fox is built (decision 28), so a live edit shows on the next build. */
export function foxColors() {
  return {
    dorsal: lin(FOX_COLORS_3D.dorsal),
    mid: lin(PALETTE.FIXED.fox),
    flank: lin(FOX_COLORS_3D.flank),
    cream: lin(FOX_COLORS_3D.cream),
    // M4.5 final pass: warm dark brown (sRGB ≈ 0.22–0.25), not near-black, so the socks hold against dark ground with the halo off.
    sock: lin(FOX_COLORS_3D.sock),
    tailLine: lin(FOX_COLORS_3D.tailLine),
    tip: lin(FOX_COLORS_3D.tip),
    lip: lin(FOX_COLORS_3D.lip),
    nose: lin(FOX_COLORS_3D.nose),
    iris: lin(FOX_COLORS_3D.iris),
    pupil: lin(FOX_COLORS_3D.pupil),
    earIn: lin(FOX_COLORS_3D.earIn),
  };
}
let C: ReturnType<typeof foxColors>;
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

type V3 = readonly [number, number, number];
/** Bone table: parent index (−1 = the fox root) and the parent-relative position, read when the fox is built. */
const foxBones = (): readonly (readonly [parent: number, pos: V3])[] => [
  [-1, [FOX_3D.BODY[0], FOX_3D.BODY[1], 0]],
  [0, [0, 0, 0]],
  [0, FOX_3D.HEAD_AT],
  [2, FOX_3D.EAR_AT],
  [2, [FOX_3D.EAR_AT[0], FOX_3D.EAR_AT[1], -FOX_3D.EAR_AT[2]]],
  [0, FOX_3D.FORE_HIP],
  [0, [FOX_3D.FORE_HIP[0], FOX_3D.FORE_HIP[1], -FOX_3D.FORE_HIP[2]]],
  [1, FOX_3D.HIND_HIP],
  [1, [FOX_3D.HIND_HIP[0], FOX_3D.HIND_HIP[1], -FOX_3D.HIND_HIP[2]]],
  [5, [0, -FOX_SKELETON_3D.FOX_LEG.foreUp, 0]],
  [6, [0, -FOX_SKELETON_3D.FOX_LEG.foreUp, 0]],
  [7, [0, -FOX_SKELETON_3D.FOX_LEG.hindUp, 0]],
  [8, [0, -FOX_SKELETON_3D.FOX_LEG.hindUp, 0]],
  [1, FOX_3D.TAIL_AT],
  ...Array.from({ length: FOX_TAIL_N - 1 }, (_, i) => [FOX_BONE.tail + i, [-FOX_3D.FOX_TAIL_SEG, 0, 0]] as const),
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
      at(FOX_3D.BODY, [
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
      at(FOX_3D.BODY, [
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
      at(FOX_3D.BODY, [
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
  const L = hind ? FOX_SKELETON_3D.FOX_LEG.hindUp : FOX_SKELETON_3D.FOX_LEG.foreUp;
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
  const L = hind ? FOX_SKELETON_3D.FOX_LEG.hindLo : FOX_SKELETON_3D.FOX_LEG.foreLo;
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
  const L = FOX_3D.FOX_TAIL_SEG;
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
  const out: BufferGeometry[][] = foxBones().map(() => []);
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
  foxBones().forEach(([parent, p], i) => {
    const local = new Matrix4().makeTranslation(p[0], p[1], p[2]);
    m[i] = parent < 0 ? local : (m[parent]?.clone() ?? new Matrix4()).multiply(local);
  });
  return m;
}

/** The whole fox in bind pose, merged, with a `skinIndex`/`skinWeight` per vertex (rigid: one bone each). */
/** The fox's bind-pose body geometry and (with `withHull`) its contour hull, in bone-weighted local units. */
export function foxGeometry(withHull: boolean): { geo: BufferGeometry; hull: BufferGeometry | null } {
  C = foxColors();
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
}

/**
 * Build the skeleton and one skinned mesh per layer under `parent`: `lit` on the body geometry, every `hulls` material
 * on the hull. The geometry is shared (the fox handle owns it); bones stay unnamed (content lookups name them).
 */
export function buildFoxRig(parent: Object3D, lit: Material, hulls: readonly Material[], shape: ReturnType<typeof foxGeometry>): FoxRig {
  const { geo, hull } = shape;
  const table = foxBones();
  const bones = table.map(([, p]) => {
    const b = new Bone();
    b.position.set(p[0], p[1], p[2]);
    return b;
  });
  table.forEach(([pi], i) => {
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
  return { bones, meshes };
}
