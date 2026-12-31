import { Bone, BufferAttribute, Group, Matrix3, Matrix4, Object3D, Skeleton, SkinnedMesh, Vector3, type BufferGeometry, type Material } from 'three';
import type { SocketName } from '../../../content/contract';
import { ACTOR_ART } from '../../../config/look/actors/shared';
import { mergeOwned, withOutlineNormals } from '../geometry';
import type { ContentInstance } from './types';

export type Vec3 = readonly [number, number, number];

/** One bone of a procedural rig: its contract name, parent, and its head in the animal's bind (rest) pose. */
export interface RigBone {
  readonly name: string;
  readonly parent: string | null;
  readonly at: Vec3;
}

/** One faceted piece weighted 1 to `bone`, already placed in the animal's bind pose; `hull` null draws no contour. */
export interface RigPiece {
  readonly bone: string;
  readonly geo: BufferGeometry;
  readonly hull: BufferGeometry | null;
}

/** A procedural follower's rig (decision 3): bones, the merged rigid-skinned body and its contour hull, and its sockets. */
export interface RigidBody {
  readonly bones: readonly RigBone[];
  readonly geo: BufferGeometry;
  readonly hull: BufferGeometry | null;
  /** Socket → [bone, offset from the bone's head]. */
  readonly sockets: Readonly<Partial<Record<SocketName, readonly [bone: string, x: number, y: number, z: number]>>>;
}

const N3 = new Matrix3();
const V = new Vector3();

/** A built piece: its faces and its contour hull (null when every part is below the outline's `minPart`). */
export interface RigShape {
  geo: BufferGeometry;
  hull: BufferGeometry | null;
}

/** `kit.shape` for a rig piece: small pieces (a paw, an ear tip) may have no hull part at all, at any `minPart`. */
export function rigShape(parts: BufferGeometry[]): RigShape {
  const big = parts.filter((p) => {
    p.computeBoundingSphere();
    return (p.boundingSphere?.radius ?? 0) >= ACTOR_ART.OUTLINE.minPart;
  });
  return { geo: mergeOwned(parts), hull: big.length ? withOutlineNormals(mergeOwned(big.map((p) => p.clone()))) : null };
}

/** Move a built piece (and its hull, whose `outlineNormal`s turn with it) by `m` into the bind pose, onto `bone`. */
export function piece(bone: string, s: RigShape, m?: Matrix4): RigPiece {
  if (m) {
    s.geo.applyMatrix4(m);
    if (s.hull) {
      s.hull.applyMatrix4(m);
      const on = s.hull.getAttribute('outlineNormal');
      if (on) {
        N3.getNormalMatrix(m);
        for (let i = 0; i < on.count; i++) {
          V.fromBufferAttribute(on, i).applyMatrix3(N3).normalize();
          on.setXYZ(i, V.x, V.y, V.z);
        }
      }
    }
  }
  return { bone, geo: s.geo, hull: s.hull };
}

/** Bone influences per vertex (three's skinning attributes are vec4s). */
const SLOTS = 4;

function skin(g: BufferGeometry, b: number): BufferGeometry {
  const n = g.getAttribute('position').count;
  const idx = new Uint16Array(n * SLOTS);
  const w = new Float32Array(n * SLOTS);
  for (let v = 0; v < n; v++) {
    idx[v * SLOTS] = b;
    w[v * SLOTS] = 1;
  }
  g.setAttribute('skinIndex', new BufferAttribute(idx, SLOTS));
  g.setAttribute('skinWeight', new BufferAttribute(w, SLOTS));
  return g;
}

/** Weight every piece to its bone and merge them: one body geometry and one hull (decision 3). Throws on an unknown bone. */
export function rigidBody(bones: readonly RigBone[], pieces: readonly RigPiece[], sockets: RigidBody['sockets'] = {}): RigidBody {
  const index = new Map(bones.map((b, i) => [b.name, i]));
  const geos: BufferGeometry[] = [];
  const hulls: BufferGeometry[] = [];
  for (const p of pieces) {
    const b = index.get(p.bone);
    if (b === undefined) throw new Error(`rigidBody: no bone "${p.bone}"`);
    geos.push(skin(p.geo, b));
    if (p.hull) hulls.push(skin(p.hull, b));
  }
  return { bones, geo: mergeOwned(geos), hull: hulls.length ? mergeOwned(hulls) : null, sockets };
}

/** Triangles drawn per copy (the body; the hull is the contour pass). */
export const rigTriangles = (r: RigidBody): number => (r.geo.index?.count ?? r.geo.getAttribute('position').count) / 3;

/**
 * One copy of a rigid body: named bones at their bind heads (identity rest rotations, contract §5), the body skinned
 * with `lit` and the hull with each of `hulls`, under a new root at the feet. Sockets are made on first ask.
 */
export function rigidInstance(rig: RigidBody, lit: Material, hulls: readonly Material[]): ContentInstance {
  const root = new Group();
  const bones = rig.bones.map((b) => {
    const bone = new Bone();
    bone.name = b.name;
    return bone;
  });
  const byName = new Map<string, Bone>();
  rig.bones.forEach((b, i) => {
    const bone = bones[i] as Bone;
    byName.set(b.name, bone);
    const parent = b.parent === null ? undefined : rig.bones.find((p) => p.name === b.parent);
    bone.position.set(b.at[0] - (parent?.at[0] ?? 0), b.at[1] - (parent?.at[1] ?? 0), b.at[2] - (parent?.at[2] ?? 0));
    if (parent) byName.get(parent.name)?.add(bone);
    else root.add(bone);
  });
  root.updateMatrixWorld(true);
  const skeleton = new Skeleton(bones);
  const mk = (g: BufferGeometry, m: Material): void => {
    const s = new SkinnedMesh(g, m);
    s.frustumCulled = false;
    root.add(s);
    s.updateMatrixWorld(true);
    s.bind(skeleton, new Matrix4());
  };
  mk(rig.geo, lit);
  if (rig.hull) for (const m of hulls) mk(rig.hull, m);
  const sockets = new Map<SocketName, Object3D>();
  return {
    root,
    skeleton,
    bone: (name) => byName.get(name),
    socket: (name) => {
      let s = sockets.get(name);
      const at = rig.sockets[name];
      if (!s && at) {
        s = new Object3D();
        s.name = name;
        s.position.set(at[1], at[2], at[3]);
        byName.get(at[0])?.add(s);
        sockets.set(name, s);
      }
      return s;
    },
    dispose: () => skeleton.dispose(),
  };
}
