import { Bone, Color, SkinnedMesh, Vector4 } from 'three';
import { parseManifest } from '../../../content/manifest';
import { ContentRegistry } from '../../../content/registry';
import { validateEntry } from '../../../content/schema';
import { createFogUniforms } from '../materials';
import { ContentLoader, createContentLoader, type BuildModel } from './loader';
import { ContentSlot } from './slot';
import type { ContentHandle, ContentModel, ModelContent } from './types';

const entry = (id: string, critical: boolean): Record<string, unknown> => ({
  contract: 1,
  id,
  type: 'species',
  sizeClass: 'small-animal',
  heightM: 0.77,
  motion: 'skinned',
  skeleton: 'quadruped',
  proceduralMotion: true,
  critical,
  source: { kind: 'procedural', generator: 'fox', params: {} },
  licence: { origin: 'authored', spdx: 'MIT', author: 'Ember Run' },
});
const registry = (...ids: [string, boolean][]): ContentRegistry => new ContentRegistry(parseManifest(Object.fromEntries(ids.map(([id, c]) => [`/content/species/${id}.json`, entry(id, c)])), {}, validateEntry));

/** A model stub that counts its disposals. */
function model(): ModelContent & { disposed: number } {
  const m = {
    form: 'model' as const,
    kind: 'procedural' as const,
    stats: { triangles: 1, bones: 0, bytes: 0 },
    look: null as unknown as ModelContent['look'],
    instantiate: () => ({ root: new Bone(), bone: () => undefined, socket: () => undefined, dispose: () => undefined }),
    disposed: 0,
    dispose: () => void m.disposed++,
  };
  return m;
}

/** A build whose results the test resolves (or rejects) by hand, in any order. */
function deferredBuild(): { build: BuildModel; calls: { tier: string; resolve: (m: ContentModel) => void; reject: (e: Error) => void }[] } {
  const calls: { tier: string; resolve: (m: ContentModel) => void; reject: (e: Error) => void }[] = [];
  const build: BuildModel = (_e, tier) => new Promise((resolve, reject) => calls.push({ tier, resolve, reject }));
  return { build, calls };
}
const flush = async (): Promise<void> => {
  for (let i = 0; i < 12; i++) await Promise.resolve();
};
/** A slot whose consumer records every swap as [next tier, previous tier]. */
function slotOf(loader: ContentLoader): { slot: ContentSlot; swaps: [string, string | null][] } {
  const swaps: [string, string | null][] = [];
  const slot = new ContentSlot(loader, 'a', (next: ContentHandle, prev: ContentHandle | null) => swaps.push([next.tier, prev?.tier ?? null]));
  return { slot, swaps };
}

