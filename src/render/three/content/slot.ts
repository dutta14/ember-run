import type { Tier } from '../../../content/contract';
import type { ContentLoader } from './loader';
import type { ContentHandle } from './types';

/**
 * One drawn slot of an entry: the handle it draws now, swapped only once a requested tier has loaded, so a tier change
 * never draws the slot empty. Every request carries a generation; a result older than the newest request (or after
 * `reset`) is dropped, never installed. A failure keeps the last good handle.
 */
export class ContentSlot {
  current: ContentHandle | null = null;
  /** The newest request failed with nothing to draw. */
  failed = false;
  private gen = 0;
  private want: Tier | null = null;

  constructor(
    private readonly loader: ContentLoader,
    readonly id: string,
  ) {}

  request(tier: Tier): void {
    if (tier === this.want) return;
    this.want = tier;
    const g = ++this.gen;
    this.loader.handle(this.id, tier).then(
      (h) => {
        if (g !== this.gen) {
          // Stale: free it, unless it's what the slot draws or what the newest request is waiting for (cached).
          if (h !== this.current && h.tier !== this.want) this.loader.drop(h);
          return;
        }
        this.current = h;
        this.failed = false;
      },
      () => {
        if (g === this.gen) this.failed = this.current === null;
      },
    );
  }

  /** A restart: results still in flight are stale; the next `request` loads again. */
  reset(): void {
    this.gen++;
    this.want = null;
  }
}
