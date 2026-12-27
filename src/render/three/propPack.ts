import { BufferAttribute, BufferGeometry, Color, Mesh, MeshLambertMaterial, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { PINE_CONTENT } from '../../biomes/pine/content';
import type { HandleOf } from './content/kit';
import { KIND_ATTR, PROP_BOULDER, PROP_BOULDER_B, PROP_BOULDER_C, PROP_LOG, PROP_STUMP } from './propKinds';

/** A prop id's handle: the procedural kit, or an authored static model baked into the pack (architecture §3.4). */
export type PropHandle = HandleOf<'kit' | 'model'>;

/** The prop content ids (the pine biome's), each one slot of the packed mesh. */
export const PROP_IDS = PINE_CONTENT.props;
export type PropId = (typeof PROP_IDS)[number];

/** Mesh kinds each id fills: the boulder's three variants, the log, the stump. */
const KINDS: Readonly<Record<PropId, readonly number[]>> = { boulder: [PROP_BOULDER, PROP_BOULDER_B, PROP_BOULDER_C], log: [PROP_LOG], stump: [PROP_STUMP] };

/** Each id's unit box (min, max), the procedural pieces' bounds rounded: the instance matrix scales it to the spec's size. */
const BOX: Readonly<Record<PropId, readonly [Vector3, Vector3]>> = {
  boulder: [new Vector3(-0.4, 0, -0.4), new Vector3(0.4, 0.6, 0.4)],
  log: [new Vector3(-0.5, -1, -1), new Vector3(0.5, 1, 1)],
  stump: [new Vector3(-1, 0, -1), new Vector3(1, 1, 1)],
};

const kindOf = (g: BufferGeometry): number => g.getAttribute(KIND_ATTR).getX(0);

/**
 * An authored static model as one prop piece: every lit mesh's geometry in model space, coloured by its material
 * (× vertex colour), merged and stretched to the id's unit box. Contour meshes are left out (props draw no line).
 */
export function bakeProp(h: HandleOf<'model'>, id: PropId): BufferGeometry {
  const inst = h.instantiate();
  inst.root.updateMatrixWorld(true);
  const parts: BufferGeometry[] = [];
  const c = new Color();
  const v = new Color();
  inst.root.traverse((o) => {
    if (!(o instanceof Mesh) || !(o.material instanceof MeshLambertMaterial)) return;
    const src = (o.geometry as BufferGeometry).clone().applyMatrix4(o.matrixWorld);
    const flat = src.index ? src.toNonIndexed() : src;
    if (flat !== src) src.dispose();
    const n = flat.getAttribute('position').count;
    const vc = flat.getAttribute('color');
    const col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      c.copy(o.material.color);
      if (vc) c.multiply(v.fromBufferAttribute(vc, i));
      c.toArray(col, i * 3);
    }
    const g = new BufferGeometry();
    g.setAttribute('position', flat.getAttribute('position'));
    g.setAttribute('normal', flat.getAttribute('normal'));
    g.setAttribute('color', new BufferAttribute(col, 3));
    parts.push(g);
  });
  inst.dispose();
  const g = parts.length ? mergeGeometries(parts) : null;
  for (const p of parts) p.dispose();
  if (!g) throw new Error(`Content id "${h.id}": no lit mesh to draw as a prop`);
  g.computeBoundingBox();
  const bb = g.boundingBox;
  const [lo, hi] = BOX[id];
  if (bb) {
    const s = hi.clone().sub(lo).divide(bb.getSize(new Vector3()).max(new Vector3(1e-6, 1e-6, 1e-6)));
    g.translate(-bb.min.x, -bb.min.y, -bb.min.z).scale(s.x, s.y, s.z).translate(lo.x, lo.y, lo.z);
  }
  return g;
}

/** `id`'s pieces in the pack: the kit's own (shared), or the baked model once per mesh kind (owned, `aKind` set). */
function piecesOf(id: PropId, h: PropHandle, owned: BufferGeometry[]): readonly BufferGeometry[] {
  if (h.form === 'kit') return h.pieces;
  const baked = bakeProp(h, id);
  owned.push(baked);
  return KINDS[id].map((k) => {
    const g = baked.clone();
    g.setAttribute(KIND_ATTR, new BufferAttribute(new Float32Array(g.getAttribute('position').count).fill(k), 1));
    owned.push(g);
    return g;
  });
}

/** The one props geometry: every id's pieces in mesh-kind order (per-vertex `aKind`), merged, normals smoothed. */
export function packProps(handles: Readonly<Record<PropId, PropHandle>>): BufferGeometry {
  const owned: BufferGeometry[] = [];
  const pieces = PROP_IDS.flatMap((id) => piecesOf(id, handles[id], owned)).sort((a, b) => kindOf(a) - kindOf(b));
  const g = mergeGeometries(pieces);
  for (const p of owned) p.dispose();
  if (!g) throw new Error('props: merge failed');
  g.computeVertexNormals();
  return g;
}
