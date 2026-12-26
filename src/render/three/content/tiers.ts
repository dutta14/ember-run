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
  readonly wanted: (() => number) | undefined;
  /** It has drawn a copy on some play frame. */
  ever: boolean;
  /** Play frames since `ever` on which it drew nothing although its consumer wanted copies. */
  missing: number;
}

/** How a consumer draws one content id. */
export interface ContentUse<F extends Form> {
  /** Moves the consumer onto a new tier's handle of an authored entry (one id's tiers share a form). */
  readonly rebuild?: (next: HandleOf<F>) => void;
  /** Copies the consumer drew this frame: the ones the renderer reached (`onScreen`; debug `content.drawn`). */
  readonly count?: () => number;
  /**
   * Copies the consumer meant to draw this frame (pushed, placed, or shown), when that can be none on a correct frame
   * (an animal off screen, the fox gone at a run's end); omitted for an id drawn every play frame.
   */
  readonly wanted?: () => number;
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
  /** `drawn`'s records, for the per-frame `sense` (no iterator allocated). */
  private readonly list: Drawn[] = [];

  constructor(private readonly loader: ContentLoader) {}

  /** Claim content id `id` as one of `forms` and track it (`add`). */
  claim<F extends Form>(id: string, forms: readonly F[], use: ContentUse<F> = {}): HandleOf<F> {
    const h = ofForm(this.loader.claim(id), ...forms);
    this.add(id, h, use);
    return h;
  }

  /** Track content id `id`, drawn from its claimed `handle`. */
  add<F extends Form>(id: string, handle: HandleOf<F>, { rebuild, count, wanted }: ContentUse<F> = {}): void {
    const form = handle.form as F;
    const slot = handle.kind !== 'procedural' && rebuild ? new ContentSlot(this.loader, handle.id, (next) => this.swap(id, next, () => rebuild(ofForm(next, form)))) : null;
    if (slot) slot.current = handle;
    const d: Drawn = { tier: handle.tier, claimed: handle, slot, count, wanted, ever: false, missing: 0 };
    const old = this.drawn.get(id);
    if (old) this.list[this.list.indexOf(old)] = d;
    else this.list.push(d);
    this.drawn.set(id, d);
  }

  /**
   * On a finished play frame (M9 criterion 39f): every counted id that has drawn before and drew nothing now while
   * its consumer wanted copies records a missing frame. A tier swap keeps the old tier drawing until the new one
   * replaces it in one go, so a correct swap records none.
   */
  sense(): void {
    for (let i = 0; i < this.list.length; i++) {
      const d = this.list[i] as Drawn;
      if (!d.count) continue;
      if (d.count() > 0) d.ever = true;
      else if (d.ever && (d.wanted?.() ?? 1) > 0) d.missing++;
    }
  }

  request(tier: Tier): void {
    for (const d of this.list) {
      if (d.slot) d.slot.request(tier);
      else d.tier = tier;
    }
  }

  /** The tier `id` draws now (debug `content.drawn`). */
  tierOf(id: string): Tier | undefined {
    return this.drawn.get(id)?.tier;
  }

  /** `id`'s copies this frame, its missing frames and its tier, when its consumer counts them here (debug `content.drawn`). */
  drawnOf(id: string): { instances: number; missingFrames: number; tier: Tier } | undefined {
    const d = this.drawn.get(id);
    return d?.count ? { instances: d.count(), missingFrames: d.missing, tier: d.tier } : undefined;
  }

  /** Releases every claim (an authored entry's current handle, a procedural entry's claimed one). */
  dispose(): void {
    for (const d of this.list) {
      if (d.slot) d.slot.dispose();
      else this.loader.release(d.claimed);
    }
    this.drawn.clear();
    this.list.length = 0;
  }

  private swap(id: string, next: ContentHandle, rebuild: () => void): void {
    rebuild();
    this.loader.redraw(id, next);
    const d = this.drawn.get(id);
    if (d) d.tier = next.tier;
  }
}
