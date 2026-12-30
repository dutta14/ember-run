import type { GameEvent, RefugeKind } from '../../sim/types';

/** One refuge a follower reached in a run (M9.98 decision 8). Times are the world's clock. */
interface Reached {
  readonly kind: RefugeKind;
  readonly x1: number;
  /** When the latest follower sheltered here (`sheltered` event). */
  lastArrivalT: number;
  outcome: 'banked' | 'failed' | null;
  failedAt: number;
}

/** Per-kind outcomes over the refuges a follower reached. Rates are per refuge, never per animal. */
export interface KindOutcomes {
  reached: number;
  banked: number;
  failed: number;
  /** Failed while a crawl window was open: within `crawlS` of the latest arrival ("arrived too late"). */
  failedInCrawl: number;
}

export type RefugeOutcomes = Record<RefugeKind, KindOutcomes>;

const empty = (): KindOutcomes => ({ reached: 0, banked: 0, failed: 0, failedInCrawl: 0 });

/**
 * Tallies refuge outcomes from a run's events (M9.98 WP-1). A refuge counts once a follower emitted `sheltered` there,
 * and only if the fox ran past its far end (`x1` below the fox's furthest x) by the end of the run.
 */
export class RefugeTally {
  private readonly byId = new Map<number, Reached>();

  reset(): void {
    this.byId.clear();
  }

  /** `x1Of`: the refuge's far end, read when it is first reached. */
  see(e: GameEvent, time: number, x1Of: (id: number) => number): void {
    if (e.type === 'sheltered') {
      const r = this.byId.get(e.refugeId);
      if (r) r.lastArrivalT = time;
      else this.byId.set(e.refugeId, { kind: e.kind, x1: x1Of(e.refugeId), lastArrivalT: time, outcome: null, failedAt: 0 });
      return;
    }
    if (e.type !== 'refugeBanked' && e.type !== 'refugeFailed') return;
    const r = this.byId.get(e.refugeId);
    if (!r || r.outcome !== null) return;
    r.outcome = e.type === 'refugeBanked' ? 'banked' : 'failed';
    r.failedAt = time;
  }

  /** Outcomes per kind for refuges behind `foxMaxX`. `crawlS`: the window after an arrival that counts as late. */
  summary(foxMaxX: number, crawlS: number): RefugeOutcomes {
    const out: RefugeOutcomes = { stream: empty(), rock: empty(), meadow: empty() };
    for (const r of this.byId.values()) {
      if (r.x1 >= foxMaxX) continue;
      const k = out[r.kind];
      k.reached++;
      if (r.outcome === 'banked') k.banked++;
      if (r.outcome === 'failed') {
        k.failed++;
        if (r.failedAt - r.lastArrivalT < crawlS - 1e-9) k.failedInCrawl++;
      }
    }
    return out;
  }
}
