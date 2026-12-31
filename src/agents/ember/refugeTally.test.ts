import type { GameEvent } from '../../sim/types';
import { RefugeTally } from './refugeTally';

const x1s: Record<number, number> = { 1: 100, 2: 200, 3: 300, 4: 900 };
const x1Of = (id: number): number => x1s[id] ?? Infinity;

function feed(t: RefugeTally, events: [number, GameEvent][]): void {
  for (const [time, e] of events) t.see(e, time, x1Of);
}

describe('RefugeTally', () => {
  it('counts each reached refuge once per kind, with its first outcome, behind the fox only', () => {
    const t = new RefugeTally();
    feed(t, [
      [1, { type: 'sheltered', refugeId: 1, n: 1, kind: 'stream' }],
      [2, { type: 'sheltered', refugeId: 1, n: 2, kind: 'stream' }],
      [9, { type: 'refugeBanked', refugeId: 1, n: 2, protected: false, points: 2, kind: 'stream' }],
      // A straggler banks again with it: still one banked refuge.
      [10, { type: 'refugeBanked', refugeId: 1, n: 1, protected: false, points: 1, kind: 'stream' }],
      [20, { type: 'sheltered', refugeId: 2, n: 1, kind: 'rock' }],
      [30, { type: 'refugeFailed', refugeId: 2, n: 1, kind: 'rock' }],
      // Banked before anyone reached it: not counted.
      [31, { type: 'refugeBanked', refugeId: 3, n: 0, protected: false, points: 0, kind: 'rock' }],
      // Reached but still ahead of the fox's furthest x at the end.
      [40, { type: 'sheltered', refugeId: 4, n: 1, kind: 'rock' }],
    ]);
    const s = t.summary(500, 2);
    expect(s.stream).toEqual({ reached: 1, banked: 1, failed: 0, failedInCrawl: 0 });
    expect(s.rock).toEqual({ reached: 1, banked: 0, failed: 1, failedInCrawl: 0 });
    expect(s.meadow).toEqual({ reached: 0, banked: 0, failed: 0, failedInCrawl: 0 });
  });

  it('counts a failure within crawlS of the latest arrival as failed in the crawl window', () => {
    const t = new RefugeTally();
    feed(t, [
      [10, { type: 'sheltered', refugeId: 2, n: 1, kind: 'rock' }],
      [13, { type: 'sheltered', refugeId: 2, n: 2, kind: 'rock' }],
      [14.5, { type: 'refugeFailed', refugeId: 2, n: 2, kind: 'rock' }],
    ]);
    expect(t.summary(500, 2).rock.failedInCrawl).toBe(1);
    expect(t.summary(500, 1).rock.failedInCrawl).toBe(0);
  });

  it('forgets everything on reset', () => {
    const t = new RefugeTally();
    feed(t, [[1, { type: 'sheltered', refugeId: 1, n: 1, kind: 'stream' }]]);
    t.reset();
    expect(t.summary(500, 2).stream.reached).toBe(0);
  });
});
