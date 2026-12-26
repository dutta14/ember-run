import type { Tier } from '../../../content/contract';
import { CONTENT_TYPES, type ContentEntry } from '../../../content/schema';
import type { ContentRegistry } from '../../../content/registry';
import { GENERATORS } from './generators';
import type { ContentHandle, ContentModel, LookContext } from './types';

/** Builds the model behind one (entry, tier): a generator call or the authored file. */
export type BuildModel = (entry: ContentEntry, tier: Tier) => Promise<ContentModel>;

const CAP: Record<Tier, string> = { high: 'High', medium: 'Medium', low: 'Low' };

/**
 * Loads content entries into handles (architecture §5): one per (id, tier), cached, so two requests fetch or generate
 * once. A non-critical entry that fails retries once, then records one error; a critical one rejects (3D boot falls
 * back to 2D). `preload` resolves every critical entry for the starting tier before the run. After `destroy` nothing
 * is installed: late results are disposed.
 */
export class ContentLoader {
  /** Manifest problems, then one line per failed (id, tier) or unknown id, in order. */
  readonly errors: string[] = [];
  /** Critical ids resolved by `preload`. */
  readonly preloaded: string[] = [];
  /** The lazy glTF chunk has been fetched (the first authored request). */
  gltfLoaded = false;
  private readonly cache = new Map<string, Promise<ContentHandle>>();
  private readonly live = new Set<ContentHandle>();
  private readonly pinned = new Set<ContentHandle>();
  private destroyed = false;

  constructor(
    readonly registry: ContentRegistry,
    private readonly build: BuildModel,
  ) {
    this.errors.push(...registry.errors);
  }

  /** The handle for (id, tier). Rejects with `Unknown content id "<id>"` for an id the manifest doesn't have. */
  handle(id: string, tier: Tier): Promise<ContentHandle> {
    const key = `${id}/${tier}`;
    const hit = this.cache.get(key);
    if (hit) return hit;
    const entry = this.registry.get(id);
    const p = entry ? this.load(entry, tier) : Promise.reject(new Error(`Unknown content id "${id}"`));
    p.catch((e: unknown) => this.note(e instanceof Error ? e.message : String(e)));
    this.cache.set(key, p);
    return p;
  }

  /** Every critical model entry for `tier`, held for the renderer's life. Rejects if any fails. */
  async preload(tier: Tier): Promise<void> {
    const ids = CONTENT_TYPES.filter((t) => t !== 'audio').flatMap((t) => this.registry.ids(t));
    await Promise.all(
      ids
        .filter((id) => this.registry.get(id)?.critical === true)
        .map(async (id) => {
          this.pinned.add(await this.handle(id, tier));
          this.preloaded.push(id);
        }),
    );
  }

  /** Free a handle nobody draws any more (a stale result or a swapped-out tier); preloaded handles stay. */
  drop(h: ContentHandle): void {
    if (this.pinned.has(h) || !this.live.delete(h)) return;
    this.cache.delete(`${h.id}/${h.tier}`);
    h.dispose();
  }

  destroy(): void {
    this.destroyed = true;
    for (const h of this.live) h.dispose();
    this.live.clear();
    this.pinned.clear();
    this.cache.clear();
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
    if (src.kind === 'procedural') return GENERATORS[src.generator](ctx);
    const url = registry.url(entry.id, tier);
    if (url === undefined) throw new Error(`no ${CAP[tier]} file`);
    const gltf = await import('./gltf');
    loader.gltfLoaded = true;
    return gltf.loadAuthored(url, entry, ctx);
  });
  return loader;
}
