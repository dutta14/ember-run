import { renderSoundOffline } from '../audio/AudioEngine';
import type { AppStore } from '../ui/store';
import { Autopilot } from './autopilot';
import type { AdvanceResult, EmberDebugHook } from './debugHook';
import type { Feedback } from './feedback';
import type { GameAudio } from './gameAudio';
import type { FrameClock } from './frameClock';
import type { RendererHost } from './rendererHost';
import type { RenderTimer } from './renderTiming';
import type { EventRouter } from './router';
import type { RunState } from './run';

interface DebugDeps {
  run: RunState;
  clock: FrameClock;
  host: RendererHost;
  audio: GameAudio;
  router: EventRouter;
  feedback: Feedback;
  overlay: DebugOverlay;
  restart(): void;
  pause(): void;
}

/** `?debug=1`: the FPS counter and the on-screen debug text (4 Hz). */
export class DebugOverlay {
  fps = 0;
  private frames = 0;
  private lastMs = 0;

  constructor(
    private readonly store: AppStore,
    private readonly enabled: boolean,
    private readonly run: RunState,
    private readonly host: RendererHost,
  ) {}

  /** Once per frame, last. */
  frame(t: number): void {
    this.frames++;
    if (!this.enabled || t - this.lastMs < 250) return;
    this.fps = this.lastMs > 0 ? Math.round((this.frames * 1000) / (t - this.lastMs)) : 0;
    this.frames = 0;
    this.lastMs = t;
    this.store[1]('debug', this.text());
  }

  private text(): string {
    const w = this.run.world;
    const s = w.snapshot();
    const r = this.host.renderer;
    const refuges = w.refuges
      .all()
      .filter((r) => r.def.x1 > w.fox.x - 60 && r.def.x0 < w.fox.x + 120)
      .map((r) => `#${r.def.id}@${r.def.x0}:${r.state}(${r.count}) exp ${r.exposure.toFixed(2)} fail ${r.failAccum.toFixed(2)}`)
      .join('\n  ');
    return [
      `fps ${this.fps}  seed ${w.seed}`,
      `fox x ${w.fox.x.toFixed(1)} heat ${w.fox.heat.toFixed(2)} stam ${w.fox.stamina.toFixed(2)}`,
      `front ${Number.isFinite(s.frontX) ? s.frontX.toFixed(0) : '—'} gap ${Number.isFinite(s.fireGap) ? s.fireGap.toFixed(1) : '—'} wind ${w.wind.toFixed(2)} smoke ${s.smoke.toFixed(2)} burning ${w.fire.burningCount}`,
      `refuges\n  ${refuges || '—'}`,
      r ? `zoom ${r.debugInfo.zoom.toFixed(2)} inset ${r.debugInfo.inset} particles ${r.debugInfo.particles}` : '',
    ].join('\n');
  }
}

/** Install `window.__ember` (synchronously, so E2E can use it as soon as the page has loaded). */
export function installDebugHook(d: DebugDeps): void {
  const { run, clock, host } = d;
  // The render timer and the frame budget overlay are debug-only: loaded with the hook, kept out of the main chunk.
  const timing = import('./frameBudget/budgetProbe').then(({ installFrameBudget }) => (host.timer = installFrameBudget(clock, host)));
  window.__ember = {
    get world() {
      return run.world;
    },
    autopilot(plan) {
      run.autopilot = plan ? new Autopilot(plan) : null;
    },
    get phase() {
      return run.autopilot?.phase ?? null;
    },
    info() {
      const i = host.renderer?.debugInfo;
      return i ? { ...i, fps: d.overlay.fps } : null;
    },
    restart() {
      d.restart();
    },
    audio() {
      return d.audio.counters;
    },
    get cues() {
      return d.router.cueCounts;
    },
    renderOffline(id, params, seconds) {
      return renderSoundOffline(id, params, seconds);
    },
    cue(c) {
      d.router.fanOut(c, run.world.fox.x, clock.now());
    },
    diagnostics(opts) {
      return host.renderer?.diagnostics(opts) ?? null;
    },
    probeActors() {
      return host.renderer?.actorProbe?.() ?? null;
    },
    snapCamera() {
      host.renderer?.snapCamera?.(run.world);
      return !!host.renderer?.snapCamera;
    },
    projectToScreen(points) {
      return host.renderer?.projectToScreen?.(points) ?? null;
    },
    timeRender(opts) {
      const r = host.renderer;
      if (!r) return null;
      const go = (timer: RenderTimer) =>
        timer.start(opts).then((s) => {
          const i = host.renderer?.debugInfo;
          return { ...s, gpuSynced: timer.fenced && !!r.syncGpu, tier: i?.tier ?? null, mode: timer.mode, drawCalls: i?.drawCalls ?? 0, triangles: i?.triangles ?? 0 };
        });
      return host.timer ? go(host.timer) : timing.then(go);
    },
    onStep(fn) {
      clock.tap = fn;
    },
    announceQueue() {
      return d.feedback.announceQueue();
    },
    advance(seconds, opts = {}) {
      const res: AdvanceResult = clock.advance(seconds, opts.until);
      if (opts.pause && (res.reason === 'time' || res.reason === 'until')) d.pause();
      if (opts.settle) host.renderer?.snapCamera?.(run.world);
      return res;
    },
  } satisfies EmberDebugHook;
}
