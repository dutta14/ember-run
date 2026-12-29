import { describe, expect, it } from 'vitest';
import { QUALITY } from '../../config/look/quality';
import { HITCH_MS, startTier, TierManager, type TierEvent } from './tierManager';

/** Feed `seconds` of frames at `ms` each; returns the events that were not 'none'. */
function feed(tm: TierManager, ms: number, seconds: number, counted = true): TierEvent[] {
  const out: TierEvent[] = [];
  const n = Math.ceil((seconds * 1000) / ms);
  for (let i = 0; i < n; i++) {
    const e = tm.sample(ms, counted);
    if (e !== 'none') out.push(e);
  }
  return out;
}

describe('startTier', () => {
  it('starts Auto on High with a mouse and on Medium with touch', () => {
    expect(startTier('auto', false)).toBe('high');
    expect(startTier('auto', true)).toBe('medium');
  });

  it('starts a fixed setting on that tier', () => {
    expect(startTier('low', false)).toBe('low');
  });
});

describe('TierManager', () => {
  it('stays on High while frames are at 60 fps', () => {
    const tm = new TierManager('auto', false, true);
    expect(feed(tm, 16.7, 20)).toEqual([]);
    expect(tm.tier).toBe('high');
  });

  it('ignores frames during the settle period after a run starts', () => {
    const tm = new TierManager('auto', false, true);
    expect(feed(tm, 30, QUALITY.SETTLE_S * 0.9)).toEqual([]);
    expect(tm.tier).toBe('high');
  });

  it('steps down one tier once a full window averages over the down threshold', () => {
    const tm = new TierManager('auto', false, true);
    const events = feed(tm, QUALITY.DOWN_MS + 2, QUALITY.SETTLE_S + QUALITY.WINDOW_S + 0.1);
    expect(events).toEqual(['down']);
    expect(tm.tier).toBe('medium');
  });

  it('does not step down at frame times just under the down threshold', () => {
    const tm = new TierManager('auto', false, true);
    expect(feed(tm, QUALITY.DOWN_MS - 1, 20)).toEqual([]);
  });

  it('steps from High to Low and then reports too slow after staying slow on Low', () => {
    const tm = new TierManager('auto', false, true);
    const events = feed(tm, QUALITY.FALLBACK_MS + 6, 30);
    expect(events).toEqual(['down', 'down', 'fallback']);
    expect(tm.tier).toBe('low');
  });

  it('never reports too slow when the report is not allowed', () => {
    const tm = new TierManager('auto', false, false);
    expect(feed(tm, 40, 30)).toEqual(['down', 'down']);
  });

  it('only reports too slow after the slow hold time on Low', () => {
    const tm = new TierManager('auto', true, true);
    feed(tm, 30, QUALITY.SETTLE_S + QUALITY.WINDOW_S + 0.1);
    expect(tm.tier).toBe('low');
    expect(feed(tm, 30, QUALITY.SETTLE_S + QUALITY.WINDOW_S + QUALITY.FALLBACK_HOLD_S - 1)).toEqual([]);
    expect(feed(tm, 30, 2)).toEqual(['fallback']);
  });

  it('does not count frames while paused or hidden', () => {
    const tm = new TierManager('auto', false, true);
    expect(feed(tm, 40, 20, false)).toEqual([]);
    expect(tm.tier).toBe('high');
  });

  it('treats one stalled frame as a hitch so it never steps quality down on its own', () => {
    const tm = new TierManager('auto', false, true);
    // Steady 18 ms (just under the 20 ms threshold); one 250 ms stall would push the average over it.
    feed(tm, 18, QUALITY.SETTLE_S + QUALITY.WINDOW_S);
    expect(tm.sample(HITCH_MS, true)).toBe('none');
    expect(feed(tm, 18, 5)).toEqual([]);
    expect(tm.tier).toBe('high');
  });

  it('counts a long frame just under the hitch limit as a real slow frame', () => {
    const tm = new TierManager('auto', false, true);
    feed(tm, 18, QUALITY.SETTLE_S + QUALITY.WINDOW_S);
    expect(tm.sample(HITCH_MS - 1, true)).toBe('down');
  });

  it('never changes a fixed quality setting however slow the frames are', () => {
    const tm = new TierManager('medium', false, true);
    expect(feed(tm, 50, 20)).toEqual([]);
    expect(tm.tier).toBe('medium');
  });

  it('applies a fixed tier chosen mid-run straight away and keeps the current tier when switching to Auto', () => {
    const tm = new TierManager('auto', false, true);
    expect(tm.setSetting('low')).toBe('low');
    expect(tm.setSetting('auto')).toBe('low');
  });
});

describe('TierManager never upgrades', () => {
  it('stays on the lower tier after frames become fast again', () => {
    const m = new TierManager('auto', false, true);
    const feed = (ms: number, seconds: number) => {
      for (let t = 0; t < seconds * 1000; t += ms) m.sample(ms, true);
    };
    feed(16, QUALITY.SETTLE_S + 0.1);
    feed(30, QUALITY.WINDOW_S + 0.2);
    expect(m.tier).toBe('medium');
    feed(8, 20);
    expect(m.tier).toBe('medium');
  });
});
