import type { GameEvent } from '../sim/types';
import type { World } from '../sim/world';
import type { AppStore } from '../ui/store';
import type { Feedback } from './feedback';
import { Feel, FireWatch, type FeelCue, type FeelCueType } from './feel';
import type { GameAudio } from './gameAudio';
import type { RendererHost } from './rendererHost';
import { browserHapticsEnv, Haptics } from './haptics';
import { completeObjective, type Progress } from './progress';
import type { SettingsSession } from './settings';
import type { SafeStorage } from './storage';

/** Story beats (§4.1b, D6, D7) the renderers show even in the `?feel=0` arm: readability, not juice. */
const STORY_CUES: ReadonlySet<FeelCueType> = new Set<FeelCueType>(['firebreak', 'fireStopped', 'sparksJumped', 'rabbitsEscaping']);

/** Something that reacts to sim events after the renderer, feedback and progress have (the HUD, then the run). */
interface EventSink {
  onEvent(e: GameEvent): void;
}

/** What the router reads from the rest of the controller. */
interface RouterDeps {
  store: AppStore;
  storage: SafeStorage;
  progress: Progress;
  session: SettingsSession;
  feedback: Feedback;
  audio: GameAudio;
  view: RendererHost;
  hud: EventSink;
  /** The current run (its world, and the facts it keeps from events). */
  run: EventSink & { readonly world: World };
  /** False in the `?feel=0` arm: no juice, haptics or speed levels. */
  feelOn: boolean;
}

/**
 * Routes what the sim produces: each step's `GameEvent`s (renderer → feedback → progress → HUD → run facts),
 * and each frame's feel cues (feedback → renderer → haptics → stingers). Owns the feel state, the fire watch,
 * haptics and the per-run cue counts.
 */
export class EventRouter {
  readonly fireWatch = new FireWatch();
  /** Per-run cue counts (`__ember.cues`). */
  cueCounts: Partial<Record<FeelCueType, number>> = {};
  private readonly feel = new Feel();
  private readonly haptics: Haptics | null;
  private readonly frameEvents: GameEvent[] = [];

  constructor(private readonly d: RouterDeps) {
    this.haptics = d.feelOn && typeof window !== 'undefined' ? new Haptics(browserHapticsEnv()) : null;
    if (this.haptics) this.haptics.enabled = d.session.settings.vibration;
  }

  get vibrationSupported(): boolean {
    return this.haptics?.supported ?? false;
  }

  /** A new run: forget last run's feel, fire watch, buffered events and cue counts. */
  reset(): void {
    this.feel.reset(this.d.run.world.fox);
    this.fireWatch.reset();
    this.frameEvents.length = 0;
    this.cueCounts = {};
  }

  /** After each sim step: the fire watch looks for spots and held fronts. */
  stepped(w: World, dt: number): void {
    this.fireWatch.spots(w);
    this.fireWatch.step(w, dt);
  }

  dispatch(events: readonly GameEvent[], nowMs: number): void {
    const d = this.d;
    for (const e of events) {
      this.frameEvents.push(e);
      d.view.renderer?.onEvent(e, d.run.world);
      d.feedback.handle(e, nowMs);
      if (e.type === 'objectiveComplete') {
        completeObjective(d.storage, d.progress, e.id);
        d.store[1]('objectives', e.id, true);
      }
      d.hud.onEvent(e);
      d.run.onEvent(e);
    }
  }

  /**
   * Derive this frame's feel cues and fan them out to the renderer, audio and haptics.
   * `frameDt` is the real (capped) frame time, used while the sim isn't stepping (paused timers).
   */
  updateFeel(simDt: number, nowMs: number, frameDt: number): void {
    const w = this.d.run.world;
    const frame = this.feel.update(w, this.frameEvents, simDt);
    this.frameEvents.length = 0;
    const cues = frame.cues;
    this.fireWatch.flush(cues);
    const foxX = w.fox.x;
    for (const c of cues) this.fanOut(c, foxX, nowMs);
    if (this.d.feelOn) this.d.view.renderer?.feelLevels?.(frame.speed);
    this.d.audio.update(w, frame.speed, frame.heatHigh, simDt, frameDt);
  }

  fanOut(c: FeelCue, foxX: number, nowMs: number): void {
    const d = this.d;
    this.cueCounts[c.type] = (this.cueCounts[c.type] ?? 0) + 1;
    if (c.type === 'fireStopped' && c.first) d.feedback.fireStopped(c.saved, nowMs);
    else if (c.type === 'sparksJumped' && c.first) d.feedback.sparksJumped(nowMs);
    if (!d.feelOn && !STORY_CUES.has(c.type)) return;
    d.view.renderer?.cue?.(c);
    this.haptics?.cue(c, true);
    d.audio.stingers(c, foxX);
  }

  setVibration(on: boolean): void {
    const d = this.d;
    d.session.settings.vibration = on;
    d.store[1]('vibration', on);
    if (this.haptics) {
      this.haptics.enabled = on;
      if (on) this.haptics.sample();
    }
    d.session.save();
  }

  stopHaptics(): void {
    this.haptics?.stop();
  }
}
