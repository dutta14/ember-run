import { SOUND_GENERATOR, type Tier } from '../../../content/contract';
import { CONTENT_TYPES, type ContentEntry } from '../../../content/schema';
import type { ContentRegistry } from '../../../content/registry';
import type { ContentSwap } from '../../types';
import { GENERATORS } from './generators';
import { ROCK_KIT_IDS } from '../rockKits';
import type { ContentHandle, ContentModel, LookContext } from './types';

/** Builds the model behind one (entry, tier): a generator call or the authored file. */
export type BuildModel = (entry: ContentEntry, tier: Tier) => Promise<ContentModel>;

const CAP: Record<Tier, string> = { high: 'High', medium: 'Medium', low: 'Low' };
const keyOf = (id: string, tier: Tier): string => `${id}/${tier}`;

/**
 * Loads content entries into handles (architecture §3.2): one per (id, tier), cached and ref-counted, so two requests
 * fetch or generate once and a handle shared by two consumers stays drawable until both release it. A non-critical
 * entry that fails retries once, then records one error; a critical one rejects (the start fails). `preload`
 * acquires every critical entry for the starting tier for the renderer's life, and the debug swaps' fixtures; views
 * then `claim` what each id draws. After `destroy` nothing is installed: late results are disposed.
 */
export class ContentLoader {
  /** Manifest problems, then one line per failed (id, tier) or unknown id, in order. */
  readonly errors: string[] = [];
  /** Critical ids resolved by `preload`. */
  readonly preloaded: string[] = [];
  /** The lazy glTF chunk has been fetched (the first authored request). */
  gltfLoaded = false;
  private readonly cache = new Map<string, Promise<ContentHandle>>();
  /** Outstanding `acquire`s per (id, tier), counted when made so a release can't free a handle another acquire awaits. */
  private readonly refs = new Map<string, number>();
  private readonly live = new Set<ContentHandle>();
  /** What each preloaded id draws: its own entry, or the fixture a debug swap put in its place. */
  private readonly drawn = new Map<string, ContentHandle>();
  /** A lazily loaded id's debug swap (a refuge rock kit, M9.982): the fixture its consumer loads in its place. */
  private readonly lazy = new Map<string, string>();
  private destroyed = false;

  constructor(
    readonly registry: ContentRegistry,
    private readonly build: BuildModel,
  ) {
    this.errors.push(...registry.errors);
  }

  /**
   * The handle for (id, tier), counted until `release`. Rejects with `Unknown content id "<id>"` for an id the manifest
   * doesn't have; a failed acquire holds no count.
   */
  acquire(id: string, tier: Tier): Promise<ContentHandle> {
    const key = keyOf(id, tier);
    this.refs.set(key, (this.refs.get(key) ?? 0) + 1);
    let p = this.cache.get(key);
    if (!p) {
      const entry = this.registry.get(id);
      p = entry ? this.load(entry, tier) : Promise.reject(new Error(`Unknown content id "${id}"`));
      p.catch((e: unknown) => this.note(e instanceof Error ? e.message : String(e)));
      this.cache.set(key, p);
    }
    p.catch(() => this.unref(key));
    return p;
  }

  /** Drop one count on `h`; the last release frees it. */
  release(h: ContentHandle): void {
    const key = keyOf(h.id, h.tier);
    if (this.unref(key) > 0 || !this.live.delete(h)) return;
    this.cache.delete(key);
    h.dispose();
  }

  /**
   * Every critical model entry for `tier`, held for the renderer's life, then each debug swap's fixture (architecture
   * §3.4). Rejects if a critical entry fails; a swap that fails or that its id can't accept records one error and
   * leaves the entry drawing.
   */
  async preload(tier: Tier, swaps: readonly ContentSwap[] = []): Promise<void> {
    const ids = CONTENT_TYPES.flatMap((t) => this.registry.ids(t));
    await Promise.all(
      ids
        .filter((id) => this.registry.get(id)?.critical === true)
        .map(async (id) => {
          this.drawn.set(id, await this.acquire(id, tier));
          this.preloaded.push(id);
        }),
    );
    await Promise.all(swaps.map((s) => this.swap(s, tier)));
  }

  /** The handle `id` draws (its preloaded entry or its swap), counted until `release`. Throws for an id not preloaded. */
  claim(id: string): ContentHandle {
    const h = this.drawn.get(id);
    if (!h) throw new Error(`Content id "${id}" was not preloaded`);
    this.hold(h);
    return h;
  }

  /** `id`'s consumer moved to `h` (a species tier swap, M9 decision 31): the life-long hold moves with it, so the old handle frees once its consumer releases it. */
  redraw(id: string, h: ContentHandle): void {
    const prev = this.drawn.get(id);
    if (prev === h) return;
    this.hold(h);
    this.drawn.set(id, h);
    if (prev) this.release(prev);
  }

  /** The entry a lazily loaded id's consumer loads: its debug swap's fixture, else the id itself. */
  source(id: string): string {
    return this.lazy.get(id) ?? id;
  }

