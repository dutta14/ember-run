import {
  type BufferGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  type MeshLambertMaterial,
  type Object3D,
  Quaternion,
  Vector3,
} from 'three';
import { createActorLook, type ActorLook } from '../../look';
import { lambert } from '../../materials';
import { C_TUFT, rockOutcropBuild, type RockPlant } from '../../refugeKinds/rockOutcrop';
import { buildShrubGeometry, buildTuftGeometry } from '../../terrain/understoreyGeometry';
import type { ContentInstance, LookContext, ModelContent } from '../types';
import { MATERIALS_3D } from '../../../../config/look/three/scene';
import { GROUND_ART } from '../../../../config/look/ground';
import { ROCK_OUTCROP_3D } from '../../../../config/look/three/refuges';
import { liveColor } from '../../liveColor';

const none = (): undefined => undefined;
const C_SHRUB = liveColor(() => ROCK_OUTCROP_3D.C_SHRUB);
const C_BARK = liveColor(() => ROCK_OUTCROP_3D.C_BARK);
const C_LEAF = liveColor(() => ROCK_OUTCROP_3D.C_LEAF);
const C_GRASS_TIP = liveColor(() => GROUND_ART.GRASS.tip);

/** The rock's shared kits: the forest's tuft and shrub geometry, a sapling trunk, and their materials. */
interface Kit {
  tuft: BufferGeometry;
  shrub: BufferGeometry;
  trunk: BufferGeometry;
  plant: MeshLambertMaterial;
  bark: MeshLambertMaterial;
  worn: MeshLambertMaterial;
  veil: MeshLambertMaterial;
}

function kitOf(ctx: LookContext): Kit {
  const trunk = new CylinderGeometry(0.05, 0.09, 1, 5, 1);
  trunk.translate(0, 0.5, 0);
  return {
    tuft: buildTuftGeometry(),
    shrub: buildShrubGeometry(),
    trunk,
    plant: lambert(ctx.fog, { vertexColors: true, side: DoubleSide }, 'er-fog-rock-plant'),
    bark: lambert(ctx.fog, {}, 'er-fog-rock-bark'),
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
  return mesh;
}

/** The rock's plants as instanced meshes (tufts, shrubs, sapling trunks and crowns), added to `root`. */
function addPlants(root: Object3D, kit: Kit, plants: readonly RockPlant[]): void {
  const tufts = plants.filter((p) => p.kind === 'tuft');
  const shrubs = plants.filter((p) => p.kind === 'shrub');
  const saplings = plants.filter((p) => p.kind === 'sapling');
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
    instanced(kit.trunk, kit.bark, saplings, (p) => {
      at.set(p.x, p.y, p.z);
      sc.set(p.s * 0.8, 3 * p.s, p.s * 0.8);
      c.copy(C_BARK());
    }),
    // Three crowns per sapling, overlapping into one loose, irregular leaf mass over a bare lower trunk.
    instanced(kit.shrub, kit.plant, [...saplings, ...saplings, ...saplings], (p, i) => {
      const k = Math.floor(i / saplings.length);
      const side = k === 1 ? 1 : k === 0 ? -1 : 0;
      at.set(p.x + side * 0.3 * p.s, p.y + p.s * (1.7 + 0.45 * k), p.z + side * 0.15 * p.s);
      const k1 = [0.85, 0.75, 0.6][k] ?? 0.7;
      sc.set(p.s * k1, p.s * k1 * 0.85, p.s * k1);
      c.copy(C_LEAF()).offsetHSL(0, 0, (p.tint - 0.5) * 0.08 + 0.04 * (k % 2) - 0.03);
    }),
  ];
  for (const mesh of meshes) if (mesh) root.add(mesh);
}

/**
 * The rock refuge (`model` form, architecture §3.3): each placement's outcrop is built for its refuge definition, so
 * the procedural rock keeps its per-definition shape. `RefugeGround` passes a `Mesh` slot carrying its own material;
 * this adds the worn patch, the interior's veils and the plants (the forest's own tuft and shrub kits, shared by
 * every rock) as its children. With no placement (the debug placement) the copy is empty. The look exists for the
 * debug placement only, made on first read.
 */
export function rockModel(ctx: LookContext): ModelContent {
  let look: ActorLook | null = null;
  let kit: Kit | null = null;
  return {
    form: 'model',
    kind: 'procedural',
    stats: { triangles: 0, bones: 0, bytes: 0 },
    get look() {
      return (look ??= createActorLook(ctx.fog, { ...MATERIALS_3D.DEFAULT_LOOK_SPEC, contour: 'large' }, ctx.ember, 'content'));
    },
    instantiate(slot?: Object3D, placement?): ContentInstance {
      if (!placement) return { root: slot ?? new Group(), bone: none, socket: none, dispose: none };
      if (!(slot instanceof Mesh)) throw new Error('refuge-rock: a placed outcrop is built into a Mesh slot');
      const k = (kit ??= kitOf(ctx));
      const b = rockOutcropBuild(placement.def, placement.detail, (x) => placement.footAt(x), undefined, placement.actorBase);
      slot.geometry = b.geometry;
      const worn = new Mesh(b.worn, k.worn);
      const veil = new Mesh(b.veil, k.veil);
      worn.userData.noShadow = veil.userData.noShadow = true;
      worn.renderOrder = 1;
      veil.renderOrder = 2;
      slot.add(worn, veil);
      addPlants(slot, k, b.plants);
      return {
        root: slot,
        bone: none,
        socket: none,
        dispose: () => {
          b.geometry.dispose();
          b.worn.dispose();
          b.veil.dispose();
          for (const o of slot.children) if (o instanceof InstancedMesh) o.dispose();
          slot.clear();
        },
      };
    },
    dispose() {
      look?.dispose();
      if (!kit) return;
      for (const g of [kit.tuft, kit.shrub, kit.trunk]) g.dispose();
      for (const m of [kit.plant, kit.bark, kit.worn, kit.veil]) m.dispose();
      kit = null;
    },
  };
}
