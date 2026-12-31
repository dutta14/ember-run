import {
  BufferAttribute,
  type BufferGeometry,
  Color,
  DoubleSide,
  InstancedMesh,
  type Material,
  Matrix4,
  Mesh,
  type MeshLambertMaterial,
  type Object3D,
  Quaternion,
  Vector3,
} from 'three';
import type { KitPartName } from '../../../../content/contract';
import { lambert } from '../../materials';
import { veil, veilOf, worn, type RockPlant, type VeilRing } from '../../refugeKinds/rockDressing';
import { crackStart, interiorVeil, measureInterior } from '../../refugeKinds/rockInterior';
import { openingShare, type RockOpening } from '../../../shared/rockShelter';
import { assembleRock, type KitPartShape, type KitPlacement, type KitShapes, type RockAssembly } from '../../refugeKinds/rockKit';
import { buildShrubGeometry, buildTuftGeometry } from '../../terrain/understoreyGeometry';
import type { LookContext, RockKitPlacer } from '../types';
import { GROUND_ART } from '../../../../config/look/ground';
import { ROCK_KIT_3D, ROCK_OUTCROP_3D, ROCK_OUTCROP_COLORS_3D } from '../../../../config/look/three/refuges';
import { liveColor } from '../../liveColor';

/**
 * The rock refuge's code-owned parts (M9.98, kept by M9.982 architecture §3): the plant kit and its instancing, the
 * dressing and the assembly of a rock from a refuge kit (`rockKitPlacer`), authored or the code-built stand-in.
 */

const none = (): undefined => undefined;
const C_SHRUB = liveColor(() => ROCK_OUTCROP_3D.C_SHRUB);
const C_GRASS_TIP = liveColor(() => GROUND_ART.GRASS.tip);
/** The rock's own grass tufts: olive and straw tints over the forest's tuft kit. */
export const C_TUFT = [liveColor(() => ROCK_OUTCROP_COLORS_3D.tuft.olive), liveColor(() => ROCK_OUTCROP_COLORS_3D.tuft.straw)] as const;

/** What the rock's own materials need of the look context: its fog. */
export type KitContext = Pick<LookContext, 'fog'>;

/** The rock's shared plant kit: the forest's tuft and shrub geometry and their materials. */
export interface Kit {
  tuft: BufferGeometry;
  shrub: BufferGeometry;
  plant: MeshLambertMaterial;
  worn: MeshLambertMaterial;
  veil: MeshLambertMaterial;
  /** The knoll's soft-edged veils (`VeilRing.soft`): the veil's look, faded by the mesh's vertex alpha. */
  veilSoft: MeshLambertMaterial;
}

export function kitOf(ctx: KitContext): Kit {
  return {
    tuft: buildTuftGeometry(),
    shrub: buildShrubGeometry(),
    plant: lambert(ctx.fog, { vertexColors: true, side: DoubleSide }, 'er-fog-rock-plant'),
    worn: lambert(
      ctx.fog,
      { vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 },
      'er-fog-rock-worn',
    ),
    veil: lambert(
      ctx.fog,
      { color: 0x000000, transparent: true, opacity: ROCK_OUTCROP_3D.VEIL_OPACITY, depthWrite: false, side: DoubleSide },
      'er-fog-rock-veil',
    ),
    veilSoft: lambert(
      ctx.fog,
      { color: 0xffffff, vertexColors: true, transparent: true, opacity: ROCK_OUTCROP_3D.VEIL_OPACITY, depthWrite: false, side: DoubleSide },
      'er-fog-rock-veil-soft',
    ),
  };
}

const m4 = new Matrix4();
const q = new Quaternion();
const up = new Vector3(0, 1, 0);
const at = new Vector3();
const sc = new Vector3();
const c = new Color();

/** One instanced mesh of `geo` for `plants`, placed and tinted by `put`. */
function instanced(
  geo: BufferGeometry,
  mat: MeshLambertMaterial,
  plants: readonly RockPlant[],
  put: (p: RockPlant, i: number) => void,
): InstancedMesh | null {
  if (!plants.length) return null;
  const mesh = new InstancedMesh(geo, mat, plants.length);
  plants.forEach((p, i) => {
    put(p, i);
    q.setFromAxisAngle(up, p.yaw);
    mesh.setMatrixAt(i, m4.compose(at, q, sc));
    mesh.setColorAt(i, c);
  });
  mesh.computeBoundingSphere();
  // Cost cut (decision 71): plants never cast shadows; the rock's own mass carries the contact shadow.
  mesh.userData.noShadow = true;
  return mesh;
}

