import type { Tier } from './contract.ts';
import type { Manifest } from './manifest.ts';
import type { ContentEntry, ContentType } from './schema.ts';

/** Read-only view of the validated manifest: entries by id and by type, and authored file URLs. */
export class ContentRegistry {
  private readonly byId = new Map<string, ContentEntry>();
  private readonly urls: ReadonlyMap<string, string>;
  /** Problems found while loading the manifest (invalid entries are left out). */
  readonly errors: readonly string[];

  constructor(manifest: Manifest) {
    for (const e of manifest.entries) this.byId.set(e.id, e);
    this.urls = manifest.urls;
    this.errors = manifest.errors;
  }

  get(id: string): ContentEntry | undefined {
    return this.byId.get(id);
  }

  /** IDs of one type, sorted. */
  ids(type: ContentType): string[] {
    return [...this.byId.values()].filter((e) => e.type === type).map((e) => e.id).sort();
  }

  /** The emitted URL of an authored entry's file at `tier`; undefined for procedural or unknown entries. */
  url(id: string, tier: Tier): string | undefined {
    return this.urls.get(`${id}/${tier}`);
  }
}
