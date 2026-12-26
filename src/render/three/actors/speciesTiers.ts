import type { Tier } from '../../../content/contract';
import type { ContentLoader } from '../content/loader';
import { ContentSlot } from '../content/slot';
import type { ContentHandle } from '../content/types';

type ModelHandle = Extract<ContentHandle, { form: 'model' }>;

interface Drawn {
  tier: Tier;
  /** The claimed handle a procedural entry keeps drawing for the view's life. */
  readonly claimed: ContentHandle;
  /** An authored entry's swap slot (it owns the claim); null for a procedural entry. */
  readonly slot: ContentSlot | null;
}

/**
 * Each species consumer's drawn tier (M9 decision 31). On a tier change, an authored entry (a `?swap=` fixture today,
 * authored art from M16) re-acquires its handle through a `ContentSlot`: the new tier loads while the old one keeps
 * drawing, `rebuild` moves the consumer onto it in one go, the loader's hold moves with it, and the old tier is
 * released; a failure keeps the old. A procedural entry's generator output is the same at every tier (WP-0 stats), so
 * it only records the tier: no build, nothing added to the scene.
 */
export class SpeciesTiers {
  private readonly drawn = new Map<string, Drawn>();

  constructor(private readonly loader: ContentLoader) {}

  /** Track content id `id`, drawn from its claimed `handle`; `rebuild` moves an authored model consumer to a new tier. */
  add(id: string, handle: ContentHandle, rebuild: ((next: ModelHandle) => void) | null): void {
    const slot = handle.kind !== 'procedural' && rebuild ? new ContentSlot(this.loader, handle.id, (next) => this.swap(id, next, rebuild)) : null;
    if (slot) slot.current = handle;
    this.drawn.set(id, { tier: handle.tier, claimed: handle, slot });
  }

  request(tier: Tier): void {
    for (const d of this.drawn.values()) {
      if (d.slot) d.slot.request(tier);
      else d.tier = tier;
    }
  }

  /** The tier `id` draws now (debug `content.drawn`). */
  tierOf(id: string): Tier | undefined {
    return this.drawn.get(id)?.tier;
  }

  /** Releases every claim (an authored entry's current handle, a procedural entry's claimed one). */
  dispose(): void {
    for (const d of this.drawn.values()) {
      if (d.slot) d.slot.dispose();
      else this.loader.release(d.claimed);
    }
    this.drawn.clear();
  }

  private swap(id: string, next: ContentHandle, rebuild: (next: ModelHandle) => void): void {
    // One id's tiers share a form (one manifest entry), so a model consumer's next handle is a model.
    if (next.form !== 'model') throw new Error(`Content id "${next.id}" ${next.tier} is a ${next.form}; its consumer draws a model`);
    rebuild(next);
    this.loader.redraw(id, next);
    const d = this.drawn.get(id);
    if (d) d.tier = next.tier;
  }
}
