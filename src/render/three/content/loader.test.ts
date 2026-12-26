import { Bone, Color, SkinnedMesh, Vector4 } from 'three';
import { parseManifest } from '../../../content/manifest';
import { ContentRegistry } from '../../../content/registry';
import { validateEntry } from '../../../content/schema';
import { createFogUniforms } from '../materials';
import { ContentLoader, createContentLoader, type BuildModel } from './loader';
import { ContentTiers } from './tiers';
import { ContentSlot } from './slot';
import type { ContentHandle, ContentModel, KitContent, ModelContent } from './types';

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
            '/content/species/deer.json': entry('deer', true),
            '/content/species/parent-owl.json': entry('parent-owl', true),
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
        ['deer', 'deer', 'procedural'],
        ['fox', 'q', 'authored'],
        ['owlet', 'owlet', 'procedural'],
        ['parent-owl', 'parent-owl', 'procedural'],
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

    it('puts an authored skinned quadruped in place of the deer, and refuses it for the parent owl', async () => {
      const loader = new ContentLoader(swapRegistry(), build);
      await loader.preload('high', [
        { id: 'deer', fixture: 'q' },
        { id: 'parent-owl', fixture: 'q' },
      ]);
      expect([loader.claim('deer').id, loader.claim('parent-owl').id]).toEqual(['q', 'parent-owl']);
      expect(loader.errors).toEqual(['Swap "parent-owl:q": parent-owl accepts no authored model']);
    });

    it('records one error naming the swap pair for a fixture id the manifest lacks, and keeps the fox procedural', async () => {
      const loader = new ContentLoader(swapRegistry(), build);
      await loader.preload('high', [{ id: 'fox', fixture: 'nope' }]);
      const fox = loader.claim('fox');
      expect([fox.id, fox.kind]).toEqual(['fox', 'procedural']);
      expect(loader.errors).toEqual(['Unknown swap fixture "nope" for "fox"']);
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

  describe('static swaps: trees, props and the rock (architecture §3.4)', () => {
    const at = (type: string, id: string, critical: boolean, source: Record<string, unknown>): [string, Record<string, unknown>] => [
      `/content/${critical ? '' : 'fixtures/'}${type}/${id}.json`,
      { ...entry(id, critical), type, sizeClass: type === 'trees' ? 'tree' : 'refuge', heightM: 2, motion: 'static', skeleton: undefined, proceduralMotion: undefined, source },
    ];
    const authored = (dir: string): Record<string, unknown> => ({ kind: 'authored', tiers: { high: `${dir}/high.glb`, medium: `${dir}/medium.glb`, low: `${dir}/low.glb` } });
    const files = Object.fromEntries(['trees/t', 'refuges/r'].flatMap((d) => ['high', 'medium', 'low'].map((t) => [`/assets/fixtures/${d}/${t}.glb`, `${t}.glb`])));
    const reg = new ContentRegistry(
      parseManifest(
        Object.fromEntries([
          ...(['pine', 'log', 'boulder', 'stump', 'refuge-rock'] as const).map((id) => at(id === 'pine' ? 'trees' : id === 'refuge-rock' ? 'refuges' : 'props', id, true, { kind: 'procedural', generator: id, params: {} })),
          at('trees', 't', false, authored('t')),
          at('refuges', 'r', false, authored('r')),
        ]),
        files,
        validateEntry,
      ),
    );
    const kit = (): ContentModel => ({ form: 'kit', kind: 'authored', stats: { triangles: 1, bones: 0, bytes: 0 }, pieces: [], dispose: () => undefined });
    // As the glTF path builds them: a tree's file conforms to a kit, any other static file is a model.
    const build: BuildModel = async (e) => (e.source.kind === 'procedural' ? model() : e.type === 'trees' ? kit() : { ...model(), kind: 'authored' });

    it('draws a static tree as pine, and a static model as log, boulder, stump or refuge-rock', async () => {
      const loader = new ContentLoader(reg, build);
      await loader.preload('low', [
        { id: 'pine', fixture: 't' },
        ...(['log', 'boulder', 'stump', 'refuge-rock'] as const).map((id) => ({ id, fixture: 'r' })),
      ]);
      expect(loader.errors).toEqual([]);
      expect([...loader.drawnHandles()].map(([id, h]) => [id, h.id, h.form])).toEqual([
        ['pine', 't', 'kit'],
        ['boulder', 'r', 'model'],
        ['log', 'r', 'model'],
        ['stump', 'r', 'model'],
        ['refuge-rock', 'r', 'model'],
      ]);
    });

    it('refuses a static model as a tree and a tree as a prop, keeping the procedural entries', async () => {
      const loader = new ContentLoader(reg, build);
      await loader.preload('low', [
        { id: 'pine', fixture: 'r' },
        { id: 'log', fixture: 't' },
      ]);
      expect([...loader.errors].sort()).toEqual(['Swap "log:t": log accepts a static model, got a kit', 'Swap "pine:r": pine accepts a static tree, got a model']);
      expect([loader.claim('pine').id, loader.claim('log').id]).toEqual(['pine', 'log']);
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

/** A kit stub that counts its disposals. */
function kit(): KitContent & { disposed: number } {
  const k = { form: 'kit' as const, kind: 'procedural' as const, stats: { triangles: 1, bones: 0, bytes: 0 }, pieces: [], disposed: 0, dispose: () => void k.disposed++ };
  return k;
}

describe.each([
  ['model', model],
  ['kit', kit],
] as const)('tier swaps of a %s consumer (ContentTiers, M9 decision 31)', (form, stub) => {
  /** `a` preloaded at High from `first` (its kind decides the path) and claimed by a tracked consumer. */
  async function consumer(first: ContentModel): Promise<{ loader: ContentLoader; tiers: ContentTiers; calls: ReturnType<typeof deferredBuild>['calls']; rebuilt: string[] }> {
    const { build, calls } = deferredBuild();
    const loader = new ContentLoader(registry(['a', true]), build);
    const ready = loader.preload('high');
    await flush();
    calls[0]?.resolve(first);
    await ready;
    const tiers = new ContentTiers(loader);
    const rebuilt: string[] = [];
    tiers.claim('a', [form], { rebuild: (h) => rebuilt.push(h.tier) });
    return { loader, tiers, calls, rebuilt };
  }
  const authored = (): ContentModel & { disposed: number } => Object.assign(stub(), { kind: 'authored' as const });

  it('a procedural entry records the new tier at once: nothing is built, rebuilt or freed', async () => {
    const high = stub();
    const { loader, tiers, calls, rebuilt } = await consumer(high);
    tiers.request('low');
    await flush();
    expect(tiers.tierOf('a')).toBe('low');
    expect(calls).toHaveLength(1);
    expect(rebuilt).toEqual([]);
    expect(loader.drawnHandles().get('a')).toBe(high);
    expect(high.disposed).toBe(0);
  });

  it('an authored entry rebuilds from the new tier once it loads, moves the life-long hold to it, then frees the old one', async () => {
    const high = authored();
    const { loader, tiers, calls, rebuilt } = await consumer(high);
    tiers.request('low');
    await flush();
    expect(tiers.tierOf('a')).toBe('high');
    const low = authored();
    calls[1]?.resolve(low);
    await flush();
    expect(rebuilt).toEqual(['low']);
    expect(tiers.tierOf('a')).toBe('low');
    expect(loader.drawnHandles().get('a')).toBe(low);
    expect(high.disposed).toBe(1);
    tiers.dispose();
    expect(low.disposed).toBe(0);
  });

  it('stepped down twice mid-load, an authored entry ends on the last tier; the middle one is never drawn and is freed', async () => {
    const high = authored();
    const { tiers, calls, rebuilt } = await consumer(high);
    tiers.request('medium');
    tiers.request('low');
    await flush();
    const medium = authored();
    calls.find((c) => c.tier === 'low')?.resolve(authored());
    calls.find((c) => c.tier === 'medium')?.resolve(medium);
    await flush();
    expect(rebuilt).toEqual(['low']);
    expect(tiers.tierOf('a')).toBe('low');
    expect(medium.disposed).toBe(1);
    expect(high.disposed).toBe(1);
  });

  it('a failed load keeps the authored entry drawing its old tier', async () => {
    const high = authored();
    const { loader, tiers, calls, rebuilt } = await consumer(high);
    tiers.request('low');
    await flush();
    calls[1]?.reject(new Error('boom'));
    await flush();
    expect(rebuilt).toEqual([]);
    expect(tiers.tierOf('a')).toBe('high');
    expect(loader.drawnHandles().get('a')).toBe(high);
    expect(high.disposed).toBe(0);
  });

  it('a failed tier load of a critical authored entry is not retried, not rebuilt on a later ask, and records exactly one error', async () => {
    const { loader, tiers, calls } = await consumer(authored());
    tiers.request('low');
    await flush();
    calls[1]?.reject(new Error('boom'));
    await flush();
    tiers.request('medium');
    tiers.request('low');
    await flush();
    // Medium is a new load; Low stays the cached failure, so it is neither rebuilt nor reported again.
    expect(calls.map((c) => c.tier)).toEqual(['high', 'low', 'medium']);
    expect(loader.errors).toEqual(['a Low: boom']);
  });

  it('torn down mid-load (views first, then the loader), the late tier is freed, never rebuilt, and nothing errors', async () => {
    const high = authored();
    const { loader, tiers, calls, rebuilt } = await consumer(high);
    tiers.request('low');
    await flush();
    tiers.dispose();
    loader.destroy();
    const late = authored();
    calls[1]?.resolve(late);
    await flush();
    expect(rebuilt).toEqual([]);
    expect([high.disposed, late.disposed]).toEqual([1, 1]);
    expect(loader.errors).toEqual([]);
  });

  it('torn down mid-load (loader first, then the views), every handle is freed exactly once and nothing errors', async () => {
    const high = authored();
    const { loader, tiers, calls, rebuilt } = await consumer(high);
    tiers.request('low');
    await flush();
    loader.destroy();
    const late = authored();
    calls[1]?.resolve(late);
    await flush();
    expect(() => tiers.dispose()).not.toThrow();
    expect(rebuilt).toEqual([]);
    expect([high.disposed, late.disposed]).toEqual([1, 1]);
    expect(loader.errors).toEqual([]);
  });

  it('two consumers of one authored entry: the first stepping down never frees the tier the second still draws', async () => {
    const high = authored();
    const { loader, tiers, calls, rebuilt } = await consumer(high);
    const other = new ContentTiers(loader);
    const otherRebuilt: string[] = [];
    other.claim('a', [form], { rebuild: (h) => otherRebuilt.push(h.tier) });
    tiers.request('low');
    await flush();
    const low = authored();
    calls[1]?.resolve(low);
    await flush();
    expect(rebuilt).toEqual(['low']);
    expect(other.tierOf('a')).toBe('high');
    expect(high.disposed).toBe(0);
    other.request('low');
    await flush();
    expect(calls).toHaveLength(2);
    expect(otherRebuilt).toEqual(['low']);
    expect([high.disposed, low.disposed]).toEqual([1, 0]);
    tiers.dispose();
    other.dispose();
    expect(low.disposed).toBe(0);
    loader.destroy();
    expect(low.disposed).toBe(1);
  });
});

describe('missing frames (ContentTiers.sense, M9 criterion 39f)', () => {
  /** An authored kit `a` preloaded at High, claimed by a consumer that draws `drawn.n` of the `drawn.want` it pushes. */
  async function counted(): Promise<{ tiers: ContentTiers; calls: ReturnType<typeof deferredBuild>['calls']; drawn: { n: number; want: number } }> {
    const { build, calls } = deferredBuild();
    const loader = new ContentLoader(registry(['a', true]), build);
    const ready = loader.preload('high');
    await flush();
    calls[0]?.resolve(Object.assign(kit(), { kind: 'authored' as const }));
    await ready;
    const tiers = new ContentTiers(loader);
    const drawn = { n: 3, want: 3 };
    tiers.claim('a', ['kit'], { rebuild: () => undefined, count: () => drawn.n, wanted: () => drawn.want });
    return { tiers, calls, drawn };
  }
  const frames = (tiers: ContentTiers, n: number): void => {
    for (let i = 0; i < n; i++) tiers.sense();
  };

  it('a tier swap that keeps the old tier drawing until the new one replaces it records none', async () => {
    const { tiers, calls } = await counted();
    frames(tiers, 2);
    tiers.request('low');
    await flush();
    frames(tiers, 3);
    calls[1]?.resolve(Object.assign(kit(), { kind: 'authored' as const }));
    await flush();
    frames(tiers, 2);
    expect(tiers.drawnOf('a')).toEqual({ instances: 3, missingFrames: 0, tier: 'low' });
  });

  it('one forced empty frame after the id has drawn records exactly one', async () => {
    const { tiers, drawn } = await counted();
    frames(tiers, 2);
    drawn.n = 0;
    tiers.sense();
    drawn.n = 3;
    frames(tiers, 2);
    expect(tiers.drawnOf('a')?.missingFrames).toBe(1);
  });

  it('records none while the consumer wants no copy (every animal off screen, the fox gone)', async () => {
    const { tiers, drawn } = await counted();
    tiers.sense();
    drawn.n = drawn.want = 0;
    frames(tiers, 4);
    expect(tiers.drawnOf('a')?.missingFrames).toBe(0);
  });

  it('records none before the id has drawn once, then counts each empty frame after', async () => {
    const { tiers, drawn } = await counted();
    drawn.n = 0;
    frames(tiers, 3);
    expect(tiers.drawnOf('a')?.missingFrames).toBe(0);
    drawn.n = 1;
    tiers.sense();
    drawn.n = 0;
    frames(tiers, 2);
    expect(tiers.drawnOf('a')?.missingFrames).toBe(2);
  });
});