  /** Every preloaded id and the handle it draws (debug: `content.drawn`). */
  drawnHandles(): ReadonlyMap<string, ContentHandle> {
    return this.drawn;
  }

  destroy(): void {
    this.destroyed = true;
    this.drawn.clear();
    for (const h of this.live) h.dispose();
    this.live.clear();
    this.refs.clear();
    this.cache.clear();
  }

  private async swap({ id, fixture }: ContentSwap, tier: Tier): Promise<void> {
    const target = this.drawn.get(id);
    if (!target && !LAZY.includes(id)) return this.note(`Swap "${id}:${fixture}": unknown content id "${id}"`);
    if (!this.registry.get(fixture)) return this.note(`Unknown swap fixture "${fixture}" for "${id}"`);
    // A lazily loaded id isn't loaded here: its consumer loads the fixture when it first needs it, and checks the form.
    if (!target) return void this.lazy.set(id, fixture);
    const h = await this.acquire(fixture, tier).catch(() => null);
    if (!h) return;
    const why = swapRejection(id, this.registry.get(fixture), h);
    if (why === null) this.drawn.set(id, h);
    else {
      this.note(`Swap "${id}:${fixture}": ${why}`);
      this.release(h);
    }
  }

  private hold(h: ContentHandle): void {
    const key = keyOf(h.id, h.tier);
    this.refs.set(key, (this.refs.get(key) ?? 0) + 1);
  }

  private unref(key: string): number {
    const n = (this.refs.get(key) ?? 0) - 1;
    if (n > 0) this.refs.set(key, n);
    else this.refs.delete(key);
    return n;
  }

  private async load(entry: ContentEntry, tier: Tier): Promise<ContentHandle> {
    const fail = (e: unknown): Error => new Error(`${entry.id} ${CAP[tier]}: ${e instanceof Error ? e.message : String(e)}`);
    // A microtask first: building never runs inside the caller's frame or constructor (object ids, parity).
    await Promise.resolve();
    let model: ContentModel;
    try {
      model = await this.build(entry, tier);
    } catch (first) {
      if (entry.critical) throw fail(first);
      model = await this.build(entry, tier).catch((e: unknown) => {
        throw fail(e);
      });
    }
    if (this.destroyed) {
      model.dispose();
      throw fail('loaded after the renderer was destroyed');
    }
    // Assigned, not spread: a model's lazy getters (the fox look) run where its consumer first reads them.
    const h: ContentHandle = Object.assign(model, { id: entry.id, tier });
    this.live.add(h);
    return h;
  }

  /** Record one error (once per message); nothing after `destroy`. */
  note(msg: string): void {
    if (!this.destroyed && !this.errors.includes(msg)) this.errors.push(msg);
  }
}

/** Ids their consumer loads when first needed, not preloaded: the refuge rock kits (M9.982, `RockKits`). */
const LAZY: readonly string[] = Object.values(ROCK_KIT_IDS);

/** The fixture each id's consumer accepts (architecture §3.4): motion, then form. Owls wait for the bird binding (M16 A2). */
const ACCEPTS: Readonly<Record<string, readonly ['skinned' | 'static', 'model' | 'kit']>> = {
  fox: ['skinned', 'model'],
  rabbit: ['skinned', 'model'],
  deer: ['skinned', 'model'],
  pine: ['static', 'kit'],
  fir: ['static', 'kit'],
  aspen: ['static', 'kit'],
  boulder: ['static', 'model'],
  log: ['static', 'model'],
  stump: ['static', 'model'],
  'refuge-rock': ['static', 'model'],
};

/** Why `id` can't draw `fixture` (pm-spec §4 message after the prefix), or null when it can. A static tree conforms to a kit. */
function swapRejection(id: string, fixture: ContentEntry | undefined, h: ContentHandle): string | null {
  const want = ACCEPTS[id];
  if (!want) return `${id} accepts no authored model`;
  const [motion, form] = want;
  const ok = h.kind === 'authored' && h.form === form && fixture?.motion === motion && (motion === 'static' || fixture.skeleton === 'quadruped');
  if (ok) return null;
  const got = fixture?.motion === motion && h.form !== form ? `a ${h.form}` : (fixture?.motion ?? 'unknown');
  return `${id} accepts a ${motion} ${form === 'kit' ? 'tree' : 'model'}, got ${got}`;
}

/** The game's loader: procedural entries from the generator table, authored files through the lazy glTF chunk. */
export function createContentLoader(registry: ContentRegistry, ctx: LookContext): ContentLoader {
  const loader = new ContentLoader(registry, async (entry, tier) => {
    const src = entry.source;
    if (src.kind === 'procedural') {
      // The visual manifest holds no audio entry (`loadVisualManifest`); this narrows the generator to a model's.
      if (src.generator === SOUND_GENERATOR) throw new Error('a sound, not a model');
      return GENERATORS[src.generator](ctx, tier, src.params);
    }
    const url = registry.url(entry.id, tier);
    if (url === undefined) throw new Error(`no ${CAP[tier]} file`);
    const gltf = await import('./gltf');
    loader.gltfLoaded = true;
    return gltf.loadAuthored(url, entry, ctx);
  });
  return loader;
}
