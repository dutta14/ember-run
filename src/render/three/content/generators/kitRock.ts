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
import { veil, worn, type RockPlant } from '../../refugeKinds/rockDressing';
import { C_TUFT } from '../../refugeKinds/rockOutcrop';
import { assembleRock, type KitPlacement, type KitShapes } from '../../refugeKinds/rockKit';
import { buildShrubGeometry, buildTuftGeometry } from '../../terrain/understoreyGeometry';
import type { LookContext, RockKitPlacer } from '../types';
import { GROUND_ART } from '../../../../config/look/ground';
import { ROCK_OUTCROP_3D } from '../../../../config/look/three/refuges';
import { liveColor } from '../../liveColor';

/**
 * The rock refuge's code-owned parts (M9.98, kept by M9.982 architecture §3): the plant kit and its instancing, shared by
 * the procedural rock (`rock.ts`) and the rock assembled from a refuge kit (`rockKitPlacer`).
 */

const none = (): undefined => undefined;
const C_SHRUB = liveColor(() => ROCK_OUTCROP_3D.C_SHRUB);
const C_GRASS_TIP = liveColor(() => GROUND_ART.GRASS.tip);

/** The rock's shared plant kit: the forest's tuft and shrub geometry and their materials. */
export interface Kit {
  tuft: BufferGeometry;
  shrub: BufferGeometry;
  plant: MeshLambertMaterial;
  worn: MeshLambertMaterial;
  veil: MeshLambertMaterial;
}

export function kitOf(ctx: LookContext): Kit {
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

/** `g` mirrored in x (normals too, winding reversed), so a mirrored piece draws with a positive matrix. */
function mirrorOf(g: BufferGeometry): BufferGeometry {
  const m = g.clone();
  m.deleteAttribute('tangent');
  for (const name of ['position', 'normal']) {
    const a = m.getAttribute(name);
    if (a) for (let i = 0; i < a.count; i++) a.setX(i, -a.getX(i));
  }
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
 * The refuge rock kit's builder (M9.982 architecture §3): `assembleRock` plans the pieces, each kind is one instanced
 * mesh sharing the kit's geometry and material (a mirrored piece draws the kit's mirrored copy of the part, made once),
 * and the dressing (worn patch, veils, plants) is M9.98's, fitted to the same opening. Null when the kit can't build
 * the rock.
 */
export function rockKitPlacer(ctx: LookContext, src: RockKitSource): RockKitPlacer & { dispose(): void } {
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
      const v = veil(x, a.formation === 'pile' ? ROCK_OUTCROP_3D.PILE_VEIL_SKIP : 0);
      const wm = new Mesh(w, k.worn);
      const vm = new Mesh(v, k.veil);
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
      for (const m of [kit.plant, kit.worn, kit.veil]) m.dispose();
      kit = null;
    },
  };
}
