import type { Tier } from '../../../content/contract';
import { type HandleOf, ofForm } from './kit';
import type { ContentLoader } from './loader';
import { ContentSlot } from './slot';
import type { ContentHandle } from './types';

type Form = ContentHandle['form'];

interface Drawn {
  tier: Tier;
  /** The claimed handle a procedural entry keeps drawing for the view's life. */
  readonly claimed: ContentHandle;
  /** An authored entry's swap slot (it owns the claim); null for a procedural entry. */
  readonly slot: ContentSlot | null;
  readonly count: (() => number) | undefined;
}

/** How a consumer draws one content id. */
export interface ContentUse<F extends Form> {
  /** Moves the consumer onto a new tier's handle of an authored entry (one id's tiers share a form). */
  readonly rebuild?: (next: HandleOf<F>) => void;
  /** Copies the consumer drew this frame (debug `content.drawn`). */
  readonly count?: () => number;
}

/**
 * Each consumer's drawn tier (M9 decisions 31, 36). On a tier change, an authored entry (a `?swap=` fixture today,
 * authored art from M16) re-acquires its handle through a `ContentSlot`: the new tier loads while the old one keeps
 * drawing, `rebuild` moves the consumer onto it in one go, the loader's hold moves with it, and the old tier is
 * released; a failure keeps the old. A procedural entry's generator output is the same at every tier (WP-0 stats), so
 * it only records the tier: no build, nothing added to the scene.
 */
export class ContentTiers {
  private readonly drawn = new Map<string, Drawn>();

  constructor(private readonly loader: ContentLoader) {}

  /** Claim content id `id` as one of `forms` and track it (`add`). */
  claim<F extends Form>(id: string, forms: readonly F[], use: ContentUse<F> = {}): HandleOf<F> {
    const h = ofForm(this.loader.claim(id), ...forms);
    this.add(id, h, use);
    return h;
  }

  /** Track content id `id`, drawn from its claimed `handle`. */
  add<F extends Form>(id: string, handle: HandleOf<F>, { rebuild, count }: ContentUse<F> = {}): void {
    const form = handle.form as F;
    const slot = handle.kind !== 'procedural' && rebuild ? new ContentSlot(this.loader, handle.id, (next) => this.swap(id, next, () => rebuild(ofForm(next, form)))) : null;
    if (slot) slot.current = handle;
    this.drawn.set(id, { tier: handle.tier, claimed: handle, slot, count });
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

  /** `id`'s copies this frame and its tier, when its consumer counts them here (debug `content.drawn`). */
  drawnOf(id: string): { instances: number; tier: Tier } | undefined {
    const d = this.drawn.get(id);
    return d?.count ? { instances: d.count(), tier: d.tier } : undefined;
  }

  /** Releases every claim (an authored entry's current handle, a procedural entry's claimed one). */
  dispose(): void {
    for (const d of this.drawn.values()) {
      if (d.slot) d.slot.dispose();
      else this.loader.release(d.claimed);
    }
    this.drawn.clear();
  }

  private swap(id: string, next: ContentHandle, rebuild: () => void): void {
    rebuild();
    this.loader.redraw(id, next);
    const d = this.drawn.get(id);
    if (d) d.tier = next.tier;
  }
}
