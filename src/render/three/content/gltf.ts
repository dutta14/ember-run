import { type Bone, type BufferGeometry, Group, Mesh, type Material, MeshLambertMaterial, MeshStandardMaterial, type Object3D, type Skeleton, SkinnedMesh, type Texture, Vector3 } from 'three';
import { type GLTF, GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { KIT_SOCKETS, type KitPartName } from '../../../content/contract';
import type { ContentEntry } from '../../../content/schema';
import { withOutlineNormals } from '../geometry';
import { createActorLook } from '../look';
import { MaterialAdapter } from './adaptMaterial';
import { applyDepthFog } from '../materials';
import { parseTree } from './treeConform';
import { rockKitPlacer } from './generators/kitRock';
import type { KitPartShape, KitShapes } from '../refugeKinds/rockKit';
import { measureInterior } from '../refugeKinds/rockInterior';
import type { ContentInstance, KitContent, LookContext, ModelContent } from './types';
import { MATERIALS_3D } from '../../../config/look/three/scene';
import { ROCK_KIT_3D } from '../../../config/look/three/refuges';
import { C_MEADOW } from '../terrain/shared';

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

const at = new Vector3();

/** A loaded object's node name as written in the file (three.js makes duplicate names unique with a suffix). */
function fileName(gltf: GLTF, o: Object3D): string {
  const at = gltf.parser.associations.get(o);
  const i = at?.nodes;
  return (i === undefined ? undefined : gltf.parser.json.nodes?.[i]?.name) ?? o.name;
}

/**
 * The kit's material in the scenery's look, as M9.98's procedural rock (decision 49): Lambert over the authored base
 * colour and normal map with the scenery's full depth fog. Not the actor look: its sky rim and lift are for animals,
 * and on 20 m of rock they washed the turf pale and lit grazing faces white.
 */
function kitMaterial(src: Material, ctx: LookContext, turf: boolean): MeshLambertMaterial {
  const pbr = src instanceof MeshStandardMaterial ? src : null;
  const m = new MeshLambertMaterial({ map: pbr?.map ?? null, normalMap: pbr?.normalMap ?? null, side: src.side });
  if (pbr) {
    m.color.copy(pbr.color);
    m.normalScale.copy(pbr.normalScale);
  }
  const K = ROCK_KIT_3D;
  m.onBeforeCompile = (shader) => {
    applyDepthFog(shader, ctx.fog);
    if (!turf) return;
    // Decision 51: the knoll's turf texels (green over red and blue) pulled toward the biome's meadow ground, as M9.98's
    // turf was (decision 71 of M9.98), lifted a little, and its sky fill raised so the shoulders in shade sit near the lit
    // meadow; the stone (grey) and
    // the turf's grain (half its own value kept) stay.
    shader.uniforms.uMeadow = { value: C_MEADOW };
    shader.uniforms.uTurfK = { value: K.TURF_MEADOW_K };
    shader.uniforms.uTurfG = { value: K.TURF_GREEN };
    shader.uniforms.uTurfLift = { value: K.TURF_LIFT };
    shader.uniforms.uTurfFill = { value: K.TURF_FILL };
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', 'uniform vec3 uMeadow;\nuniform float uTurfK;\nuniform vec2 uTurfG;\nuniform float uTurfLift;\nuniform float uTurfFill;\nfloat erTurf = 0.0;\nvoid main() {')
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        {
          vec3 c = diffuseColor.rgb;
          float green = (c.g - max(c.r, c.b)) / max(c.g, 1e-3);
          float w = smoothstep(uTurfG.x, uTurfG.y, green) * uTurfK;
          float v = dot(c, vec3(0.2126, 0.7152, 0.0722)) / max(dot(uMeadow, vec3(0.2126, 0.7152, 0.0722)), 1e-3);
          erTurf = w / max(uTurfK, 1e-3);
          diffuseColor.rgb = mix(c, uMeadow * mix(1.0, v, 0.5), w) * (1.0 + (uTurfLift - 1.0) * erTurf);
        }`,
      )
      .replace('vec3 outgoingLight =', 'reflectedLight.indirectDiffuse *= 1.0 + (uTurfFill - 1.0) * erTurf;\n\tvec3 outgoingLight =');
  };
  m.customProgramCacheKey = () => (turf ? 'er-rock-kit-turf' : 'er-rock-kit');
  return m;
}

/**
 * Parse a refuge rock kit (contract 2, M9.982 architecture §3): no conform (a kit is authored in the game's frame, +Y
 * up, its front +Z), each declared part's geometry kept in its own frame with its measured box, its mouth sockets
 * (cores) and its triangles, and the kit's one material in the scenery's look (`kitMaterial`). Placing a
 * rock is `rockKit.place`; a copy with no placement is the whole file as authored (the debug placement).
 */
export async function parseRockKit(bytes: ArrayBuffer, entry: ContentEntry, ctx: LookContext): Promise<ModelContent> {
  const gltf = await new GLTFLoader().parseAsync(bytes, '');
  // The handle's look (its interface); the kit draws nothing with it.
  const look = createActorLook(ctx.fog, { ...MATERIALS_3D.DEFAULT_LOOK_SPEC, contour: 'large', length: entry.heightM ?? MATERIALS_3D.DEFAULT_LOOK_SPEC.length }, ctx.ember, 'content', false);
  const geos: Partial<Record<KitPartName, BufferGeometry>> = {};
  const shapes: KitShapes = {};
  const sources = new Set<Material>();
  let material: MeshLambertMaterial | null = null;
  let triangles = 0;
  gltf.scene.updateMatrixWorld(true);
  for (const name of entry.parts ?? []) {
    const node = gltf.scene.getObjectByName(name);
    if (!(node instanceof Mesh)) throw new Error(`kit part "${name}" is not one mesh`);
    const g = node.geometry as BufferGeometry;
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    g.computeBoundingBox();
    g.computeBoundingSphere();
    const src = node.material as Material;
    sources.add(src);
    material ??= kitMaterial(src, ctx, entry.parts?.includes('shoulder_l') ?? false);
    const tris = (g.index?.count ?? g.getAttribute('position').count) / 3;
    triangles += tris;
    const box = g.boundingBox;
    if (!box) throw new Error(`kit part "${name}" has no geometry`);
    // Both cores carry sockets of the same names and three.js renames the second (`socket_mouth_l_1`): find each
    // core's own by the file's node name, among its descendants.
    const socket = (s: string): [number, number, number] | null => {
      let o: Object3D | undefined;
      node.traverse((c) => {
        if (!o && c !== node && fileName(gltf, c) === s) o = c;
      });
      if (!o) return null;
      node.worldToLocal(o.getWorldPosition(at));
      return [at.x, at.y, at.z];
    };
    const [l, r] = KIT_SOCKETS.map(socket);
    const ends: [number, number] = [-Infinity, -Infinity];
    const pos = g.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      if (x <= box.min.x + ROCK_KIT_3D.END_M) ends[0] = Math.max(ends[0], y);
      if (x >= box.max.x - ROCK_KIT_3D.END_M) ends[1] = Math.max(ends[1], y);
    }
    const shape: KitPartShape = { min: [box.min.x, box.min.y, box.min.z], max: [box.max.x, box.max.y, box.max.z], triangles: tris, ends };
    shapes[name] = l && r ? { ...shape, sockets: { l, r }, interior: measureInterior(g, { l, r }) } : shape;
    geos[name] = g;
  }
  if (!material) throw new Error('a rock kit with no parts');
  const placer = rockKitPlacer(ctx, { geos, shapes, material });
  const textures = new Set<Texture>();
  for (const m of sources) texturesOf(m, textures);
  return {
    form: 'model',
    kind: 'authored',
    stats: { triangles, bones: 0, bytes: bytes.byteLength },
    look,
    rockKit: placer,
    instantiate(slot?: Object3D, placement?): ContentInstance {
      const none = (): undefined => undefined;
      const root = slot ?? new Group();
      const placed = placement ? placer.place(root, placement) : null;
      if (placed) return placed;
      if (placement) throw new Error(`${entry.id}: the kit can't build rock ${placement.def.id}`);
      for (const name of entry.parts ?? []) {
        const g = geos[name];
        if (g) root.add(new Mesh(g, material));
      }
      return { root, bone: none, socket: none, dispose: () => root.clear() };
    },
    dispose() {
      placer.dispose();
      for (const g of Object.values(geos)) g.dispose();
      for (const t of textures) t.dispose();
      for (const m of sources) m.dispose();
      material?.dispose();
      look.dispose();
    },
  };
}

/** Fetch and parse an authored entry's file for one tier: a tree through the tree conform, a refuge kit as a kit, anything else as a model. */
export async function loadAuthored(url: string, entry: ContentEntry, ctx: LookContext): Promise<ModelContent | KitContent> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  const bytes = await res.arrayBuffer();
  if (entry.type === 'trees') return parseTree(bytes, url);
  return entry.parts ? parseRockKit(bytes, entry, ctx) : parseAuthored(bytes, entry, ctx);
}
