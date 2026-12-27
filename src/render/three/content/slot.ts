import type { Tier } from '../../../content/contract';
import type { ContentLoader } from './loader';
import type { ContentHandle } from './types';

/**
 * One consumer's drawn entry (architecture §3.2): the handle it draws now, swapped atomically once a requested tier
 * has loaded. The slot acquires the new tier, keeps the old one drawing, calls `onSwap` so the consumer rebuilds in
 * one go, then releases the old one, so a tier change never draws the slot empty. Every request carries a
 * generation; a result older than the newest request (or after `reset`/`dispose`) is released, never installed. A
 * failure keeps the last good handle.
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
    private readonly onSwap: (next: ContentHandle, prev: ContentHandle | null) => void,
  ) {}

  request(tier: Tier): void {
    if (tier === this.want) return;
    this.want = tier;
    const g = ++this.gen;
    this.loader.acquire(this.id, tier).then(
      (h) => {
        // Stale, or the handle already drawn: this acquire's count isn't needed.
        if (g !== this.gen || h === this.current) {
          this.loader.release(h);
          return;
        }
        const prev = this.current;
        this.current = h;
        this.failed = false;
        this.onSwap(h, prev);
        if (prev) this.loader.release(prev);
      },
      () => {
        if (g === this.gen) this.failed = this.current === null;
      },
    );
  }

  /** A restart: results still in flight are stale; what's drawn stays; the next `request` loads again. */
  reset(): void {
    this.gen++;
    this.want = null;
  }

  /** The consumer is gone: release what it draws; results still in flight are released when they land. */
  dispose(): void {
    this.reset();
    if (this.current) this.loader.release(this.current);
    this.current = null;
  }
}
