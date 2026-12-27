import { BufferAttribute, BufferGeometry, type Material, Mesh, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { TREE_MATERIALS } from '../../../content/contract';
import type { KitContent } from './types';

type TreeMaterial = (typeof TREE_MATERIALS)[number];
const isTreeMaterial = (n: string): n is TreeMaterial => (TREE_MATERIALS as readonly string[]).includes(n);

/**
 * The tree conform (architecture §3.4, contract v1.1): an authored `static` tree becomes the kit `Forest` draws. Turned
 * to game axes, world transforms baked, meshes merged per material (trunk first), scaled to unit height with its feet
 * at y = 0. `aPart` is (0 trunk | 1 foliage, height, rim, whorl 0), `aAnchor` the trunk base, `aCard` zero (no cards),
 * so burn colouring, wind and the depth material work as on a procedural tree. Its one geometry serves all three
 * distance LODs. `name` (the file) prefixes a material error.
 */
export async function parseTree(bytes: ArrayBuffer, name: string): Promise<KitContent> {
  const gltf = await new GLTFLoader().parseAsync(bytes, '');
  gltf.scene.rotation.y += Math.PI / 2;
  gltf.scene.updateMatrixWorld(true);
  const parts: Record<TreeMaterial, BufferGeometry[]> = { trunk: [], foliage: [] };
  const sources: (BufferGeometry | Material)[] = [];
  gltf.scene.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    const mat = o.material as Material;
    sources.push(o.geometry, mat);
    if (!isTreeMaterial(mat.name)) throw new Error(`${name}: tree material "${mat.name}" is not "trunk" or "foliage"`);
    const src = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry;
    const g = new BufferGeometry();
    g.setAttribute('position', src.getAttribute('position').clone());
    if (src.getAttribute('normal')) g.setAttribute('normal', src.getAttribute('normal').clone());
    else g.computeVertexNormals();
    if (src !== o.geometry) src.dispose();
    parts[mat.name].push(g.applyMatrix4(o.matrixWorld));
  });
  for (const s of sources) s.dispose();
  const pieces = [...parts.trunk.map((g) => [0, g] as const), ...parts.foliage.map((g) => [1, g] as const)];
  const n = pieces.reduce((k, [, g]) => k + g.getAttribute('position').count, 0);
  const pos = new Float32Array(n * 3);
  const nor = new Float32Array(n * 3);
  const part = new Float32Array(n * 4);
  let o = 0;
  for (const [, g] of pieces) {
    pos.set(g.getAttribute('position').array, o * 3);
    nor.set(g.getAttribute('normal').array, o * 3);
    o += g.getAttribute('position').count;
  }
  const geo = new BufferGeometry().setAttribute('position', new BufferAttribute(pos, 3));
  geo.computeBoundingBox();
  const { min, max } = geo.boundingBox ?? { min: new Vector3(), max: new Vector3(0, 1, 0) };
  const s = 1 / Math.max(max.y - min.y, 1e-6);
  geo.translate(0, -min.y, 0).scale(s, s, s);
  o = 0;
  for (const [p, g] of pieces) {
    for (let i = 0; i < g.getAttribute('position').count; i++, o++) part.set([p, pos[o * 3 + 1] ?? 0, p, 0], o * 4);
    g.dispose();
  }
  geo.setAttribute('normal', new BufferAttribute(nor, 3));
  geo.setAttribute('aPart', new BufferAttribute(part, 4));
  geo.setAttribute('aAnchor', new BufferAttribute(new Float32Array(n * 3), 3));
  geo.setAttribute('aCard', new BufferAttribute(new Float32Array(n * 4), 4));
  return {
    form: 'kit',
    kind: 'authored',
    stats: { triangles: n / 3, bones: 0, bytes: bytes.byteLength },
    pieces: [geo, geo, geo],
    dispose: () => geo.dispose(),
  };
}