/** The rock's plants as instanced meshes (tufts and shrubs), added to `root`. */
export function addPlants(root: Object3D, kit: Kit, plants: readonly RockPlant[]): void {
  const tufts = plants.filter((p) => p.kind === 'tuft');
  const shrubs = plants.filter((p) => p.kind === 'shrub');
  const meshes = [
    instanced(kit.tuft, kit.plant, tufts, (p) => {
      at.set(p.x, p.y, p.z);
      sc.setScalar(p.s);
      c.copy(C_GRASS_TIP()).lerp(C_TUFT[p.tint < 0.6 ? 0 : 1](), 0.5);
    }),
    // Each shrub is a loose clump of three small leaf masses (never one dark blob).
    instanced(kit.shrub, kit.plant, [...shrubs, ...shrubs, ...shrubs], (p, i) => {
      const k = Math.floor(i / shrubs.length);
      const a = p.yaw + k * 2.1;
      const r = k === 0 ? 0 : 0.35 * p.s;
      at.set(p.x + Math.cos(a) * r, p.y + (k === 0 ? 0.1 * p.s : 0), p.z + Math.sin(a) * r * 0.6);
      const k1 = k === 0 ? 0.7 : 0.5;
      sc.set(p.s * k1, p.s * k1 * 1.1, p.s * k1);
      c.copy(C_SHRUB()).offsetHSL(0, 0, (p.tint - 0.5) * 0.08 + (k === 0 ? 0.04 : 0));
    }),
  ];
  for (const mesh of meshes) if (mesh) root.add(mesh);
}

/** A parsed refuge rock kit (`gltf.ts`): each part's geometry (in its own frame) and measured shape, and its one material. */
export interface RockKitSource {
  readonly geos: Partial<Record<KitPartName, BufferGeometry>>;
  readonly shapes: KitShapes;
  readonly material: Material;
}

/**
 * A kit part's measured shape (`rockKit.ts`): its box, triangles and the heights of its two ends (`END_M`), and for a
 * core its mouth sockets `l`, `r` (its own frame) and the crack between them (`measureInterior`).
 */
export function kitPartShape(g: BufferGeometry, sockets: { l: [number, number, number]; r: [number, number, number] } | null): KitPartShape {
  if (!g.getAttribute('normal')) g.computeVertexNormals();
  g.computeBoundingBox();
  g.computeBoundingSphere();
  const box = g.boundingBox;
  if (!box) throw new Error('a kit part with no geometry');
  const tris = (g.index?.count ?? g.getAttribute('position').count) / 3;
  const ends: [number, number] = [-Infinity, -Infinity];
  const pos = g.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    if (x <= box.min.x + ROCK_KIT_3D.END_M) ends[0] = Math.max(ends[0], y);
    if (x >= box.max.x - ROCK_KIT_3D.END_M) ends[1] = Math.max(ends[1], y);
  }
  const shape: KitPartShape = { min: [box.min.x, box.min.y, box.min.z], max: [box.max.x, box.max.y, box.max.z], triangles: tris, ends };
  return sockets ? { ...shape, sockets, interior: measureInterior(g, sockets) } : shape;
}

/**
 * `g` mirrored in x (normals and tangents too, winding reversed), so a mirrored piece draws with a positive matrix and
 * its normal map still reads raised: without tangents three.js derives the frame from the mirrored positions and the
 * unchanged UVs; with tangents, the tangent's x and its handedness `w` flip (the bitangent is `w · N × T`, and a
 * reflection turns the cross product round).
 */
export function mirrorOf(g: BufferGeometry): BufferGeometry {
  const m = g.clone();
  for (const name of ['position', 'normal', 'tangent']) {
    const a = m.getAttribute(name);
    if (a) for (let i = 0; i < a.count; i++) a.setX(i, -a.getX(i));
  }
  const t = m.getAttribute('tangent');
  if (t && t.itemSize === 4) for (let i = 0; i < t.count; i++) t.setW(i, -t.getW(i));
  const n = m.getAttribute('position').count;
  const idx = m.index ?? new BufferAttribute(Uint32Array.from({ length: n }, (_, i) => i), 1);
  for (let i = 0; i + 2 < idx.count; i += 3) {
    const b = idx.getX(i + 1);
    idx.setX(i + 1, idx.getX(i + 2));
    idx.setX(i + 2, b);
  }
  m.setIndex(idx);
  m.computeBoundingSphere();
  return m;
}

/**
 * The veils fitted to the core's crack as authored (decision 37): one at each `VEIL_AT` depth that lies inside it, every
 * formation the same (the pile keeps all its veils, R2 row 1), and a floor veil lying on the crack's floor from the
 * sockets' line to the first of them, which the sky lit as a pale band under the followers (R2 row 4), and in the knoll
 * one just in from the crack's start (decision 44); null when the core has no measured crack.
 */
