import { type Bone, Group, Mesh, type Material, type Object3D, type Skeleton, SkinnedMesh, type Texture } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { ContentEntry } from '../../../content/schema';
import { withOutlineNormals } from '../geometry';
import { createActorLook } from '../look';
import { MaterialAdapter } from './adaptMaterial';
import { parseTree } from './treeConform';
import type { ContentInstance, KitContent, LookContext, ModelContent } from './types';
import { MATERIALS_3D } from '../../../config/look/three/scene';

/**
 * The authored path (architecture §5), its own lazy chunk with `GLTFLoader` and `SkeletonUtils`: the loader imports
 * this module the first time an authored entry is requested, so a build with only procedural entries never fetches it.
 */

/**
 * Turn the glTF scene to game axes, once: +90° about Y takes glTF +Z (the model's front) to the game's +X and glTF −X
 * (the animal's right) to the game's +Z near side. Never rescales or re-origins: a file that's wrong fails the validator.
 */
function conform(scene: Object3D): Group {
  scene.rotation.y += Math.PI / 2;
  return new Group().add(scene);
}

/** Every texture a source material holds (PBR maps the look ignores included), so the handle frees them all. */
function texturesOf(m: Material, out: Set<Texture>): void {
  for (const v of Object.values(m)) if (v && typeof v === 'object' && (v as Texture).isTexture) out.add(v as Texture);
}

/** Parse one `.glb` into a model: conformed, every material adapted (K11), every mesh given its contour layer. */
export async function parseAuthored(bytes: ArrayBuffer, entry: ContentEntry, ctx: LookContext): Promise<ModelContent> {
  const gltf = await new GLTFLoader().parseAsync(bytes, '');
  const small = entry.sizeClass === 'small-animal' || entry.sizeClass === 'prop-small';
  const look = createActorLook(ctx.fog, { ...MATERIALS_3D.DEFAULT_LOOK_SPEC, contour: small ? 'small' : 'large', length: entry.heightM ?? MATERIALS_3D.DEFAULT_LOOK_SPEC.length }, ctx.ember, 'content');
  const adapter = new MaterialAdapter(ctx, look);
  const geos = new Set<Mesh['geometry']>();
  const sources = new Set<Material>();
  const joints = new Set<Object3D>();
  let triangles = 0;
  const meshes: Mesh[] = [];
  gltf.scene.traverse((o) => {
    if (o instanceof Mesh) meshes.push(o);
  });
  for (const mesh of meshes) {
    const g = mesh.geometry;
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    if (look.contour && !g.getAttribute('outlineNormal')) withOutlineNormals(g);
    geos.add(g);
    triangles += (g.index?.count ?? g.getAttribute('position').count) / 3;
    const src = mesh.material as Material;
    sources.add(src);
    const a = adapter.adapt(src, g.getAttribute('color') !== undefined);
    mesh.material = a.lit;
    if (!a.contour) continue;
    const line = mesh instanceof SkinnedMesh ? new SkinnedMesh(g, a.contour) : new Mesh(g, a.contour);
    line.position.copy(mesh.position);
    line.quaternion.copy(mesh.quaternion);
    line.scale.copy(mesh.scale);
    mesh.parent?.add(line);
    if (mesh instanceof SkinnedMesh && line instanceof SkinnedMesh) line.bind(mesh.skeleton, mesh.bindMatrix);
    if (mesh instanceof SkinnedMesh) for (const b of mesh.skeleton.bones) joints.add(b);
  }
  const template = conform(gltf.scene);
  template.updateMatrixWorld(true);
  const skinned: SkinnedMesh[] = [];
  template.traverse((o) => {
    if (o instanceof SkinnedMesh) skinned.push(o);
  });
  const textures = new Set<Texture>();
  for (const m of sources) texturesOf(m, textures);
  return {
    form: 'model',
    kind: 'authored',
    stats: { triangles, bones: joints.size, bytes: bytes.byteLength },
    look,
    instantiate(parent?: Object3D): ContentInstance {
      const root = clone(template);
      parent?.add(root);
      // SkeletonUtils.clone gives every cloned SkinnedMesh its own skeleton copy; rebind each mesh to the copy made for
      // the first mesh that shared its template skeleton, so a lit mesh and its contour pose (and upload) one bone
      // texture. `clone` keeps traversal order, so the i-th skinned mesh of each tree correspond.
      const own = new Map<Skeleton, Skeleton>();
      let i = 0;
      root.traverse((o) => {
        if (!(o instanceof SkinnedMesh)) return;
        const src = skinned[i++]?.skeleton;
        if (!src) return;
        const shared = own.get(src);
        if (shared) o.bind(shared, o.bindMatrix);
        else own.set(src, o.skeleton);
      });
      const skeletons = [...own.values()];
      const dispose = (): void => {
        for (const s of skeletons) s.dispose();
      };
      const skeleton = skeletons[0];
      // Authored rigs carry the contract names (the validator checked them), so bones and sockets are found by name.
      const bone = (name: string): Bone | undefined => {
        const o = root.getObjectByName(name);
        return (o as Bone | undefined)?.isBone ? (o as Bone) : undefined;
      };
      const socket = (name: string): Object3D | undefined => root.getObjectByName(name);
      return skeleton ? { root, skeleton, bone, socket, dispose } : { root, bone, socket, dispose };
    },
    dispose() {
      for (const g of geos) g.dispose();
      for (const t of textures) t.dispose();
      for (const m of sources) m.dispose();
      adapter.dispose();
      look.dispose();
    },
  };
}

/** Fetch and parse an authored entry's file for one tier: a tree through the tree conform, anything else as a model. */
export async function loadAuthored(url: string, entry: ContentEntry, ctx: LookContext): Promise<ModelContent | KitContent> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  const bytes = await res.arrayBuffer();
  return entry.type === 'trees' ? parseTree(bytes, url) : parseAuthored(bytes, entry, ctx);
}
