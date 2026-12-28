import type { RendererDebugInfo } from '../../render/types';
import { reduceTimings } from '../renderTiming';
import { countTarget, FRAME_TARGET_MS, type BudgetCount } from './targets';

/** Samples kept per timing: 2 s at 60 fps. */
const WINDOW_FRAMES = 120;
/**
 * A frame that hit its vsync still reads up to 1 ms long where rAF timestamps are whole ms (Safari),
 * while a missed one reads 33 ms: only a p95 past this slack is over.
 */
const FRAME_SLACK_MS = 1;

type BudgetState = 'ok' | 'over' | 'no-target';

interface TimingRow {
  /** Null until the first sample. */
  p50: number | null;
  p95: number | null;
  target: number | null;
  state: BudgetState;
}

interface CountRow {
  /** Null: this renderer doesn't report it. */
  value: number | null;
  target: number | null;
  state: BudgetState;
}

export interface BudgetReading extends Record<BudgetCount, CountRow> {
  frame: TimingRow;
  sim: TimingRow;
  render: TimingRow;
}

type CountSource = Pick<RendererDebugInfo, 'tier' | BudgetCount>;

class Rolling {
  private samples: number[] = [];

  push(ms: number): void {
    this.samples.push(ms);
    if (this.samples.length > WINDOW_FRAMES) this.samples.shift();
  }

  row(target: number | null, slack = 0): TimingRow {
    const s = reduceTimings(this.samples, 0);
    if (s.frames === 0) return { p50: null, p95: null, target, state: 'no-target' };
    return { p50: s.p50Ms, p95: s.p95Ms, target, state: judge(s.p95Ms, target, slack) };
  }
}

function judge(value: number | null, target: number | null, slack = 0): BudgetState {
  if (value === null || target === null) return 'no-target';
  return value > target + slack ? 'over' : 'ok';
}

/** M9.8: rolling frame, sim and render times and the latest renderer counts, each against its target. */
export class FrameBudget {
  private readonly frames = new Rolling();
  private readonly sims = new Rolling();
  private readonly renders = new Rolling();
  private simMs: number | null = null;
  private renderMs: number | null = null;
  private skipNext = false;

  /** One sim step's time. */
  step(ms: number): void {
    this.simMs = (this.simMs ?? 0) + ms;
  }

  /** This frame's `renderer.render` CPU time. */
  render(ms: number): void {
    this.renderMs = ms;
  }

  /** The next frame's time will include a wait that isn't the game's (a hidden tab): it isn't a sample. */
  skipFrame(): void {
    this.skipNext = true;
  }

  /**
   * End of a frame: `ms` since the previous one (0: the clock restarted). Undrawn frames are the debug
   * fast-forward; they and the frame after them, which waited for it, aren't samples.
   */
  frame(ms: number, drawn: boolean): void {
    if (drawn && !this.skipNext) {
      if (ms > 0) this.frames.push(ms);
      if (this.simMs !== null) this.sims.push(this.simMs);
      if (this.renderMs !== null) this.renders.push(this.renderMs);
    }
    this.skipNext = !drawn;
    this.simMs = this.renderMs = null;
  }

  read(info: CountSource | null): BudgetReading {
    const count = (id: BudgetCount): CountRow => {
      const value = info?.[id] ?? null;
      const target = countTarget(info?.tier, id);
      return { value, target, state: judge(value, target) };
    };
    return {
      frame: this.frames.row(FRAME_TARGET_MS, FRAME_SLACK_MS),
      sim: this.sims.row(null),
      render: this.renders.row(null),
      drawCalls: count('drawCalls'),
      triangles: count('triangles'),
      particles: count('particles'),
      lights: count('lights'),
    };
  }
}