export function fittedVeil(a: RockAssembly, shapes: KitShapes): BufferGeometry | null {
  const core = a.placements[0];
  const inner = core && shapes[core.part]?.interior;
  const sock = core && shapes[core.part]?.sockets;
  if (!core || !inner || !sock) return null;
  const rings = ROCK_OUTCROP_3D.VEIL_AT.map((d) => interiorVeil(inner, core, sock.l[2], d)).filter(
    (r): r is VeilRing => r !== null,
  );
  const start = interiorVeil(inner, core, sock.l[2], crackStart(inner, core, sock.l[2]));
  const first = rings[0];
  const quads: [number, number, number][][] = [];
  if (start && first && start.z > first.z) {
    // Each ring's feet: its first and last points, `RING_DROP` under the floor; the floor veil lies just over it.
    const feet = (r: VeilRing): [number, number, number][] => {
      const l = r.ring[0] as readonly [number, number];
      const rt = r.ring[r.ring.length - 1] as readonly [number, number];
      const y = l[1] + ROCK_OUTCROP_3D.RING_DROP + 0.02;
      return [
        [l[0], y, r.z],
        [rt[0], y, r.z],
      ];
    };
    // From the sockets' line: the core's floor runs out under the open lip in front of the crack too (round 2, R2 row 4).
    const front = (core.matrix[14] ?? 0) + core.sz * sock.l[2];
    const [a0, a1] = (feet(start) as [number, number, number][]).map(([x, y]) => [x, y, front] as [number, number, number]) as [
      [number, number, number],
      [number, number, number],
    ];
    // As wide as the widest ring and as far again under the walls as a veil may flare (`INTERIOR_WIDE`), and on past the
    // last ring to the core's back: a Low tier's simplified shell lets a sight line in past the rings onto the ground
    // under the rock (decision 48).
    const ft = [start, ...rings].map(feet);
    const pad = ROCK_KIT_3D.INTERIOR_WIDE;
    const xl = Math.min(...ft.map((f) => (f[0] as [number, number, number])[0])) - pad;
    const xr = Math.max(...ft.map((f) => (f[1] as [number, number, number])[0])) + pad;
    const [b0, b1] = feet(first) as [[number, number, number], [number, number, number]];
    quads.push([[xl, a0[1], a0[2]], [xr, a1[1], a1[2]], [xr, b1[1], b1[2]], [xl, b0[1], b0[2]]]);
    const last = feet(rings[rings.length - 1] as VeilRing) as [[number, number, number], [number, number, number]];
    const min = shapes[core.part]?.min;
    const back = min ? (core.matrix[14] ?? 0) + core.sz * min[2] : last[0][2];
    if (back < last[0][2]) {
      // At the lowest ring's floor: past the core's own floor it lies on the ground.
      const y = Math.min(...ft.map((f) => (f[0] as [number, number, number])[1]));
      quads.push([[xl, b0[1], b0[2]], [xr, b1[1], b1[2]], [xr, y, back], [xl, y, back]]);
    }
  }
  // The knoll's flattened arch: a veil just in from the crack's start too, under its roof, where its walls and roof
  // caught the sky in front of the first veil (asset request h). The pile's wedge narrows behind its lip, so a veil
  // there would hang over the face.
  const d0 = crackStart(inner, core, sock.l[2]) + ROCK_KIT_3D.START_VEIL_IN;
  const lead = a.formation === 'knoll' && first && ROCK_OUTCROP_3D.FACE_Z - first.z - d0 >= ROCK_KIT_3D.START_VEIL_GAP ? interiorVeil(inner, core, sock.l[2], d0) : null;
  const all = lead ? [lead, ...rings] : rings;
  const shaped = a.formation === 'knoll' ? all.map((r) => pointedRing(r, a.opening)) : all;
  return shaped.length ? veilOf(shaped, quads) : null;
}

/**
 * The knoll's veil ring with a pointed dark core (owner preview, decision 50): M9.98's pointed opening (`openingShare`:
 * its sides' powers and wobble) fitted `ARCH_INSET` m inside the ring's walls, its apex over the crack's middle, every
 * point inside the walls. The ring keeps its measured outline (where the rock hides it); the veil is dark to the arch and
 * fades out to the walls, so the authored crack, a flattened arch, no longer reads as a black doorway, and its own rock
 * shows dimly round the dark, as in the mockup.
 */