describe('ContentLoader', () => {
  it('builds each (id, tier) once and gives both callers the same handle; tiers are separate handles', async () => {
    const build = vi.fn<BuildModel>(async () => model());
    const loader = new ContentLoader(registry(['a', false]), build);
    const [h1, h2, low] = await Promise.all([loader.acquire('a', 'high'), loader.acquire('a', 'high'), loader.acquire('a', 'low')]);
    expect(h1).toBe(h2);
    expect(low).not.toBe(h1);
    expect(build).toHaveBeenCalledTimes(2);
    expect([h1.id, h1.tier, low.tier]).toEqual(['a', 'high', 'low']);
  });

  it('starts its error list with the manifest problems so diagnostics show them', () => {
    const bad = new ContentRegistry(parseManifest({ '/content/species/x.json': { id: 'x' } }, {}, validateEntry));
    expect(bad.errors.length).toBeGreaterThan(0);
    expect(new ContentLoader(bad, async () => model()).errors).toEqual(bad.errors);
  });

  it('rejects an unknown id with the spec message and records it once', async () => {
    const loader = new ContentLoader(registry(), async () => model());
    await expect(loader.acquire('nope', 'high')).rejects.toThrow('Unknown content id "nope"');
    await expect(loader.acquire('nope', 'low')).rejects.toThrow();
    expect(loader.errors).toEqual(['Unknown content id "nope"']);
  });

  it('retries a failing non-critical entry once, then records exactly one error and the slot draws nothing', async () => {
    const build = vi.fn<BuildModel>(async () => Promise.reject(new Error('HTTP 404')));
    const loader = new ContentLoader(registry(['a', false]), build);
    const { slot } = slotOf(loader);
    slot.request('high');
    await flush();
    expect(build).toHaveBeenCalledTimes(2);
    expect(slot.current).toBeNull();
    expect(slot.failed).toBe(true);
    expect(loader.errors).toEqual(['a High: HTTP 404']);
  });

  it('keeps the last good handle when a later tier fails', async () => {
    const { build, calls } = deferredBuild();
    const loader = new ContentLoader(registry(['a', false]), build);
    const { slot } = slotOf(loader);
    slot.request('high');
    await flush();
    calls[0]?.resolve(model());
    await flush();
    const high = slot.current;
    slot.request('low');
    await flush();
    calls[1]?.reject(new Error('x'));
    await flush();
    calls[2]?.reject(new Error('x'));
    await flush();
    expect(slot.current).toBe(high);
    expect(slot.failed).toBe(false);
    expect(loader.errors).toEqual(['a Low: x']);
  });

  it('preloads every critical entry, holds it, and rejects the start (no retry) when one fails', async () => {
    const ok = new ContentLoader(registry(['fox', true], ['extra', false]), async () => model());
    await ok.preload('medium');
    expect(ok.preloaded).toEqual(['fox']);
    const fox = await ok.acquire('fox', 'medium');
    ok.release(fox);
    expect(await ok.acquire('fox', 'medium')).toBe(fox);

    const build = vi.fn<BuildModel>(async () => Promise.reject(new Error('boom')));
    const bad = new ContentLoader(registry(['fox', true]), build);
    await expect(bad.preload('high')).rejects.toThrow('fox High: boom');
    expect(build).toHaveBeenCalledTimes(1);
  });

  it('claims what each preloaded id draws, counting it until release, and throws for an id not preloaded', async () => {
    const loader = new ContentLoader(registry(['fox', true], ['extra', false]), async () => model());
    await loader.preload('high');
    const fox = loader.claim('fox');
    expect(fox.id).toBe('fox');
    expect(() => loader.claim('extra')).toThrow('Content id "extra" was not preloaded');
    loader.release(fox);
    expect(loader.claim('fox')).toBe(fox);
  });

  describe('debug swaps (?swap=<id>:<fixture>)', () => {
    const fixture = { ...entry('q', false), source: { kind: 'authored', tiers: { high: 'q/high.glb', medium: 'q/medium.glb', low: 'q/low.glb' } } };
    const swapRegistry = (fixtureEntry: Record<string, unknown> = fixture): ContentRegistry =>
      new ContentRegistry(
        parseManifest(
          {
            '/content/species/fox.json': entry('fox', true),
            '/content/species/rabbit.json': entry('rabbit', true),
            '/content/species/owlet.json': entry('owlet', true),
            '/content/fixtures/species/q.json': fixtureEntry,
          },
          Object.fromEntries(['high', 'medium', 'low'].map((t) => [`/assets/fixtures/species/q/${t}.glb`, `${t}.glb`])),
          validateEntry,
        ),
      );
    const authored = (): ContentModel => ({ ...model(), kind: 'authored' });
    const build: BuildModel = async (e) => (e.source.kind === 'authored' ? authored() : model());

    it('puts an authored skinned quadruped in place of the fox and the rabbit, and lists what each id draws', async () => {
      const loader = new ContentLoader(swapRegistry(), build);
      await loader.preload('high', [
        { id: 'fox', fixture: 'q' },
        { id: 'rabbit', fixture: 'q' },
      ]);
      expect(loader.claim('fox').id).toBe('q');
      expect(loader.claim('rabbit').id).toBe('q');
      expect([...loader.drawnHandles()].map(([id, h]) => [id, h.id, h.kind])).toEqual([
        ['fox', 'q', 'authored'],
        ['owlet', 'owlet', 'procedural'],
        ['rabbit', 'q', 'authored'],
      ]);
      expect(loader.errors).toEqual([]);
    });

    it('refuses a swap an id cannot take, records one error and keeps drawing the entry', async () => {
      const loader = new ContentLoader(swapRegistry(), build);
      await loader.preload('high', [
        { id: 'owlet', fixture: 'q' },
        { id: 'nope', fixture: 'q' },
      ]);
      expect(loader.claim('owlet').id).toBe('owlet');
      expect([...loader.errors].sort()).toEqual(['Swap "nope:q": unknown content id "nope"', 'Swap "owlet:q": owlet accepts no authored model']);
    });

    it('refuses a fixture that is not a skinned quadruped and frees it', async () => {
      const q = model();
      const loader = new ContentLoader(swapRegistry({ ...fixture, motion: 'static', skeleton: undefined }), async (e) => (e.id === 'q' ? Object.assign(q, { kind: 'authored' as const }) : model()));
      await loader.preload('high', [{ id: 'rabbit', fixture: 'q' }]);
      expect(loader.claim('rabbit').id).toBe('rabbit');
      expect(loader.errors).toEqual(['Swap "rabbit:q": rabbit accepts a skinned model, got static']);
      expect(q.disposed).toBe(1);
    });
  });

  it('swaps tiers in one step once the new handle has loaded, then releases the old one, so the slot is never empty', async () => {
    const { build, calls } = deferredBuild();
    const loader = new ContentLoader(registry(['a', false]), build);
    const high = model();
    let highFreedAtSwap = -1;
    const slot = new ContentSlot(loader, 'a', (next) => {
      if (next.tier === 'low') highFreedAtSwap = high.disposed;
    });
    slot.request('high');
    await flush();
    calls[0]?.resolve(high);
    await flush();
    const drawn = slot.current;
    slot.request('low');
    await flush();
    expect(slot.current).toBe(drawn);
    calls[1]?.resolve(model());
    await flush();
    expect(slot.current?.tier).toBe('low');
    expect(highFreedAtSwap).toBe(0);
    expect(high.disposed).toBe(1);
  });

  it('ends on the last tier asked for when stepped down twice; the middle handle is never installed and is freed', async () => {
    const { build, calls } = deferredBuild();
    const loader = new ContentLoader(registry(['a', false]), build);
    const { slot, swaps } = slotOf(loader);
    slot.request('high');
    await flush();
    calls[0]?.resolve(model());
    await flush();
    slot.request('medium');
    slot.request('low');
    await flush();
    const medium = model();
    calls.find((c) => c.tier === 'medium')?.resolve(medium);
    calls.find((c) => c.tier === 'low')?.resolve(model());
    await flush();
    expect(slot.current?.tier).toBe('low');
    expect(swaps).toEqual([
      ['high', null],
      ['low', 'high'],
    ]);
    expect(medium.disposed).toBe(1);
  });

  it('keeps a handle shared by two consumers drawable until both release it', async () => {
    const built: ReturnType<typeof model>[] = [];
    const loader = new ContentLoader(registry(['a', false]), async () => {
      built.push(model());
      return built[built.length - 1] as ContentModel;
    });
    const a = slotOf(loader).slot;
    const b = slotOf(loader).slot;
    a.request('high');
    b.request('high');
    await flush();
    const h = b.current;
    expect(h).not.toBeNull();
    expect(a.current).toBe(h);
    a.dispose();
    expect(built[0]?.disposed).toBe(0);
    b.dispose();
    expect(built[0]?.disposed).toBe(1);
    expect(await loader.acquire('a', 'high')).not.toBe(h);
    expect(built).toHaveLength(2);
  });

  it('disposes a tier result that arrives after a newer request and never installs it', async () => {
    const { build, calls } = deferredBuild();
    const loader = new ContentLoader(registry(['a', false]), build);
    const { slot } = slotOf(loader);
    slot.request('high');
    slot.request('low');
    await flush();
    const high = model();
    calls.find((c) => c.tier === 'low')?.resolve(model());
    await flush();
    calls.find((c) => c.tier === 'high')?.resolve(high);
    await flush();
    expect(slot.current?.tier).toBe('low');
    expect(high.disposed).toBe(1);
  });

  it('never installs a result that arrives after a restart', async () => {
    const { build, calls } = deferredBuild();
    const loader = new ContentLoader(registry(['a', false]), build);
    const { slot } = slotOf(loader);
    slot.request('high');
    await flush();
    slot.reset();
    const m = model();
    calls[0]?.resolve(m);
    await flush();
    expect(slot.current).toBeNull();
    expect(m.disposed).toBe(1);
  });

  it('disposes a result that arrives after destroy, and destroy frees every loaded handle', async () => {
    const { build, calls } = deferredBuild();
    const loader = new ContentLoader(registry(['a', false], ['b', false]), build);
    const { slot } = slotOf(loader);
    slot.request('high');
    const b = model();
    const pb = loader.acquire('b', 'high');
    await flush();
    calls[1]?.resolve(b);
    await pb;
    loader.destroy();
    expect(b.disposed).toBe(1);
    const late = model();
    calls[0]?.resolve(late);
    await flush();
    expect(late.disposed).toBe(1);
    expect(slot.current).toBeNull();
    expect(loader.errors).toEqual([]);
  });

  it('builds the procedural fox through the same call: independent instances with contract bone and socket lookups', async () => {
    const ember = { uEmber: { value: new Vector4() }, uEmberCol: { value: new Color() } };
    const loader = createContentLoader(registry(['fox', true]), { fog: createFogUniforms(), ember });
    const h = await loader.acquire('fox', 'high');
    if (h.form !== 'model') throw new Error('the fox is a model');
    expect([h.kind, h.stats.bones, h.stats.triangles > 0, loader.gltfLoaded]).toEqual(['procedural', 23, true, false]);
    const a = h.instantiate();
    const b = h.instantiate();
    expect(a.root).not.toBe(b.root);
    expect(a.skeleton).toBeDefined();
    expect(a.skeleton).not.toBe(b.skeleton);
    // Bones stay unnamed (the gameplay fox's scene graph is unchanged); the contract names are lookups by index.
    const names = ['body', 'hind', 'head', 'ear_r', 'ear_l', 'fore_upper_r', 'fore_upper_l', 'hind_upper_r', 'hind_upper_l', 'fore_lower_r', 'fore_lower_l', 'hind_lower_r', 'hind_lower_l', 'tail_0', 'tail_1'];
    expect(names.map((n) => a.bone(n))).toEqual(a.skeleton?.bones.slice(0, 15));
    expect(a.skeleton?.bones.every((x) => x.name === '')).toBe(true);
    expect(a.bone('tail_10')).toBeUndefined();
    // A socket is made on the first call, then the same node, parented on its bone.
    expect(a.root.getObjectByName('socket_mouth')).toBeUndefined();
    const mouth = a.socket('socket_mouth');
    expect(a.socket('socket_mouth')).toBe(mouth);
    expect(mouth?.parent).toBe(a.bone('head'));
    expect(b.socket('socket_mouth')).not.toBe(mouth);
    expect(a.socket('socket_back')?.parent).toBe(a.bone('body'));
    // Instances share the handle's geometry and look; only the handle frees them.
    const meshes = (i: typeof a): SkinnedMesh[] => i.root.children.filter((o): o is SkinnedMesh => o instanceof SkinnedMesh);
    expect(meshes(a)[0]?.geometry).toBe(meshes(b)[0]?.geometry);
    expect(meshes(a)[0]?.material).toBe(h.look.lit);
    const geo = meshes(a)[0]?.geometry;
    const freed = vi.fn();
    geo?.addEventListener('dispose', freed);
    loader.destroy();
    expect(freed).toHaveBeenCalledTimes(1);
  });
});
