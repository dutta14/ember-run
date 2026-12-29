import { QUALITY } from '../../config/look/quality';
import type { QualitySetting, QualityTier } from '../types';

export type TierEvent = 'none' | 'down' | 'fallback';

const ORDER: readonly QualityTier[] = ['high', 'medium', 'low'];
/** Frames this long or longer are hitches: they reset the window instead of counting. */
export const HITCH_MS = 250;

/** A touch device (its pointer is coarse): starts on Medium and caps its DPR at the phone limit. */
export const coarsePointer = (): boolean => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

/** Auto starts on High with a fine pointer (desktop), Medium with a coarse one (touch). */
export function startTier(setting: QualitySetting, coarsePointer: boolean): QualityTier {
  if (setting !== 'auto') return setting;
  return coarsePointer ? 'medium' : 'high';
}

/**
 * Auto quality (design spec §9): a rolling `WINDOW_S` average of frame time, counted
 * only while playing and visible. Over `DOWN_MS` steps down one tier; on Low, over
 * `FALLBACK_MS` for `FALLBACK_HOLD_S` reports it is still too slow (`onTooSlow`). Never steps back up.
 * Frames are ignored for `SETTLE_S` after a run start, resize, tier change or tab return.
 */
export class TierManager {
  tier: QualityTier;
  private auto: boolean;
  private allowFallback: boolean;
  private readonly allowFallbackOpt: boolean;
  private settle: number = QUALITY.SETTLE_S;
  private readonly ring: Float32Array;
  private head = 0;
  private count = 0;
  private sum = 0;
  private spanS = 0;
  private slowS = 0;
  private fallbackSent = false;

  constructor(setting: QualitySetting, coarsePointer: boolean, allowFallback: boolean) {
    this.tier = startTier(setting, coarsePointer);
    this.auto = setting === 'auto';
    this.allowFallbackOpt = allowFallback;
    this.allowFallback = allowFallback && this.auto;
    this.ring = new Float32Array(512);
  }

  /** Change the player's setting mid-run: a fixed tier applies now; Auto keeps the current tier. */
  setSetting(setting: QualitySetting): QualityTier {
    this.auto = setting === 'auto';
    this.allowFallback = this.allowFallbackOpt && this.auto;
    if (setting !== 'auto') this.tier = setting;
    this.resettle();
    return this.tier;
  }

  /** Forget recent frames (run start, resize, tab return, tier change). */
  resettle(): void {
    this.settle = QUALITY.SETTLE_S;
    this.head = this.count = 0;
    this.sum = this.spanS = 0;
    this.slowS = 0;
  }

  /** Feed one frame. `counted` = playing and visible. Returns what to do. */
  sample(frameMs: number, counted: boolean): TierEvent {
    if (!this.auto || !counted || !(frameMs > 0)) return 'none';
    const dtS = frameMs / 1000;
    // A very long frame is a hitch (tab switch, GC), not a steady rate. `>=` so a caller
    // that still passes the loop's 0.25 s-clamped step is treated the same way.
    if (frameMs >= HITCH_MS) {
      this.resettle();
      return 'none';
    }
    if (this.settle > 0) {
      this.settle -= dtS;
      return 'none';
    }
    const ring = this.ring;
    if (this.count === ring.length) {
      const old = ring[this.head] ?? 0;
      this.sum -= old;
      this.spanS -= old / 1000;
      this.count--;
    }
    ring[this.head] = frameMs;
    this.head = (this.head + 1) % ring.length;
    this.count++;
    this.sum += frameMs;
    this.spanS += dtS;
    while (this.spanS > QUALITY.WINDOW_S && this.count > 1) {
      const tail = (this.head - this.count + ring.length) % ring.length;
      const old = ring[tail] ?? 0;
      this.sum -= old;
      this.spanS -= old / 1000;
      this.count--;
    }
    if (this.spanS < QUALITY.WINDOW_S * 0.95) return 'none';
    const avg = this.sum / this.count;
    if (this.tier !== 'low') {
      if (avg > QUALITY.DOWN_MS) {
        this.tier = ORDER[ORDER.indexOf(this.tier) + 1] ?? 'low';
        this.resettle();
        return 'down';
      }
      return 'none';
    }
    if (!this.allowFallback || this.fallbackSent) return 'none';
    this.slowS = avg > QUALITY.FALLBACK_MS ? this.slowS + dtS : 0;
    if (this.slowS >= QUALITY.FALLBACK_HOLD_S) {
      this.fallbackSent = true;
      return 'fallback';
    }
    return 'none';
  }

  /** Average frame time (ms) over the current window, or 0 while settling. */
  get averageMs(): number {
    return this.count > 0 ? this.sum / this.count : 0;
  }
}
