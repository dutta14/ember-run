import { SIM } from '../config/rules/engine';
import type { Input } from '../sim/types';
import type { World } from '../sim/world';
import type { AppStore, Screen } from '../ui/store';
import type { AdvanceResult } from './debugHook';

/** The controller's per-step and per-frame work, in the order the clock calls it. */
interface ClockHooks {
  /** A view is up, so the sim may step. */
  viewReady(): boolean;
  world(): World;
  /** Input for the next step of `w`. */
  sample(w: World): Readonly<Input>;
  /** After each step of `w` (and the debug tap): fire watch, run facts, events. */
  onStep(w: World, t: number): void;
  /** No step this frame: drop edge-triggered input. */
  idle(): void;
  /**
   * The rest of the frame. `w` and `screen` are as they were when the frame began
   * (a restart during a step doesn't change what this frame draws).
   */
  frame(w: World, screen: Screen, t: number, steps: number, frameDt: number, frameMs: number, draw: boolean): void;
}

/** Debug-only frame probe, installed by the lazy frame budget chunk (`frameBudget/budgetProbe.ts`). */
interface FrameProbe {
  /** After each `World.step`, with its duration (ms). */
  step(ms: number): void;
  /** After each frame: the time since the previous one (ms, 0 after a resync), and false for a fast-forwarded one. */
  frame(ms: number, drawn: boolean): void;
}

/**
 * The fixed-step clock: rAF scheduling and its error trap, the accumulator and catch-up caps,
 * the step loop, and the debug fast-forward (`advance`) with its clock skew.
 */
export class FrameClock {
  /** `__ember.onStep`: called after every sim step. */
  tap: ((world: World) => void) | null = null;
  /** Null for players: nothing is timed. */
  probe: FrameProbe | null = null;
  acc = 0;
  private lastT = -1;
  private raf = 0;
  private stopped = false;
  /** Debug fast-forward (`advance`): sim time skipped without drawing, added to the rAF clock (ms). */
  private skewMs = 0;
  private until: ((w: World) => boolean) | null = null;
  private hit = false;

  constructor(
    private readonly store: AppStore,
    private readonly catchup: boolean,
    private readonly h: ClockHooks,
  ) {}

  start(): void {
    this.raf = requestAnimationFrame(this.frame);
  }

  stop(): void {
    this.stopped = true;
    cancelAnimationFrame(this.raf);
  }

  /** Restart frame timing (after a pause or a view install) so the held sim doesn't catch up. */
  resync(): void {
    this.lastT = -1;
  }

  /** The frame clock (ms): performance.now() plus any sim time fast-forwarded by `advance`. */
  now(): number {
    return (typeof performance !== 'undefined' ? performance.now() : 0) + this.skewMs;
  }

  private readonly frame = (t: number): void => {
    if (this.stopped) return;
    this.raf = requestAnimationFrame(this.frame);
    try {
      this.tick(t + this.skewMs);
    } catch (err) {
      console.error(err);
      cancelAnimationFrame(this.raf);
      this.store[1]('error', 'generic');
    }
  };

  /** One animation frame (`t` in ms, like rAF). `draw` false: everything but the render. */
  tick(t: number, draw = true): void {
    const h = this.h;
    // Real frame time for frame-rate measurement; the clamp is only for the sim and animation.
    // Never negative: a rAF timestamp can predate the clock an `advance` call moved lastT to.
    const frameMs = this.lastT < 0 ? 0 : Math.max(0, t - this.lastT);
    const dt = Math.min(0.25, frameMs / 1000);
    this.lastT = t;
    const [state] = this.store;
    const screen = state.screen;
    // Never step the sim while no view is up (a renderer load or swap is in flight): events
    // like refugeBanked would reach no renderer and the player would be playing blind.
    const running = screen === 'playing' && !state.rotate && h.viewReady();
    const w = h.world();

    let steps = 0;
    const maxSteps = this.catchup ? SIM.CATCHUP_MAX_STEPS_PER_FRAME : SIM.MAX_STEPS_PER_FRAME;
    // With catch-up, presentation (camera easing, nearness smoothing, fades) advances by the same
    // real frame time as the sim, so it doesn't fall behind at CI frame rates. Its springs sub-step.
    const frameDt = this.catchup ? Math.min(SIM.CATCHUP_MAX_FRAME_S, frameMs / 1000) : dt;
    if (running && !w.over) {
      this.acc += frameDt;
      // Re-check the screen each step: a pause raised during a step (e.g. from onStep) stops the frame there.
      while (this.acc >= SIM.DT && steps < maxSteps && !w.over && !this.hit && this.store[0].screen === 'playing') {
        const input = h.sample(w);
        const t0 = this.probe ? performance.now() : 0;
        w.step(input);
        this.probe?.step(performance.now() - t0);
        this.tap?.(w);
        this.acc -= SIM.DT;
        steps++;
        h.onStep(w, t);
        if (this.until?.(w)) this.hit = true;
      }
      if (steps >= maxSteps && this.acc >= SIM.DT) this.acc = 0;
    } else {
      h.idle();
    }
    h.frame(w, screen, t, steps, frameDt, frameMs, draw);
    this.probe?.frame(frameMs, draw);
  }

  /**
   * Debug fast-forward (`EmberDebugHook.advance` without its pause and settle options).
   * Chunks match a catch-up frame, so the frame body sees nothing new.
   */
  advance(seconds: number, until: ((w: World) => boolean) | undefined): AdvanceResult {
    const target = Math.max(0, Math.round(seconds / SIM.DT));
    const chunk = this.catchup ? SIM.CATCHUP_MAX_STEPS_PER_FRAME : SIM.MAX_STEPS_PER_FRAME;
    const start = this.h.world().steps;
    if (this.lastT < 0) this.lastT = this.now();
    this.until = until ?? null;
    this.hit = false;
    let reason: AdvanceResult['reason'];
    try {
      for (;;) {
        const w = this.h.world();
        const [state] = this.store;
        const done = w.steps - start;
        if (this.hit) reason = 'until';
        else if (w.over) reason = 'over';
        else if (done >= target) reason = 'time';
        else if (state.screen === 'paused') reason = 'paused';
        else if (state.screen !== 'playing' || state.rotate || !this.h.viewReady()) reason = 'notRunning';
        else {
          const ms = Math.min(chunk, target - done) * SIM.DT * 1000;
          this.skewMs += ms;
          // A hair over, so float rounding in the accumulator never drops the chunk's last step.
          this.acc = 1e-9;
          this.tick(this.lastT + ms, false);
          continue;
        }
        break;
      }
    } finally {
      this.until = null;
      this.hit = false;
      // Sim time left over in a chunk that stopped early is dropped: the next frame starts from this step.
      this.acc = 0;
    }
    return { steps: this.h.world().steps - start, reason };
  }
}
