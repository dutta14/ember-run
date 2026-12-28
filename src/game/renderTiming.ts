import type { RenderMode } from '../render/types';
import type { RenderTimingOptions } from './debugHook';

/**
 * M5 render-timing probe (architecture §3.2): collects the loop's own per-frame `renderer.render` times during one
 * wall-clock window and reduces them the way scripts/m495-perf.mjs always has (warm-up dropped, p95 at
 * floor(n × 0.95)), so numbers stay comparable with the M4.95–M4.96 logs. No DOM, GL or Three: the debug hook
 * adds the extra facts (tier, draw calls).
 */

interface TimingStats {
  frames: number;
  meanMs: number;
  p50Ms: number;
  p95Ms: number;
  maxMs: number;
}

const TIMING_SECONDS = { min: 0.5, max: 30 } as const;

/** Drop the warm-up samples (default min(10, n >> 3)), then mean, p50 (index floor(n × 0.5)), p95 (index floor(n × 0.95)) and max. */
export function reduceTimings(samples: readonly number[], warmupFrames?: number): TimingStats {
  const drop = Math.max(0, Math.min(samples.length, warmupFrames ?? Math.min(10, samples.length >> 3)));
  const kept = samples.slice(drop).sort((a, b) => a - b);
  const n = kept.length;
  if (n === 0) return { frames: 0, meanMs: 0, p50Ms: 0, p95Ms: 0, maxMs: 0 };
  return { frames: n, meanMs: kept.reduce((s, v) => s + v, 0) / n, p50Ms: kept[Math.floor(n * 0.5)] ?? 0, p95Ms: kept[Math.floor(n * 0.95)] ?? 0, maxMs: kept[n - 1] ?? 0 };
}

export class RenderTimer {
  private samples: number[] = [];
  private warmup: number | undefined;
  private done: ((s: TimingStats) => void) | null = null;
  private end: ReturnType<typeof setTimeout> | undefined;
  /** The last window's `gpuSync` option; still readable once it has closed. */
  fenced = true;
  /** Render mode of the last timed draw. */
  mode: RenderMode = 'title';

  /** `sink` gets every unfenced draw's CPU time, window or not (the frame budget overlay). */
  constructor(private readonly sink: ((ms: number) => void) | null = null) {}

  /** A timing window is open or a sink listens: the loop times its draws. */
  get active(): boolean {
    return this.done !== null || this.sink !== null;
  }

  /** Fence the GPU after this draw: only inside a window that asked for it. */
  get gpuSync(): boolean {
    return this.done !== null && this.fenced;
  }

  /** Open a window that closes itself after `seconds` (or early, by `finish`). Rejects while one is already open, or for `seconds` outside 0.5..30. */
  start(opts: RenderTimingOptions): Promise<TimingStats> {
    if (this.done) return Promise.reject(new Error('timeRender: a timing window is already open'));
    const s = opts.seconds;
    if (!(s >= TIMING_SECONDS.min && s <= TIMING_SECONDS.max)) return Promise.reject(new RangeError(`timeRender: seconds must be ${TIMING_SECONDS.min}..${TIMING_SECONDS.max}, got ${s}`));
    this.samples = [];
    this.warmup = opts.warmupFrames;
    this.fenced = opts.gpuSync ?? true;
    this.end = setTimeout(() => this.finish(), s * 1000);
    return new Promise((res) => {
      this.done = res;
    });
  }

  sample(ms: number, mode: RenderMode): void {
    if (!this.gpuSync) this.sink?.(ms);
    if (!this.done) return;
    this.samples.push(ms);
    this.mode = mode;
  }

  /** Close the window (on time, or early on restart, renderer swap or 2D fallback) with the samples so far. */
  finish(): void {
    const done = this.done;
    if (!done) return;
    this.done = null;
    clearTimeout(this.end);
    done(reduceTimings(this.samples, this.warmup));
    this.samples = [];
  }
}
