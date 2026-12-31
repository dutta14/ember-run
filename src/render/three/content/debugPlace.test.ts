import { Color, Group, MeshLambertMaterial, Scene, Skeleton, Vector4, type Mesh, type WebGLRenderer } from 'three';
import { parseManifest } from '../../../content/manifest';
import { ContentRegistry } from '../../../content/registry';
import { validateEntry } from '../../../content/schema';
import { DebugPlace } from '../diagnostics';
import type { Display } from '../display';
import type { Frame } from '../frame';
import { createFogUniforms } from '../materials';
import { FOX_BONE } from '../species/foxSkeleton';
import { foxGaitHz } from '../species/gait';
import { createPose, foxGaitPose } from './bindQuadruped';
import { GENERATORS } from './generators';
import { ContentLoader, createContentLoader } from './loader';

const ctx = { fog: createFogUniforms(), ember: { uEmber: { value: new Vector4() }, uEmberCol: { value: new Color() } } };
const json = (id: string): Record<string, unknown> => ({
  contract: 1,
  id,
  type: 'species',
  sizeClass: 'small-animal',
  heightM: 0.77,
  motion: 'skinned',
  skeleton: 'quadruped',
  sockets: ['socket_mouth', 'socket_back', 'socket_head'],
  proceduralMotion: true,
  critical: false,
  source: { kind: 'procedural', generator: 'fox', params: {} },
  licence: { origin: 'authored', spdx: 'MIT', author: 'Ember Run' },
});
const pine = { contract: 1, id: 'pine', type: 'trees', sizeClass: 'tree', heightM: 18, motion: 'static', critical: false, source: { kind: 'procedural', generator: 'pine', params: {} }, licence: { origin: 'authored', spdx: 'MIT', author: 'Ember Run' } };
const treeReg = () => new ContentRegistry(parseManifest({ '/content/trees/pine.json': pine }, {}, validateEntry));
const loader = () => createContentLoader(new ContentRegistry(parseManifest({ '/content/species/fox.json': json('fox') }, {}, validateEntry)), ctx);
const frame = (title = false): Frame => ({ title, n: 0, dt: 1 / 60, flags: { reducedMotion: false, reducedFlash: false }, weather: { smoke: 0 } }) as unknown as Frame;
const ground = { heightAt: (x: number) => x / 10 };
const LANE = 0.15;
/** No WebGL here: `sense` skips the colour read but still tallies what the finished frame drew. */
const gl = { getContext: () => null, domElement: { width: 0, height: 0 } } as unknown as WebGLRenderer;
const display = {} as Display;
const flush = async (): Promise<void> => {
  for (let i = 0; i < 12; i++) await Promise.resolve();
};

/**
 * The fore leg's bend instance `i` of `n` should hold after `frames` posed frames at the preview trot (2.5 m/s). The
 * first `run` frame only requests the handle, so `run(place, k)` poses `k - 1` frames.
 */
function legAt(frames: number, i: number, n: number): number {
  const pose = createPose();
  let phase = 0;
  for (let k = 0; k < frames; k++) phase = (phase + (1 / 60) * foxGaitHz(2.5)) % 1;
  foxGaitPose(pose, (phase + i / n) % 1, 2.5, 1, 1);
  return pose.bend[FOX_BONE.leg] ?? NaN;
}

/** Run `n` play frames with the fox standing at x = 10, then return the content block. */
async function run(place: DebugPlace, n = 2, tier: 'high' | 'medium' | 'low' = 'high', title = false) {
  for (let i = 0; i < n; i++) {
    place.update(frame(title), 10, 0, LANE, 1, ground, tier);
    place.sense(gl, display);
    await flush();
  }
  return place.facts();
}

