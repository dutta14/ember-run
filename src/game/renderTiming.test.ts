import { describe, expect, it, vi } from 'vitest';
import { reduceTimings, RenderTimer } from './renderTiming';

describe('reduceTimings', () => {
  it('drops min(10, n >> 3) warm-up samples by default, then reports mean, p50 at floor(n × 0.5), p95 at floor(n × 0.95) and max', () => {
    const samples = [100, 100, 100, 100, 100, 100, 100, 100, ...Array.from({ length: 56 }, (_, i) => i + 1)];
    const r = reduceTimings(samples);
    expect(r.frames).toBe(56);
    expect(r.meanMs).toBeCloseTo(28.5);
    expect(r.p50Ms).toBe(29);
    expect(r.p95Ms).toBe(54);
    expect(r.maxMs).toBe(56);
  });

  it('caps the default warm-up at 10 samples', () => {
    expect(reduceTimings(Array.from({ length: 200 }, () => 1)).frames).toBe(190);
  });

  it('honours an explicit warm-up count', () => {
    expect(reduceTimings([50, 1, 2, 3], 1)).toEqual({ frames: 3, meanMs: 2, p50Ms: 2, p95Ms: 3, maxMs: 3 });
  });

  it('returns zeros, never NaN, when no samples are left', () => {
    expect(reduceTimings([])).toEqual({ frames: 0, meanMs: 0, p50Ms: 0, p95Ms: 0, maxMs: 0 });
    expect(reduceTimings([4, 5], 5)).toEqual({ frames: 0, meanMs: 0, p50Ms: 0, p95Ms: 0, maxMs: 0 });
  });
});

describe('RenderTimer', () => {
  it('collects samples only while a window is open', async () => {
    const t = new RenderTimer();
    t.sample(9, 'play');
    expect(t.active).toBe(false);
    const p = t.start({ seconds: 1, warmupFrames: 0 });
    expect(t.active).toBe(true);
    t.sample(2, 'play');
    t.sample(4, 'paused');
    t.finish();
    t.sample(100, 'play');
    expect(await p).toEqual({ frames: 2, meanMs: 3, p50Ms: 4, p95Ms: 4, maxMs: 4 });
    expect(t.mode).toBe('paused');
    expect(t.active).toBe(false);
  });

  it('rejects a second window while one is open, and out-of-range seconds', async () => {
    const t = new RenderTimer();
    void t.start({ seconds: 1 });
    await expect(t.start({ seconds: 1 })).rejects.toThrow('already open');
    t.finish();
    await expect(t.start({ seconds: 0.4 })).rejects.toThrow(RangeError);
    await expect(t.start({ seconds: Number.NaN })).rejects.toThrow(RangeError);
    expect(t.active).toBe(false);
  });

  it('closes its own window after `seconds`, and a rejected second call does not close the first', async () => {
    vi.useFakeTimers();
    try {
      const t = new RenderTimer();
      const p = t.start({ seconds: 2, warmupFrames: 0 });
      t.sample(4, 'play');
      vi.advanceTimersByTime(1000);
      await expect(t.start({ seconds: 0.5 })).rejects.toThrow('already open');
      vi.advanceTimersByTime(900);
      expect(t.active).toBe(true);
      vi.advanceTimersByTime(100);
      expect(t.active).toBe(false);
      await expect(p).resolves.toMatchObject({ frames: 1, meanMs: 4 });
    } finally {
      vi.useRealTimers();
    }
  });

  it('gives its sink every draw outside a fenced window, and never fences for the sink alone', async () => {
    const got: number[] = [];
    const t = new RenderTimer((ms) => got.push(ms));
    expect(t.active).toBe(true);
    expect(t.gpuSync).toBe(false);
    t.sample(1, 'play');
    const synced = t.start({ seconds: 1, warmupFrames: 0 });
    expect(t.gpuSync).toBe(true);
    t.sample(20, 'play');
    t.finish();
    expect(t.gpuSync).toBe(false);
    const plain = t.start({ seconds: 1, warmupFrames: 0, gpuSync: false });
    t.sample(2, 'play');
    t.finish();
    expect(got).toEqual([1, 2]);
    expect(await synced).toMatchObject({ frames: 1, maxMs: 20 });
    expect(await plain).toMatchObject({ frames: 1, maxMs: 2 });
  });

  it('defaults gpuSync to true and takes the window option', () => {
    const t = new RenderTimer();
    void t.start({ seconds: 1, gpuSync: false });
    expect(t.gpuSync).toBe(false);
    t.finish();
    void t.start({ seconds: 1 });
    expect(t.gpuSync).toBe(true);
    t.finish();
  });
});
