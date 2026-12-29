import { batch } from 'solid-js';
import { SIM } from '../config/rules/engine';
import type { QualitySetting, RendererKind } from '../render/types';
import type { GameEvent } from '../sim/types';
import type { World } from '../sim/world';
import { setToasts, type AppStore, type GameActions, type Screen, type VolumeKind } from '../ui/store';
import { BrowserBindings } from './browserBindings';
import { DebugOverlay, installDebugHook } from './debugInstall';
import { Feedback } from './feedback';
import { FrameClock } from './frameClock';
import { GameAudio } from './gameAudio';
import { Hints } from './hints';
import { HudProjector, progressProjection } from './hud';
import { InputController, type InputMode } from './input';
import { loadProgress, markHintSeen, recordRunOver, type Progress } from './progress';
import { RendererHost, type RendererFactory } from './rendererHost';
import { EventRouter } from './router';
import { RunState } from './run';
import { SettingsSession } from './settings';
import { SafeStorage } from './storage';
import type { UrlOptions } from './urlOptions';

/**
 * The composition root: builds the owners, implements `GameActions` as delegates, and orders
 * the run lifecycle and each frame (sim steps → feel → run over → HUD → feedback → draw → debug).
 */
export class GameController implements GameActions {
  private readonly progress: Progress;
  private readonly session: SettingsSession;
  private readonly input = new InputController();
  private readonly feedback: Feedback;
  private readonly hints: Hints;
  private readonly audio: GameAudio;
  private readonly run: RunState;
  private readonly clock: FrameClock;
  private readonly view: RendererHost;
  private readonly router: EventRouter;
  private readonly hud: HudProjector;
  private readonly overlay: DebugOverlay;
  private readonly bindings: BrowserBindings;

  constructor(
    private readonly store: AppStore,
    url: UrlOptions = { seed: null, debug: false },
    createRenderer: RendererFactory | null = null,
    private readonly storage: SafeStorage = new SafeStorage(),
  ) {
    const [, set] = store;
    // M3 feel: juice, audio and haptics are off in the `?feel=0` arm.
    const feelOn = url.feel !== false;
    const input = this.input;
    const progress = (this.progress = loadProgress(storage));
    const session = (this.session = new SettingsSession(storage, store));
    const feedback = (this.feedback = new Feedback({
      toasts: (list) => setToasts(set, list),
      announce: (text) => set('announcement', (a) => ({ id: a.id + 1, text })),
    }));
    const audio = (this.audio = new GameAudio(store, session, feedback, feelOn));
    const hints = (this.hints = new Hints(new Set(progress.hintsSeen), (id, text) => {
      markHintSeen(storage, progress, id);
      feedback.hint(text);
    }));
    const run = (this.run = new RunState(url.seed, progress, feelOn));
    // Per step, in order: sample → step → debug tap → fire watch → run facts → events.
    const clock = (this.clock = new FrameClock(store, url.catchup === true, {
      viewReady: () => this.view.viewReady,
      world: () => run.world,
      sample: (w) => run.sample(w, input),
      onStep: (w, t) => {
        this.router.stepped(w, SIM.DT);
        run.afterStep(w);
        this.router.dispatch(w.drainEvents(), t);
      },
      idle: () => input.discardEdges(),
      frame: this.onFrame,
    }));
    const view = (this.view = new RendererHost(store, session, storage, feedback, createRenderer, url, {
      world: () => run.world,
      now: () => clock.now(),
      installed: () => {
        // The sim was held while no view was up: restart the frame clock so it doesn't catch up.
        clock.resync();
        clock.acc = 0;
      },
      play: () => this.play(),
      autoPause: () => this.autoPause(),
    }));
    const hud = { onEvent: (e: GameEvent) => this.hud.onEvent(e) };
    const router = (this.router = new EventRouter({ store, storage, progress, session, feedback, audio, view, hud, run, feelOn }));
    this.hud = new HudProjector({ store, run, hints, input, progress, fireWatch: router.fireWatch });
    const env = { storageOk: storage.available, debug: url.debug ? '' : null, webgl2: createRenderer?.webgl2 ?? true, vibrationSupported: router.vibrationSupported };
    set({ ...progressProjection(progress, store[0].objectives), ...session.projection(), ...env });
    input.onModeChange = (m) => set('input', m);
    const overlay = (this.overlay = new DebugOverlay(store, url.debug, run, view));
    const pause = this.pause;
    this.bindings = new BrowserBindings({ store, input, audio, session, view, clock, router, pause, autoPause: () => this.autoPause() });
    if (url.debug && typeof window !== 'undefined') installDebugHook({ run, clock, host: view, audio, router, feedback, overlay, restart: () => this.restart(), pause });
  }

  // ───────────────────────── lifecycle ─────────────────────────

  /** Listen to window events and start the rAF loop. */
  start(): void {
    this.bindings.bind();
    this.clock.start();
  }

  destroy(): void {
    this.view.finishTimer();
    this.clock.stop();
    this.bindings.unbind();
    this.view.destroy();
    this.audio.dispose();
    this.router.stopHaptics();
  }