describe('DebugPlace (?debug=1&asset=)', () => {
  it('places two instances 3 m and 4.5 m ahead of the fox, on the ground in its lane, each on its own gait phase', async () => {
    const scene = new Scene();
    const place = new DebugPlace(loader(), { id: 'fox' }, scene, ctx);
    const placed = (await run(place, 3)).placed;
    expect(placed).toMatchObject({ id: 'fox', kind: 'procedural', tier: 'high', bones: 23, missingFrames: 0 });
    expect(placed?.sockets).toEqual({ socket_mouth: true, socket_back: true, socket_head: true });
    expect(placed?.instances.map((i) => [i.x, i.visible])).toEqual([
      [13, true],
      [14.5, true],
    ]);
    const roots = scene.children;
    expect(roots.map((r) => [r.position.y, r.position.z])).toEqual([
      [1.3, LANE],
      [1.45, LANE],
    ]);
    placed?.instances.forEach((inst, i) => expect(inst.sampleBoneZ, `instance ${i}`).toBeCloseTo(legAt(2, i, 2), 6));
    expect(legAt(2, 0, 2)).not.toBeCloseTo(legAt(2, 1, 2), 3);
  });

  it('runs the fox gait at a trot while the fox stands, advancing every instance each frame (criterion 13, decision 58)', async () => {
    const place = new DebugPlace(loader(), { id: 'fox' }, new Scene(), ctx);
    const before = (await run(place, 2)).placed?.instances.map((i) => i.sampleBoneZ) ?? [];
    const after = (await run(place, 1)).placed?.instances.map((i) => i.sampleBoneZ) ?? [];
    after.forEach((z, i) => {
      expect(z, `instance ${i}`).toBeCloseTo(legAt(2, i, 2), 6);
      expect(z, `instance ${i} moved`).not.toBeCloseTo(before[i] ?? NaN, 4);
    });
  });

  it('a batch id places nothing and reports it is not placeable', async () => {
    const reg = new ContentRegistry(parseManifest({ '/content/species/parent-owl.json': { ...json('parent-owl'), heightM: 0.3, sockets: undefined, source: { kind: 'procedural', generator: 'parent-owl', params: {} } } }, {}, validateEntry));
    const scene = new Scene();
    const place = new DebugPlace(createContentLoader(reg, ctx), { id: 'parent-owl' }, scene, ctx);
    const c = await run(place, 3);
    expect(c.placed).toBeNull();
    expect(scene.children).toHaveLength(0);
    expect(c.errors).toEqual(['Content id "parent-owl" is a batch; only models and kits can be placed']);
  });

  it('a kit id (a tree) places lit LOD0 copies at its manifest height, with no rig or sockets (decision 60)', async () => {
    const scene = new Scene();
    const c = await run(new DebugPlace(createContentLoader(treeReg(), ctx), { id: 'pine' }, scene, ctx), 3);
    expect(c.errors).toEqual([]);
    expect(c.placed).toMatchObject({ id: 'pine', kind: 'procedural', tier: 'high', bones: 0, sockets: {}, missingFrames: 0 });
    expect(c.placed?.triangles).toBeGreaterThan(0);
    expect(c.placed?.instances.map((i) => [i.x, i.visible, i.sampleBoneZ])).toEqual([
      [13, true, null],
      [14.5, true, null],
    ]);
    const meshes = scene.children.map((r) => r.children[0] as Mesh);
    expect(meshes.map((m) => m.scale.y)).toEqual([18, 18]);
    const [a, b] = meshes;
    expect(a?.material, 'one lit look shared by every copy').toBe(b?.material);
    expect(a?.material).toBeInstanceOf(MeshLambertMaterial);
    expect(a?.geometry.getAttribute('color')?.count).toBe(a?.geometry.getAttribute('position').count);
  });

  it('a kit tier change swaps every copy on one frame and frees the old look and geometry, never drawing an empty frame', async () => {
    const reg = treeReg();
    let open: () => void = () => undefined;
    const gate = new Promise<void>((r) => (open = r));
    const l = new ContentLoader(reg, async (_e, tier) => {
      if (tier === 'low') await gate;
      return GENERATORS.pine(ctx, tier, {});
    });
    const scene = new Scene();
    const place = new DebugPlace(l, { id: 'pine' }, scene, ctx);
    await run(place, 2, 'high');
    const old = scene.children.map((r) => r.children[0] as Mesh);
    const freed = old.map((m) => [vi.spyOn(m.material as MeshLambertMaterial, 'dispose'), vi.spyOn(m.geometry, 'dispose')]);
    expect((await run(place, 2, 'low')).placed?.tier).toBe('high');
    expect(scene.children.map((r) => r.children[0])).toEqual(old);
    open();
    const c = await run(place, 2, 'low');
    expect(c.placed).toMatchObject({ tier: 'low', missingFrames: 0 });
    expect(scene.children).toHaveLength(2);
    expect(scene.children.some((r) => old.includes(r.children[0] as Mesh))).toBe(false);
    for (const spy of freed.flat()) expect(spy).toHaveBeenCalled();
  });

  it('?count= places n instances 1.5 m apart, alternating lanes, each with its own skeleton on its own gait phase', async () => {
    const scene = new Scene();
    const place = new DebugPlace(loader(), { id: 'fox', count: 15 }, scene, ctx);
    const placed = (await run(place)).placed;
    expect(placed?.instances).toHaveLength(15);
    expect(placed?.instances[14]?.x).toBeCloseTo(10 + 3 + 14 * 1.5, 6);
    expect(scene.children[0]?.position.z).toBe(LANE);
    expect(scene.children[1]?.position.z).toBeLessThan(LANE);
    expect(new Set(placed?.instances.map((i) => i.sampleBoneZ?.toFixed(6))).size).toBe(15);
    expect(new Set(scene.children).size).toBe(15);
  });

  it('?turn= yaws instance i by i × turn degrees (a turntable in one frame)', async () => {
    const scene = new Scene();
    await run(new DebugPlace(loader(), { id: 'fox', count: 3, turn: 90 }, scene, ctx));
    expect(scene.children.map((c) => c.rotation.y)).toEqual([0, Math.PI / 2, Math.PI]);
  });

  it('an unknown id places nothing and reports its error once', async () => {
    const place = new DebugPlace(loader(), { id: 'nope' }, new Scene(), ctx);
    const c = await run(place, 5);
    expect(c.placed).toBeNull();
    expect(c.errors).toEqual(['Unknown content id "nope"']);
  });

  it('a tier change swaps every instance on one frame and frees the old handle, never drawing an empty frame', async () => {
    const scene = new Scene();
    const l = loader();
    const place = new DebugPlace(l, { id: 'fox' }, scene, ctx);
    await run(place, 2, 'high');
    // Borrow the drawn handle to watch it; the placement's own count keeps it alive.
    const high = await l.acquire('fox', 'high');
    l.release(high);
    const dispose = vi.spyOn(high, 'dispose');
    const bones = vi.spyOn(Skeleton.prototype, 'dispose');
    const c = await run(place, 3, 'low');
    expect(c.placed).toMatchObject({ tier: 'low', missingFrames: 0 });
    expect(scene.children).toHaveLength(2);
    expect(dispose).toHaveBeenCalledOnce();
    expect(bones, 'each old instance frees its bone texture').toHaveBeenCalledTimes(2);
    bones.mockRestore();
  });

  it('counts every play frame whose drawn scene reaches no placed mesh as missing', async () => {
    const scene = new Scene();
    const group = new Group();
    scene.add(group);
    const place = new DebugPlace(loader(), { id: 'fox' }, group, ctx);
    await run(place, 2);
    group.visible = false;
    expect((await run(place, 3)).placed?.missingFrames).toBe(3);
    group.visible = true;
    scene.remove(group);
    expect((await run(place, 2)).placed?.missingFrames).toBe(5);
    scene.add(group);
    expect((await run(place, 2)).placed?.missingFrames).toBe(5);
  });

  it('a tier drop whose model takes several frames to load keeps drawing the old tier on every one of them', async () => {
    let open: () => void = () => undefined;
    const gate = new Promise<void>((r) => (open = r));
    const reg = new ContentRegistry(parseManifest({ '/content/species/fox.json': json('fox') }, {}, validateEntry));
    const l = new ContentLoader(reg, async (_e, tier) => {
      if (tier === 'low') await gate;
      return GENERATORS.fox(ctx, tier, {});
    });
    const scene = new Scene();
    const place = new DebugPlace(l, { id: 'fox' }, scene, ctx);
    await run(place, 2, 'high');
    const highRoots = [...scene.children];
    expect(highRoots).toHaveLength(2);
    for (let i = 0; i < 6; i++) {
      const c = await run(place, 1, 'low');
      expect(c.placed?.tier, `frame ${i}`).toBe('high');
      expect(scene.children, `frame ${i}`).toEqual(highRoots);
      expect(c.placed?.instances.every((x) => x.visible)).toBe(true);
    }
    open();
    const c = await run(place, 2, 'low');
    expect(c.placed).toMatchObject({ tier: 'low', missingFrames: 0 });
    expect(scene.children).toHaveLength(2);
    expect(scene.children.some((o) => highRoots.includes(o))).toBe(false);
  });

  it('a failed tier drop keeps the last good tier drawn and records one error', async () => {
    const reg = new ContentRegistry(parseManifest({ '/content/species/fox.json': json('fox') }, {}, validateEntry));
    const l = new ContentLoader(reg, async (_e, tier) => {
      if (tier === 'low') throw new Error('HTTP 404');
      return GENERATORS.fox(ctx, tier, {});
    });
    const scene = new Scene();
    const place = new DebugPlace(l, { id: 'fox' }, scene, ctx);
    await run(place, 2, 'high');
    const c = await run(place, 4, 'low');
    expect(c.placed).toMatchObject({ tier: 'high', missingFrames: 0 });
    expect(scene.children).toHaveLength(2);
    expect(c.errors).toEqual(['fox Low: HTTP 404']);
  });

  it('hides its instances on the title screen and leaves the scene on dispose', async () => {
    const scene = new Scene();
    const place = new DebugPlace(loader(), { id: 'fox' }, scene, ctx);
    const c = await run(place, 2, 'high', true);
    expect(c.placed?.instances.every((i) => !i.visible)).toBe(true);
    expect(c.placed?.missingFrames).toBe(0);
    place.dispose();
    expect(scene.children).toHaveLength(0);
  });
});