export function pointedRing(r: VeilRing, o: RockOpening): VeilRing {
  const N = ROCK_KIT_3D.INTERIOR_N;
  const pts = r.ring;
  // The ring: left foot, the left wall's N + 1 heights, the cap, the right wall's down, the right foot.
  if (pts.length !== 2 * N + 5) return r;
  const footL = pts[0] as readonly [number, number];
  const cap = pts[N + 2] as readonly [number, number];
  const floor = footL[1] + ROCK_OUTCROP_3D.RING_DROP;
  const top = cap[1];
  const bl = (pts[1] as readonly [number, number])[0] + ROCK_KIT_3D.ARCH_INSET;
  const br = (pts[pts.length - 2] as readonly [number, number])[0] - ROCK_KIT_3D.ARCH_INSET;
  if (br - bl < ROCK_KIT_3D.INTERIOR_MIN || !(top > floor)) return r;
  const apexX = Math.min(br, Math.max(bl, cap[0]));
  const edge = (side: -1 | 1, t: number): number => apexX + ((side < 0 ? bl : br) - apexX) * openingShare(o, side, t);
  const core = pts.map(([x, y], i): [number, number] => {
    if (i === N + 2) return [apexX, top];
    const side = i < N + 2 ? -1 : 1;
    const e = edge(side, (y - floor) / (top - floor));
    // Inside the wall, never past the middle.
    return [side < 0 ? Math.min(Math.max(x, e), apexX) : Math.max(Math.min(x, e), apexX), y];
  });
  return { ...r, core };
}

/**
 * The refuge rock kit's builder (M9.982 architecture §3): `assembleRock` plans the pieces, each kind is one instanced
 * mesh sharing the kit's geometry and material (a mirrored piece draws the kit's mirrored copy of the part, made once),
 * and the dressing (worn patch, veils, plants) is M9.98's, fitted to the same opening. Null when the kit can't build
 * the rock.
 */
export function rockKitPlacer(ctx: KitContext, src: RockKitSource): RockKitPlacer & { dispose(): void } {
  let kit: Kit | null = null;
  const mirrors = new Map<KitPartName, BufferGeometry>();
  const geoOf = (part: KitPartName, mirrored: boolean): BufferGeometry => {
    const g = src.geos[part] as BufferGeometry;
    if (!mirrored) return g;
    let m = mirrors.get(part);
    if (!m) mirrors.set(part, (m = mirrorOf(g)));
    return m;
  };
  return {
    shapes: src.shapes,
    place(slot, p) {
      const footAt = (x: number): number => p.footAt(x);
      const a = assembleRock(p.def, p.detail, p.actorBase, src.shapes, footAt);
      if (!a) return null;
      const k = (kit ??= kitOf(ctx));
      const kinds = new Map<string, KitPlacement[]>();
      for (const pl of a.placements) {
        const key = `${pl.part}${pl.mirrored ? '~' : ''}`;
        kinds.set(key, [...(kinds.get(key) ?? []), pl]);
      }
      for (const list of kinds.values()) {
        const first = list[0] as KitPlacement;
        const mesh = new InstancedMesh(geoOf(first.part, first.mirrored), src.material, list.length);
        list.forEach((pl, i) => {
          m4.fromArray(pl.matrix);
          // The mirrored copy carries the flip: its matrix is the placement's with x turned back.
          if (pl.mirrored) for (let e = 0; e < 3; e++) m4.elements[e] = -(m4.elements[e] as number);
          mesh.setMatrixAt(i, m4);
        });
        mesh.computeBoundingSphere();
        mesh.name = `rock-${first.part}`;
        slot.add(mesh);
      }
      const x = { ...a.opening, def: p.def, floor: a.floor, footAt };
      const w = worn(x);
      const v = fittedVeil(a, src.shapes) ?? veil(x, a.formation === 'pile' ? ROCK_OUTCROP_3D.PILE_VEIL_SKIP : 0);
      const wm = new Mesh(w, k.worn);
      const vm = new Mesh(v, v.getAttribute('color') ? k.veilSoft : k.veil);
      wm.userData.noShadow = vm.userData.noShadow = true;
      wm.renderOrder = 1;
      vm.renderOrder = 2;
      slot.add(wm, vm);
      addPlants(slot, k, a.plants);
      return {
        root: slot,
        mouth: a.sockets,
        bone: none,
        socket: none,
        dispose: () => {
          w.dispose();
          v.dispose();
          for (const o of slot.children) if (o instanceof InstancedMesh) o.dispose();
          slot.clear();
        },
      };
    },
    dispose() {
      for (const g of mirrors.values()) g.dispose();
      mirrors.clear();
      if (!kit) return;
      for (const g of [kit.tuft, kit.shrub]) g.dispose();
      for (const m of [kit.plant, kit.worn, kit.veil, kit.veilSoft]) m.dispose();
      kit = null;
    },
  };
}
