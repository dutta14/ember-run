import type { Tier } from '../../../content/contract';
import { CONTENT_TYPES, type ContentEntry } from '../../../content/schema';
import type { ContentRegistry } from '../../../content/registry';
import { GENERATORS } from './generators';
import type { ContentHandle, ContentModel, LookContext } from './types';

/** Builds the model behind one (entry, tier): a generator call or the authored file. */
export type BuildModel = (entry: ContentEntry, tier: Tier) => Promise<ContentModel>;

const CAP: Record<Tier, string> = { high: 'High', medium: 'Medium', low: 'Low' };
const keyOf = (id: string, tier: Tier): string => `${id}/${tier}`;

/**
 * Loads content entries into handles (architecture §3.2): one per (id, tier), cached and ref-counted, so two requests
 * fetch or generate once and a handle shared by two consumers stays drawable until both release it. A non-critical
 * entry that fails retries once, then records one error; a critical one rejects (3D boot falls back to 2D). `preload`
 * acquires every critical entry for the starting tier for the renderer's life. After `destroy` nothing is installed:
 * late results are disposed.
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

  /** Every critical model entry for `tier`, held for the renderer's life. Rejects if any fails. */
  async preload(tier: Tier): Promise<void> {
    const ids = CONTENT_TYPES.filter((t) => t !== 'audio').flatMap((t) => this.registry.ids(t));
    await Promise.all(
      ids
        .filter((id) => this.registry.get(id)?.critical === true)
        .map(async (id) => {
          await this.acquire(id, tier);
          this.preloaded.push(id);
        }),
    );
  }

  destroy(): void {
    this.destroyed = true;
    for (const h of this.live) h.dispose();
    this.live.clear();
    this.refs.clear();
    this.cache.clear();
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
    const h: ContentHandle = { ...model, id: entry.id, tier };
    this.live.add(h);
    return h;
  }

  private note(msg: string): void {
    if (!this.destroyed && !this.errors.includes(msg)) this.errors.push(msg);
  }
}

/** The game's loader: procedural entries from the generator table, authored files through the lazy glTF chunk. */
export function createContentLoader(registry: ContentRegistry, ctx: LookContext): ContentLoader {
  const loader = new ContentLoader(registry, async (entry, tier) => {
    const src = entry.source;
    if (src.kind === 'procedural') return GENERATORS[src.generator](ctx, tier, src.params);
    const url = registry.url(entry.id, tier);
    if (url === undefined) throw new Error(`no ${CAP[tier]} file`);
    const gltf = await import('./gltf');
    loader.gltfLoaded = true;
    return gltf.loadAuthored(url, entry, ctx);
  });
  return loader;
}
