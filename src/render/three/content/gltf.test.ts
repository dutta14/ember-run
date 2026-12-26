// @vitest-environment node
import { Color, Mesh, MeshLambertMaterial, Skeleton, SkinnedMesh, Vector3, Vector4 } from 'three';
import { buildModel } from '../../../../scripts/assets/models';
import type { ContentEntry } from '../../../content/schema';
import { createFogUniforms } from '../materials';
import { parseAuthored } from './gltf';

const entry: ContentEntry = {
  contract: 1,
  id: 'test-quadruped',
  type: 'species',
  sizeClass: 'small-animal',
  heightM: 0.45,
  motion: 'skinned',
  skeleton: 'quadruped',
  sockets: ['socket_mouth', 'socket_back', 'socket_head'],
  critical: false,
  source: { kind: 'authored', tiers: { high: 'q/high.glb', medium: 'q/medium.glb', low: 'q/low.glb' } },
  licence: { origin: 'authored', spdx: 'MIT', author: 'Ember Run' },
};
const ctx = { fog: createFogUniforms(), ember: { uEmber: { value: new Vector4() }, uEmberCol: { value: new Color() } } };
const quadruped = async (): Promise<ArrayBuffer> => {
  const b = await buildModel({ skeleton: 'quadruped', boxes: 2 });
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
};
const world = (root: { getObjectByName(n: string): { getWorldPosition(v: Vector3): Vector3 } | undefined }, name: string): Vector3 => {
  const o = root.getObjectByName(name);
  if (!o) throw new Error(`no ${name}`);
  return o.getWorldPosition(new Vector3());
};

describe('gltf.ts: the authored path', () => {
  it('conforms a +Z-facing model to game axes: head ahead of tail_0 along +X, fore_upper_r on the near side (+Z)', async () => {
    const h = await parseAuthored(await quadruped(), entry, ctx);
    const { root } = h.instantiate();
    root.updateMatrixWorld(true);
    expect(world(root, 'head').x).toBeGreaterThan(world(root, 'tail_0').x);
    expect(world(root, 'fore_upper_r').z).toBeGreaterThan(0);
    expect(world(root, 'fore_upper_l').z).toBeLessThan(0);
    // Never rescaled or re-origined: the body bone keeps its height.
    expect(world(root, 'body').y).toBeCloseTo(0.42, 5);
  });

  it('reports the file stats and gives every instance its own root, sockets and skeleton', async () => {
    const bytes = await quadruped();
    const h = await parseAuthored(bytes, entry, ctx);
    expect(h.stats).toEqual({ triangles: 24, bones: 15, bytes: bytes.byteLength });
    const a = h.instantiate();
    const b = h.instantiate();
    expect(a.root).not.toBe(b.root);
    for (const s of ['socket_back', 'socket_head', 'socket_mouth'] as const) expect(a.socket(s)?.name).toBe(s);
    expect(a.socket('socket_mouth')).not.toBe(b.socket('socket_mouth'));
    expect(a.bone('fore_upper_r')?.isBone).toBe(true);
    expect(a.bone('fore_upper_r')).not.toBe(b.bone('fore_upper_r'));
    expect(a.bone('socket_mouth')).toBeUndefined();
    expect(a.skeleton && b.skeleton && a.skeleton.bones[0] !== b.skeleton.bones[0]).toBe(true);
    a.skeleton?.bones[5]?.rotation.set(0, 0, 0.5);
    expect(b.skeleton?.bones[5]?.rotation.z).toBeCloseTo(0, 9);
  });

  it('binds every skinned mesh of an instance (lit and contour) to its one skeleton, and dispose() frees it', async () => {
    const h = await parseAuthored(await quadruped(), entry, ctx);
    const a = h.instantiate();
    const skinned: SkinnedMesh[] = [];
    a.root.traverse((o) => {
      if (o instanceof SkinnedMesh) skinned.push(o);
    });
    expect(skinned.length).toBeGreaterThanOrEqual(2);
    expect(new Set(skinned.map((m) => m.skeleton))).toEqual(new Set([a.skeleton]));
    const dispose = vi.spyOn(Skeleton.prototype, 'dispose');
    a.dispose();
    expect(dispose).toHaveBeenCalledOnce();
    expect(dispose.mock.contexts[0]).toBe(a.skeleton);
    dispose.mockRestore();
  });

  it('draws every mesh with the adapted Lambert look plus a skinned contour on the same bones, shared by instances', async () => {
    const h = await parseAuthored(await quadruped(), entry, ctx);
    const meshes = (r: ReturnType<typeof h.instantiate>): Mesh[] => {
      const out: Mesh[] = [];
      r.root.traverse((o) => o instanceof Mesh && out.push(o));
      return out;
    };
    const a = meshes(h.instantiate());
    const b = meshes(h.instantiate());
    expect(a.length).toBe(2);
    const [lit, line] = a as [SkinnedMesh, SkinnedMesh];
    expect(lit.material).toBeInstanceOf(MeshLambertMaterial);
    expect(line.geometry.getAttribute('outlineNormal')).toBeDefined();
    expect(line.skeleton.bones).toEqual(lit.skeleton.bones);
    expect(b[0]?.material).toBe(lit.material);
    expect(b[0]?.geometry).toBe(lit.geometry);
    const freed = vi.fn();
    lit.geometry.addEventListener('dispose', freed);
    h.dispose();
    expect(freed).toHaveBeenCalledTimes(1);
  });
});