  readonly attachStage = (el: HTMLElement): void => this.view.attach(el);
  readonly retryRenderer = (): void => this.view.retry();

  // ───────────────────────── input ─────────────────────────

  readonly heldKeys = (): ReadonlySet<string> => this.input.heldKeys();
  readonly touchBrake = (pointerId: number, down: boolean): void => this.input.brakePointer(pointerId, down);
  readonly touchPress = (button: 'dash' | 'ember'): void => this.bindings.touchPress(button);
  readonly stagePointer = (pointerId: number, down: boolean, mode: InputMode): void => this.bindings.stagePointer(pointerId, down, mode);
  readonly markTouch = (): void => this.bindings.markTouch();

  // ───────────────────────── run lifecycle ─────────────────────────

  play(): void {
    if (this.view.holdPlay()) return;
    const run = this.run;
    if (run.world.steps > 0 || run.world.over) run.fresh();
    this.clock.acc = 0;
    run.resetFacts();
    this.input.clear();
    this.feedback.reset();
    this.hints.clear();
    this.router.reset();
    this.audio.startRun();
    this.view.renderer?.resetRun(run.world);
    this.view.showPendingNotice();
    batch(() => {
      this.hud.reset();
      this.store[1]({ screen: 'playing', autoPaused: false, titleSettingsOpen: false, runOver: null, hint: null });
    });
  }

  readonly pause = (): void => this.doPause(false);

  private autoPause(): void {
    this.input.clear();
    this.doPause(true);
  }

  private doPause(auto: boolean): void {
    if (this.store[0].screen !== 'playing' || this.run.world.over) return;
    this.input.clear();
    this.hud.freeze();
    this.audio.pause(auto);
    this.router.stopHaptics();
    this.store[1]({ screen: 'paused', autoPaused: auto });
  }

  resume(): void {
    if (this.store[0].screen !== 'paused') return;
    this.input.clear();
    this.clock.resync();
    this.audio.resume();
    this.store[1]({ screen: 'playing', autoPaused: false });
  }

  restart(): void {
    this.view.finishTimer();
    this.run.fresh();
    this.play();
  }

  readonly runAgain = (): void => this.restart();

  quitToTitle(): void {
    this.run.fresh();
    this.view.toTitle(this.run.world);
    this.input.clear();
    this.feedback.reset();
    this.hints.clear();
    this.audio.quit();
    this.router.stopHaptics();
    const { bestScore, bestDistance } = this.progress;
    this.store[1]({ screen: 'title', autoPaused: false, runOver: null, hint: null, bestScore, bestDistance });
  }

  private onRunOver(nowMs: number): void {
    const run = this.run;
    const stats = run.world.over;
    if (!stats) return;
    run.markOver(nowMs);
    this.audio.runOver();
    const { newBest } = recordRunOver(this.storage, this.progress, stats);
    this.feedback.announceRunOver(stats, newBest);
    this.hints.clear();
    this.hud.runOver(stats, newBest);
  }

  // ───────────────────────── settings ─────────────────────────

  readonly openTitleSettings = (open: boolean): void => void this.store[1]('titleSettingsOpen', open);
  readonly setReducedMotion = (v: boolean): void => this.session.setReducedMotion(v, this.view.renderer);
  readonly setReducedFlash = (v: boolean): void => this.session.setReducedFlash(v, this.view.renderer);
  readonly setQuality = (q: QualitySetting): void => this.view.setQuality(q);
  readonly setView = (v: RendererKind): void => this.view.setView(v);
  readonly continueIn2d = (): void => this.view.continueIn2d();
  readonly setSound = (on: boolean): void => this.audio.setSound(on);
  readonly setVolume = (kind: VolumeKind, v: number, commit: boolean): void => this.audio.setVolume(kind, v, commit);
  readonly volumeTick = (kind: VolumeKind, v: number): void => this.audio.volumeTick(kind, v);
  readonly setVibration = (on: boolean): void => this.router.setVibration(on);

  // ───────────────────────── frame ─────────────────────────

  /** One animation frame. Public for tests (`t` in ms, like rAF). `draw` false: everything but the render. */
  readonly tick = (t: number, draw = true): void => this.clock.tick(t, draw);

  /** The frame after the sim steps; `w` and `screen` are as they were when the frame began. */
  private readonly onFrame = (w: World, screen: Screen, t: number, steps: number, frameDt: number, frameMs: number, draw: boolean): void => {
    const run = this.run;
    this.router.updateFeel(steps * SIM.DT, t, frameDt);
    if (w.over && !run.overHandled) this.onRunOver(t);
    if (screen === 'playing' && run.overDue(t)) this.store[1]('screen', 'runOver');
    if (screen === 'playing' || screen === 'paused') this.hud.update(t, screen === 'playing');
    this.feedback.update(t);
    if (draw) this.view.draw(w, screen, this.clock.acc, frameDt, frameMs);
    this.overlay.frame(t);
  };

  /** Test/debug hook. */
  get currentWorld(): World {
    return this.run.world;
  }
}
