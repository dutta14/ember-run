import { batch } from 'solid-js';
import { AudioEngine, renderSoundOffline, type AudioCounters, type AudioVolumes, type OfflineId, type OfflineLevel } from '../audio/AudioEngine';
import { createScene, FollowerSteps, Footsteps, foxPan, stepDb, stingersFor, updateScene, windSwell, worldPan, type FollowerStepIn, type FollowerStepOut, type SceneInput, type Stinger } from '../audio/scene';
import type { SoundParams } from '../audio/soundBank';
import { RENDER, SIM, UI } from '../config';
import { COPY, t } from '../copy';
import type { LoadedRenderer, RendererChoice, RendererOptions } from '../render/createRenderer';
import type { GameRenderer, QualitySetting, RendererCallbacks, RendererDebugInfo, RendererKind, RenderMode } from '../render/types';
import type { GameEvent, RefugeKind, Snapshot } from '../sim/types';
import { World } from '../sim/world';
import { windTrend } from '../sim/weather';
import { setToasts, type AppStore, type GameActions, type HudState, type VolumeKind } from '../ui/store';
import { Feedback } from './feedback';
import { Feel, FireWatch, surfaceAt, type FeelCue, type FeelCueType } from './feel';
import { browserHapticsEnv, Haptics } from './haptics';
import { Hints, nearestCaller, speciesHintFacts, type HintContext } from './hints';
import { summarize } from '../sim/followers';
import { SPECIES } from '../sim/species';
import { Autopilot, type AutopilotPlan } from './autopilot';
import { InputController, isGameKey, isPauseKey, type InputMode } from './input';
import { completedObjectives, completeObjective, loadProgress, markHintSeen, recordRunOver, type Progress } from './progress';
import { effectiveReducedMotion, loadSettings, osPrefersReducedMotion, saveSettings, type Settings } from './settings';
import { SafeStorage } from './storage';

export interface UrlOptions {
  /** Fixed seed from `?seed=`, or null for a fresh random seed every run. */
  seed: number | null;
  debug: boolean;
  /** `?feel=0`: the M2-feel arm of the A/B playtest (no juice, audio, haptics or movement tuning). */
  feel?: boolean;
  /** `?debug=1&catchup=1`: the sim keeps real time at very low frame rates (E2E on software WebGL). */
  catchup?: boolean;
}

/** Parse `?seed=` (coerced to uint32; NaN → random), `?debug=1`, `?feel=0` and `?catchup=1` (debug only). */
export function parseUrlOptions(search: string): UrlOptions {
  const p = new URLSearchParams(search);
  const raw = p.get('seed');
  let seed: number | null = null;
  if (raw !== null && raw.trim() !== '') {
    const v = Number(raw);
    if (Number.isFinite(v)) seed = v >>> 0;
  }
  const debug = p.get('debug') === '1';
  return {
    seed,
    debug,
    ...(p.get('feel') === '0' ? { feel: false } : {}),
    ...(debug && p.get('catchup') === '1' ? { catchup: true } : {}),
  };
}

function randomSeed(): number {
  try {
    const a = new Uint32Array(1);
    crypto.getRandomValues(a);
    return a[0] ?? 1;
  } catch {
    return (Math.random() * 0xffffffff) >>> 0;
  }
}

/** How the controller picks and starts renderers (main.tsx wires the real one; tests pass null). */
export interface RendererFactory {
  readonly webgl2: boolean;
  /** `viewChosen`: the player picked a view this session, so it outranks a `?renderer=` URL override. */
  choose(view: RendererKind | null, sessionFallback: boolean, viewChosen?: boolean): RendererChoice;
  load(host: HTMLElement, kind: RendererKind, opts: RendererOptions): Promise<LoadedRenderer>;
}

const NOTICES_KEY = 'emberrun.notices';
const LOADING_SHOW_MS = 300;
const LOADING_SLOW_MS = 4000;
const LOST_FINAL_MS = 5000;
const RESTORED_SHOW_MS = 3000;

/** `window.__ember`, installed only with `?debug=1` (visual checks / scripted play). */
export interface EmberDebugHook {
  readonly world: World;
  /** Start a deterministic scripted run (or null to hand control back). Cleared on restart. */
  autopilot(plan: AutopilotPlan | null): void;
  readonly phase: string | null;
  info(): (RendererDebugInfo & { fps: number }) | null;
  /** Start a fresh run (scripted checks: memory stability over restarts). */
  restart(): void;
  /** M3 audio counters (live voices / nodes), or null with `?feel=0`. */
  audio(): AudioCounters | null;
  /** Feel cues seen this run, by type (scripted juice checks). */
  readonly cues: Readonly<Partial<Record<FeelCueType, number>>>;
  /** Offline render of one sound, a bed or the music through the real master chain (peak / RMS check). */
  renderOffline(id: OfflineId, params?: SoundParams, seconds?: number): Promise<OfflineLevel>;
  /** Fire one feel cue through renderer/audio/haptics (moments the autopilot can't reach, e.g. ember pickup). */
  cue(c: FeelCue): void;
  /** The live renderer, untyped (E2E only: reads scene internals such as shrub instances). */
  readonly renderer: unknown;
  /**
   * Call `fn` after every fixed sim step (or null to stop). For E2E checks that measure or steer the
   * sim: unlike rAF, it sees every step however slowly frames are drawn. Key events it dispatches
   * reach the next step's input. Kept across restarts; `fn` gets the current world.
   */
  onStep(fn: ((world: World) => void) | null): void;
  /** The screen-reader announcement queue (E2E diagnostics). */
  announceQueue(): { queued: { type: string; text: string }[]; lastAnnounceMs: number };
  /**
   * Fast-forward a running game by up to `seconds` of sim time without drawing. The frame body runs as usual
   * in catch-up-sized chunks (steps, onStep, autopilot, feel, HUD, toasts, announcements), and the frame clock
   * moves on by the sim time run, so feedback timers see that time pass. Stops early when `until(world)` holds
   * after a step, the run ends or the game is paused. `pause` pauses on the step it stopped at.
   */
  advance(seconds: number, opts?: AdvanceOptions): AdvanceResult;
}

export interface AdvanceOptions {
  until?: (world: World) => boolean;
  pause?: boolean;
}

export interface AdvanceResult {
  steps: number;
  /** `notRunning`: not on the playing screen with a view up, so nothing ran. */
  reason: 'time' | 'until' | 'over' | 'paused' | 'notRunning';
}

const VOLUME_KEYS = { master: 'volMaster', effects: 'volEffects', ambience: 'volAmbience', music: 'volMusic' } as const satisfies Record<VolumeKind, keyof Settings>;

/** Story beats (§4.1b, D6, D7) the renderers show even in the `?feel=0` arm: readability, not juice. */
const STORY_CUES: ReadonlySet<FeelCueType> = new Set<FeelCueType>(['firebreak', 'fireStopped', 'sparksJumped', 'rabbitsEscaping']);

function createAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
  const Ctor = w.AudioContext ?? w.webkitAudioContext;
  return Ctor ? new Ctor({ latencyHint: 'interactive' }) : null;
}

declare global {
  interface Window {
    __ember?: EmberDebugHook;
  }
}

/**
 * Owns the frame loop: fixed-step sim, interpolated render, event fan-out to
 * renderer / feedback / persistence, and the store updates the Solid UI reads.
 */
export class GameController implements GameActions {
  private readonly storage: SafeStorage;
  private readonly progress: Progress;
  private readonly settings: Settings;
  private readonly input = new InputController();
  private readonly feedback: Feedback;
  private readonly hints: Hints;
  /** M3 feel: cue derivation, fire story beats, audio and haptics (audio/haptics null with `?feel=0`). */
  private readonly feelOn: boolean;
  private readonly feel = new Feel();
  private readonly fireWatch = new FireWatch();
  private readonly audio: AudioEngine | null;
  private readonly haptics: Haptics | null;
  private readonly footsteps = new Footsteps();
  private readonly followerSteps = new FollowerSteps();
  private readonly followerStepIn: FollowerStepIn[] = [];
  private readonly followerStepOut: FollowerStepOut[] = [];
  private readonly scene = createScene();
  private readonly sceneIn: SceneInput = {
    foxX: 0,
    foxVx: 0,
    grounded: true,
    inWater: false,
    surface: 'grass',
    fireGap: 99,
    exposure: 0,
    wind: 0,
    windSwell: 0,
    waterX: null,
    carrying: false,
    emberLife: 0,
    heatHigh: false,
    heat: 0,
    speed: 0,
  };
  private readonly frameEvents: GameEvent[] = [];
  private readonly stingers: Stinger[] = [];
  private cueCounts: Partial<Record<FeelCueType, number>> = {};
  private renderer: GameRenderer | null = null;
  private loadSeq = 0;
  private swapPending = false;
  private sessionFallback = false;
  private viewChosen = false;
  private pendingNotice: 'fallback2d' | 'fallbackSlow' | null = null;
  /** A renderer load is in flight (initial, retry or swap). */
  private loadingRenderer = false;
  /** Play was pressed before the renderer was ready: start the run once it is. */
  private playQueued = false;
  /** The 3D view failed while rendering: 2D for the rest of this session, whatever the settings or URL say. */
  private forced2d = false;
  /** View setting before a slow-device fallback, so a manual quality pick can cancel it. */
  private slowFallbackPrev: { view: RendererKind | null } | null = null;
  private contextLosses = 0;
  private lostTimer: ReturnType<typeof setTimeout> | undefined;
  private restoredTimer: ReturnType<typeof setTimeout> | undefined;
  private autopilot: Autopilot | null = null;
  private stepTap: ((world: World) => void) | null = null;
  private host: HTMLElement | null = null;
  private world: World;
  private raf = 0;
  private lastT = -1;
  private acc = 0;
  /** Debug fast-forward (`advance`): sim time skipped without drawing, added to the rAF clock (ms). */
  private clockSkewMs = 0;
  private advanceUntil: ((w: World) => boolean) | null = null;
  private advanceHit = false;
  private overAtMs = -1;
  private overHandled = false;
  private lastStoreMs = 0;
  private lastDebugMs = 0;
  private frames = 0;
  private fps = 0;
  private jumped = false;
  private dashed = false;
  /** M4 T1 hints: sim time the first deer joined this run, and whether a parent owl has swooped. */
  private firstTramplerJoinT: number | null = null;
  private parentFetched = false;
  private scorePopId = 0;
  private hud: HudState;
  private destroyed = false;
  private readonly mql: MediaQueryList | null;
  private readonly coarse: MediaQueryList | null;
  private readonly cleanup: (() => void)[] = [];

  constructor(
    private readonly store: AppStore,
    private readonly url: UrlOptions = { seed: null, debug: false },
    private readonly createRenderer: RendererFactory | null = null,
    storage?: SafeStorage,
  ) {
    this.storage = storage ?? new SafeStorage();
    this.progress = loadProgress(this.storage);
    this.settings = loadSettings(this.storage);
    this.feelOn = url.feel !== false;
    this.audio = this.feelOn ? new AudioEngine(createAudioContext) : null;
    this.audio?.setEnabled(this.settings.sound);
    this.audio?.setVolumes(this.volumes());
    this.haptics = this.feelOn && typeof window !== 'undefined' ? new Haptics(browserHapticsEnv()) : null;
    if (this.haptics) this.haptics.enabled = this.settings.vibration;
    const [, set] = store;
    this.mql = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    this.coarse = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(pointer: coarse)') : null;
    this.feedback = new Feedback({
      toasts: (list) => setToasts(set, list),
      announce: (text) => set('announcement', (a) => ({ id: a.id + 1, text })),
    });
    this.hints = new Hints(new Set(this.progress.hintsSeen), (id, text) => {
      markHintSeen(this.storage, this.progress, id);
      this.feedback.hint(text);
    });
    this.world = this.newWorld();
    this.hud = { ...store[0].hud };
    const objectives = { ...store[0].objectives };
    for (const id of completedObjectives(this.progress)) objectives[id] = true;
    set({
      storageOk: this.storage.available,
      bestScore: this.progress.bestScore,
      bestDistance: this.progress.bestDistance,
      objectives,
      firstLaunch: this.progress.bestScore === 0 && this.progress.bestDistance === 0,
      reducedMotionSetting: this.settings.reducedMotion,
      reducedMotion: effectiveReducedMotion(this.settings, osPrefersReducedMotion()),
      reducedFlash: this.settings.reducedFlash,
      debug: url.debug ? '' : null,
      quality: this.settings.quality,
      view: this.settings.view,
      webgl2: createRenderer?.webgl2 ?? true,
      sound: this.settings.sound,
      volMaster: this.settings.volMaster,
      volEffects: this.settings.volEffects,
      volAmbience: this.settings.volAmbience,
      volMusic: this.settings.volMusic,
      vibration: this.settings.vibration,
      vibrationSupported: this.haptics?.supported ?? false,
    });
    this.input.onModeChange = (m) => set('input', m);
    if (url.debug && typeof window !== 'undefined') this.installDebugHook();
  }

  private installDebugHook(): void {
    const self = this;
    window.__ember = {
      get world() {
        return self.world;
      },
      autopilot(plan) {
        self.autopilot = plan ? new Autopilot(plan) : null;
      },
      get phase() {
        return self.autopilot?.phase ?? null;
      },
      info() {
        const d = self.renderer?.debugInfo;
        return d ? { ...d, fps: self.fps } : null;
      },
      restart() {
        self.restart();
      },
      audio() {
        return self.audio?.counters ?? null;
      },
      get cues() {
        return self.cueCounts;
      },
      renderOffline(id, params, seconds) {
        return renderSoundOffline(id, params, seconds);
      },
      cue(c) {
        self.fanOut(c, self.world.fox.x, self.now());
      },
      get renderer() {
        return self.renderer;
      },
      onStep(fn) {
        self.stepTap = fn;
      },
      announceQueue() {
        return self.feedback.announceQueue();
      },
      advance(seconds, opts) {
        return self.advance(seconds, opts);
      },
    };
  }

  // ───────────────────────── lifecycle ─────────────────────────

  private newWorld(): World {
    return new World({ seed: this.url.seed ?? randomSeed(), completedObjectives: completedObjectives(this.progress), feel: this.feelOn });
  }

  /** Listen to window events and start the rAF loop. */
  start(): void {
    const on = <K extends keyof WindowEventMap>(type: K, fn: (e: WindowEventMap[K]) => void): void => {
      window.addEventListener(type, fn);
      this.cleanup.push(() => window.removeEventListener(type, fn));
    };
    on('keydown', this.onKeyDown);
    on('keyup', (e) => this.input.keyUp(e.code));
    // Any touch anywhere (e.g. tapping Play) switches prompts and shows the touch controls.
    on('pointerdown', (e) => {
      this.unlockAudio();
      if (e.pointerType === 'mouse') return;
      this.markTouch();
      this.input.setMode('touch');
    });
    // ui.click for menu buttons, checkboxes and radios (controls with their own sound opt out).
    on('click', (e) => {
      const el = e.target instanceof Element ? e.target.closest('button, input[type="checkbox"], input[type="radio"]') : null;
      if (el && !el.closest('[data-sound="own"]')) this.audio?.play('uiClick');
    });
    on('blur', () => this.autoPause());
    on('resize', () => this.checkRotate());
    on('orientationchange', () => this.checkRotate());
    const onVis = (): void => {
      const hidden = document.visibilityState === 'hidden';
      if (hidden) {
        this.autoPause();
        this.haptics?.stop();
      }
      this.audio?.setHidden(hidden);
    };
    document.addEventListener('visibilitychange', onVis);
    this.cleanup.push(() => document.removeEventListener('visibilitychange', onVis));
    if (this.mql) {
      const onMq = (): void => this.applyFlags();
      this.mql.addEventListener?.('change', onMq);
      this.cleanup.push(() => this.mql?.removeEventListener?.('change', onMq));
    }
    this.checkRotate();
    this.raf = requestAnimationFrame(this.frame);
  }

  destroy(): void {
    this.destroyed = true;
    cancelAnimationFrame(this.raf);
    for (const fn of this.cleanup) fn();
    this.renderer?.destroy();
    this.renderer = null;
    this.audio?.dispose();
    this.haptics?.stop();
    clearTimeout(this.lostTimer);
    clearTimeout(this.restoredTimer);
  }

  attachStage(el: HTMLElement): void {
    this.host = el;
    void this.initRenderer();
  }

  private readonly rendererCallbacks: RendererCallbacks = {
    onFallbackRequest: () => {
      // Auto on Low is still too slow: 2D from the next run, told once at its start.
      this.slowFallbackPrev = { view: this.settings.view };
      this.sessionFallback = true;
      this.settings.view = '2d';
      saveSettings(this.storage, this.settings);
      this.store[1]('view', '2d');
      this.swapPending = true;
      this.queueNotice('fallbackSlow');
    },
    onContextLost: () => {
      const [, set] = this.store;
      this.autoPause();
      clearTimeout(this.restoredTimer);
      clearTimeout(this.lostTimer);
      // A second loss in one session goes straight to the 2D offer: no loop of retries.
      if (++this.contextLosses > 1) {
        set('viewLost', 'final');
        return;
      }
      set('viewLost', 'lost');
      this.store[1]('announcement', (a) => ({ id: a.id + 1, text: t('view.lost.sr') }));
      clearTimeout(this.lostTimer);
      this.lostTimer = setTimeout(() => {
        if (this.store[0].viewLost === 'lost') set('viewLost', 'final');
      }, LOST_FINAL_MS);
    },
    onContextRestored: () => {
      const [, set] = this.store;
      clearTimeout(this.lostTimer);
      if (this.store[0].viewLost === 'final') return;
      set('viewLost', 'restored');
      this.store[1]('announcement', (a) => ({ id: a.id + 1, text: t('view.restored.sr') }));
      clearTimeout(this.restoredTimer);
      this.restoredTimer = setTimeout(() => {
        if (this.store[0].viewLost === 'restored') set('viewLost', null);
      }, RESTORED_SHOW_MS);
    },
    onTierChange: (tier) => this.store[1]('autoTier', tier),
  };

  private async initRenderer(): Promise<void> {
    if (!this.host || !this.createRenderer) return;
    const [, set] = this.store;
    const seq = ++this.loadSeq;
    this.swapPending = false;
    this.slowFallbackPrev = null;
    this.loadingRenderer = true;
    const f = this.createRenderer;
    const choice: RendererChoice = this.forced2d
      ? { kind: '2d', notice: null, autoFallback: false }
      : f.choose(this.settings.view, this.sessionFallback, this.viewChosen);
    let showT: ReturnType<typeof setTimeout> | undefined;
    let slowT: ReturnType<typeof setTimeout> | undefined;
    if (choice.kind === '3d') {
      showT = setTimeout(() => {
        if (seq === this.loadSeq) {
          set('loading', 'loading');
          this.store[1]('announcement', (a) => ({ id: a.id + 1, text: t('loading.view3d.sr') }));
        }
      }, LOADING_SHOW_MS);
      slowT = setTimeout(() => seq === this.loadSeq && set('loading', 'slow'), LOADING_SLOW_MS);
    }
    try {
      const rm = effectiveReducedMotion(this.settings, this.mql?.matches ?? false);
      const { renderer: r, notice } = await f.load(this.host, choice.kind, {
        quality: this.settings.quality,
        flags: { reducedMotion: rm, reducedFlash: this.settings.reducedFlash },
        autoFallback: choice.autoFallback,
        callbacks: this.rendererCallbacks,
      });
      if (this.destroyed || seq !== this.loadSeq) {
        r.destroy();
        return;
      }
      this.loadingRenderer = false;
      this.renderer = r;
      // The sim was held while no view was up: restart the frame clock so it doesn't catch up.
      this.lastT = -1;
      this.acc = 0;
      this.applyFlags();
      r.resetRun(this.world);
      const wasLoading = this.store[0].loading !== 'none';
      batch(() => {
        set('error', null);
        set('loading', 'none');
        set('rendererKind', r.kind);
        set('autoTier', r.debugInfo.tier ?? null);
      });
      if (wasLoading) this.store[1]('announcement', (a) => ({ id: a.id + 1, text: t('loading.done.sr') }));
      const why = choice.notice ?? notice;
      if (why) {
        if (notice) this.sessionFallback = true;
        this.queueNotice(why);
      }
      if (this.playQueued) {
        this.playQueued = false;
        set('playPending', false);
        this.play();
      }
    } catch (err) {
      console.error(err);
      if (seq === this.loadSeq) {
        this.loadingRenderer = false;
        this.playQueued = false;
        batch(() => {
          set('playPending', false);
          set('loading', 'none');
          set('error', 'webgl');
        });
      }
    } finally {
      clearTimeout(showT);
      clearTimeout(slowT);
    }
  }

  /** Tear down the current renderer and start the one the settings now call for. */
  private swapRenderer(): void {
    this.renderer?.destroy();
    this.renderer = null;
    this.store[1]('rendererKind', null);
    void this.initRenderer();
  }

  /** A fallback notice shows once per install, at the start of the next run. */
  private queueNotice(kind: 'fallback2d' | 'fallbackSlow'): void {
    if (this.storage.get(NOTICES_KEY)?.includes(kind)) return;
    this.pendingNotice = kind;
  }

  private showPendingNotice(): void {
    const kind = this.pendingNotice;
    if (!kind) return;
    this.pendingNotice = null;
    const prev = this.storage.get(NOTICES_KEY) ?? '';
    this.storage.set(NOTICES_KEY, prev ? `${prev},${kind}` : kind);
    const now = this.now();
    if (kind === 'fallback2d') this.feedback.notice(t('notice.fallback2d'), t('notice.fallback2d.sr'), now);
    else this.feedback.notice(t('notice.fallbackSlow'), t('notice.fallbackSlow.sr'), now);
  }

  retryRenderer(): void {
    void this.initRenderer();
  }

  private applyFlags(): void {
    const [, set] = this.store;
    const rm = effectiveReducedMotion(this.settings, this.mql?.matches ?? false);
    set('reducedMotion', rm);
    set('reducedFlash', this.settings.reducedFlash);
    this.renderer?.setFlags({ reducedMotion: rm, reducedFlash: this.settings.reducedFlash });
  }

  // ───────────────────────── input ─────────────────────────

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    this.unlockAudio();
    if (e.code === 'KeyM' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      if (!e.repeat) this.toggleSound();
      return;
    }
    // The title consumes its own start key (preventDefault); don't also feed it to the run it just started.
    if (e.defaultPrevented) return;
    const screen = this.store[0].screen;
    if (screen === 'playing' && !this.store[0].rotate) {
      if (isPauseKey(e.code)) {
        if (!e.repeat) {
          e.preventDefault();
          this.pause();
        }
        return;
      }
      if (this.input.keyDown(e.code, e.repeat)) e.preventDefault();
      return;
    }
    // Outside play, still track held keys (the run-over lockout needs them) but never act on them.
    if (isGameKey(e.code)) this.input.keyDown(e.code, e.repeat);
  };

  /** Every user gesture: create the AudioContext the first time (never before), resume it after. */
  private unlockAudio(): void {
    const a = this.audio;
    if (!a || a.unavailable) return;
    a.unlock();
    if (a.unavailable) this.store[1]('soundUnavailable', true);
  }

  /** M key: works on every screen. A toast while playing; elsewhere only the announcement. */
  private toggleSound(): void {
    const on = !this.settings.sound;
    this.applySound(on);
    saveSettings(this.storage, this.settings);
    const unavailable = this.audio?.unavailable ?? false;
    const state = on && unavailable ? 'unavailable' : on ? 'on' : 'off';
    if (this.store[0].screen === 'playing') this.feedback.sound(state, this.now());
    else {
      const sr = state === 'on' ? t('toast.soundOn.sr') : state === 'off' ? t('toast.soundOff.sr') : t('toast.soundUnavailable');
      this.store[1]('announcement', (a) => ({ id: a.id + 1, text: sr }));
    }
  }

  private applySound(on: boolean): void {
    this.settings.sound = on;
    this.store[1]('sound', on);
    const a = this.audio;
    if (!a) return;
    if (on) a.setEnabled(true);
    a.play(on ? 'uiToggleOn' : 'uiToggleOff');
    if (!on) a.setEnabled(false);
  }

  private volumes(): AudioVolumes {
    const s = this.settings;
    return { master: s.volMaster, effects: s.volEffects, ambience: s.volAmbience, music: s.volMusic };
  }

  heldKeys(): ReadonlySet<string> {
    return this.input.heldKeys();
  }

  touchBrake(pointerId: number, down: boolean): void {
    this.input.brakePointer(pointerId, down);
  }

  touchPress(button: 'dash' | 'ember'): void {
    if (this.store[0].screen !== 'playing') return;
    this.input.press(button, 'touch');
  }

  stagePointer(pointerId: number, down: boolean, mode: InputMode): void {
    if (down) {
      if (this.store[0].screen !== 'playing') return;
      this.input.jumpPointerDown(pointerId, mode);
    } else this.input.jumpPointerUp(pointerId);
  }

  markTouch(): void {
    const [state, set] = this.store;
    if (!state.touch) set('touch', true);
    this.checkRotate();
  }

  private checkRotate(): void {
    const [state, set] = this.store;
    const portrait = window.innerWidth < window.innerHeight;
    const rotate = (state.touch || (this.coarse?.matches ?? false)) && portrait;
    if (rotate !== state.rotate) set('rotate', rotate);
    if (rotate && state.screen === 'playing') this.input.clear();
  }

  // ───────────────────────── actions ─────────────────────────

  play(): void {
    const [, set] = this.store;
    if (this.playQueued) return;
    if (this.swapPending) this.swapRenderer();
    if (!this.renderer && this.loadingRenderer) {
      // Never run the sim with nothing on screen: start as soon as the view is ready.
      this.playQueued = true;
      set('playPending', true);
      return;
    }
    if (this.world.steps > 0 || this.world.over) {
      this.world = this.newWorld();
      this.autopilot = null;
    }
    this.acc = 0;
    this.overAtMs = -1;
    this.overHandled = false;
    this.jumped = false;
    this.dashed = false;
    this.firstTramplerJoinT = null;
    this.parentFetched = false;
    this.input.clear();
    this.feedback.reset();
    this.hints.clear();
    this.feel.reset(this.world.fox);
    this.fireWatch.reset();
    this.footsteps.reset();
    this.followerSteps.reset();
    this.frameEvents.length = 0;
    this.cueCounts = {};
    this.audio?.setPaused(false);
    this.audio?.startRun();
    this.renderer?.resetRun(this.world);
    this.showPendingNotice();
    this.hud = { ...this.store[0].hud, ...this.readHud(), staminaPulse: 0, scorePop: null };
    batch(() => {
      set('hud', this.hud);
      set({ screen: 'playing', autoPaused: false, titleSettingsOpen: false, runOver: null, hint: null });
    });
  }

  pause(): void {
    this.doPause(false);
  }

  private autoPause(): void {
    this.input.clear();
    this.doPause(true);
  }

  private doPause(auto: boolean): void {
    const [state, set] = this.store;
    if (state.screen !== 'playing' || this.world.over) return;
    this.input.clear();
    // The throttled HUD fields can lag the sim by up to 50 ms; freeze them on the paused state.
    this.store[1]('hud', this.readHud());
    this.pushSnapshot();
    this.audio?.setPaused(true);
    if (!auto) this.audio?.play('uiPause');
    this.haptics?.stop();
    set({ screen: 'paused', autoPaused: auto });
  }

  resume(): void {
    const [state, set] = this.store;
    if (state.screen !== 'paused') return;
    this.input.clear();
    this.lastT = -1;
    this.audio?.setPaused(false);
    set({ screen: 'playing', autoPaused: false });
  }

  restart(): void {
    this.world = this.newWorld();
    this.autopilot = null;
    this.play();
  }

  runAgain(): void {
    this.restart();
  }

  quitToTitle(): void {
    const [, set] = this.store;
    this.world = this.newWorld();
    this.autopilot = null;
    // A pending renderer swap applies on reaching the title (a run boundary).
    if (this.swapPending) this.swapRenderer();
    else this.renderer?.resetRun(this.world);
    this.input.clear();
    this.feedback.reset();
    this.hints.clear();
    this.audio?.setPaused(false);
    this.audio?.quit();
    this.haptics?.stop();
    set({
      screen: 'title',
      autoPaused: false,
      runOver: null,
      hint: null,
      bestScore: this.progress.bestScore,
      bestDistance: this.progress.bestDistance,
    });
  }

  openTitleSettings(open: boolean): void {
    this.store[1]('titleSettingsOpen', open);
  }

  private saveSettingsNow(): void {
    saveSettings(this.storage, this.settings);
    this.store[1]('settingsNote', this.storage.available ? COPY['settings.saved'] : COPY['settings.savedSession']);
  }

  setReducedMotion(v: boolean): void {
    this.settings.reducedMotion = v;
    this.store[1]('reducedMotionSetting', v);
    this.saveSettingsNow();
    this.applyFlags();
  }

  setReducedFlash(v: boolean): void {
    this.settings.reducedFlash = v;
    this.saveSettingsNow();
    this.applyFlags();
  }

  setQuality(q: QualitySetting): void {
    this.settings.quality = q;
    const prev = this.slowFallbackPrev;
    if (q !== 'auto' && prev) {
      // A manual level pins the 3D view: cancel the not-yet-applied slow-device fallback.
      this.slowFallbackPrev = null;
      this.settings.view = prev.view;
      this.sessionFallback = false;
      this.swapPending = false;
      if (this.pendingNotice === 'fallbackSlow') this.pendingNotice = null;
      this.store[1]('view', prev.view);
    }
    this.store[1]('quality', q);
    this.saveSettingsNow();
    this.renderer?.setQuality?.(q);
    const tier = this.renderer?.debugInfo.tier;
    if (tier) this.store[1]('autoTier', tier);
  }

  /** The View setting swaps renderers between runs (straight away on the title screen). */
  setView(v: RendererKind): void {
    this.settings.view = v;
    this.viewChosen = true;
    if (v === '3d') this.sessionFallback = false;
    this.store[1]('view', v);
    this.saveSettingsNow();
    const want = this.createRenderer?.choose(v, this.sessionFallback, true).kind ?? v;
    this.swapPending = want !== (this.renderer?.kind ?? this.store[0].rendererKind);
    if (this.swapPending && this.store[0].screen === 'title') this.swapRenderer();
    else if (this.swapPending) this.store[1]('announcement', (a) => ({ id: a.id + 1, text: t('settings.view.next.sr') }));
  }

  setSound(on: boolean): void {
    this.applySound(on);
    this.saveSettingsNow();
  }

  setVolume(kind: VolumeKind, v: number, commit: boolean): void {
    const value = Math.max(0, Math.min(100, Math.round(v)));
    const key = VOLUME_KEYS[kind];
    this.settings[key] = value;
    this.store[1](key, value);
    this.audio?.setVolumes(this.volumes());
    if (!commit) return;
    this.saveSettingsNow();
    if (this.settings.sound) this.audio?.preview(kind, value);
  }

  volumeTick(kind: VolumeKind, v: number): void {
    if (this.settings.sound) this.audio?.preview(kind, v);
  }

  setVibration(on: boolean): void {
    this.settings.vibration = on;
    this.store[1]('vibration', on);
    if (this.haptics) {
      this.haptics.enabled = on;
      if (on) this.haptics.sample();
    }
    this.saveSettingsNow();
  }

  continueIn2d(): void {
    clearTimeout(this.lostTimer);
    this.settings.view = '2d';
    this.viewChosen = true;
    this.sessionFallback = true;
    saveSettings(this.storage, this.settings);
    batch(() => {
      this.store[1]('view', '2d');
      this.store[1]('viewLost', null);
    });
    this.swapRenderer();
  }

  // ───────────────────────── frame loop ─────────────────────────

  private readonly frame = (t: number): void => {
    if (this.destroyed) return;
    this.raf = requestAnimationFrame(this.frame);
    try {
      this.tick(t + this.clockSkewMs);
    } catch (err) {
      console.error(err);
      cancelAnimationFrame(this.raf);
      this.store[1]('error', 'generic');
    }
  };

  /** The frame clock (ms): performance.now() plus any sim time fast-forwarded by `advance`. */
  private now(): number {
    return (typeof performance !== 'undefined' ? performance.now() : 0) + this.clockSkewMs;
  }

  /** One animation frame. Public for tests (`t` in ms, like rAF). `draw` false: everything but the render. */
  tick(t: number, draw = true): void {
    // Real frame time for frame-rate measurement; the clamp is only for the sim and animation.
    // Never negative: a rAF timestamp can predate the clock an `advance` call moved lastT to.
    const frameMs = this.lastT < 0 ? 0 : Math.max(0, t - this.lastT);
    const dt = Math.min(0.25, frameMs / 1000);
    this.lastT = t;
    const [state] = this.store;
    const screen = state.screen;
    // Never step the sim while no view is up (a renderer load or swap is in flight): events
    // like refugeBanked would reach no renderer and the player would be playing blind.
    const viewReady = this.renderer !== null || !this.createRenderer;
    const running = screen === 'playing' && !state.rotate && viewReady;
    const w = this.world;

    let steps = 0;
    const catchup = this.url.catchup === true;
    const maxSteps = catchup ? SIM.CATCHUP_MAX_STEPS_PER_FRAME : SIM.MAX_STEPS_PER_FRAME;
    // With catch-up, presentation (camera easing, nearness smoothing, fades) advances by the same
    // real frame time as the sim, so it doesn't fall behind at CI frame rates. Its springs sub-step.
    const frameDt = catchup ? Math.min(SIM.CATCHUP_MAX_FRAME_S, frameMs / 1000) : dt;
    if (running && !w.over) {
      this.acc += frameDt;
      // Re-check the screen each step: a pause raised during a step (e.g. from onStep) stops the frame there.
      while (this.acc >= SIM.DT && steps < maxSteps && !w.over && !this.advanceHit && this.store[0].screen === 'playing') {
        const inp = this.autopilot ? this.autopilot.next(w) : this.input.sample();
        if (inp.jumpPressed) this.jumped = true;
        w.step(inp);
        this.stepTap?.(w);
        this.fireWatch.spots(w);
        this.fireWatch.step(w, SIM.DT);
        if (w.fox.dashT > 0) this.dashed = true;
        this.acc -= SIM.DT;
        steps++;
        this.dispatch(w.drainEvents(), t);
        if (this.advanceUntil?.(w)) this.advanceHit = true;
      }
      if (steps >= maxSteps && this.acc >= SIM.DT) this.acc = 0;
    } else {
      this.input.discardEdges();
    }
    this.updateFeel(steps * SIM.DT, t, frameDt);
    if (w.over && !this.overHandled) this.onRunOver(t);
    if (this.overHandled && screen === 'playing' && this.overAtMs >= 0 && t - this.overAtMs >= UI.RUN_OVER_DELAY_MS) {
      this.store[1]('screen', 'runOver');
    }

    if (screen === 'playing' || screen === 'paused') this.updateHud(t, screen === 'playing');
    this.feedback.update(t);

    if (this.renderer && draw) {
      this.renderer.setTouchLayout(state.touch);
      let mode: RenderMode = 'title';
      if (screen === 'paused' || (screen === 'playing' && state.rotate)) mode = 'paused';
      else if (screen === 'playing') mode = w.over ? 'over' : 'play';
      else if (screen === 'runOver') mode = 'over';
      const alpha = mode === 'play' ? Math.min(1, this.acc / SIM.DT) : 1;
      try {
        const animDt = catchup ? frameDt : Math.min(RENDER.MAX_ANIM_DT, frameDt);
        this.renderer.render(w, mode, alpha, mode === 'title' || mode === 'over' || mode === 'play' ? animDt : 0, frameMs);
      } catch (err) {
        if (!this.recoverFromRenderFailure(err)) throw err;
      }
    }

    this.frames++;
    if (this.url.debug && t - this.lastDebugMs >= 250) {
      this.fps = this.lastDebugMs > 0 ? Math.round((this.frames * 1000) / (t - this.lastDebugMs)) : 0;
      this.frames = 0;
      this.lastDebugMs = t;
      this.store[1]('debug', this.debugText());
    }
  }

  /** See `EmberDebugHook.advance`. Chunks match a catch-up frame, so the frame body sees nothing new. */
  advance(seconds: number, opts: AdvanceOptions = {}): AdvanceResult {
    const target = Math.max(0, Math.round(seconds / SIM.DT));
    const chunk = this.url.catchup ? SIM.CATCHUP_MAX_STEPS_PER_FRAME : SIM.MAX_STEPS_PER_FRAME;
    const start = this.world.steps;
    if (this.lastT < 0) this.lastT = this.now();
    this.advanceUntil = opts.until ?? null;
    this.advanceHit = false;
    let reason: AdvanceResult['reason'];
    try {
      for (;;) {
        const w = this.world;
        const [state] = this.store;
        const done = w.steps - start;
        if (this.advanceHit) reason = 'until';
        else if (w.over) reason = 'over';
        else if (done >= target) reason = 'time';
        else if (state.screen === 'paused') reason = 'paused';
        else if (state.screen !== 'playing' || state.rotate || (this.renderer === null && this.createRenderer)) reason = 'notRunning';
        else {
          const ms = Math.min(chunk, target - done) * SIM.DT * 1000;
          this.clockSkewMs += ms;
          // A hair over, so float rounding in the accumulator never drops the chunk's last step.
          this.acc = 1e-9;
          this.tick(this.lastT + ms, false);
          continue;
        }
        break;
      }
    } finally {
      this.advanceUntil = null;
      this.advanceHit = false;
      // Sim time left over in a chunk that stopped early is dropped: the next frame starts from this step.
      this.acc = 0;
    }
    if (opts.pause && (reason === 'time' || reason === 'until')) this.pause();
    return { steps: this.world.steps - start, reason };
  }

  /**
   * A 3D frame threw (e.g. a driver rejects a shader on the first draw): drop the 3D view,
   * start 2D for the rest of the session and tell the player, instead of the error screen.
   * The run carries on; the sim is held until the 2D view is up. 2D failures still throw.
   */
  private recoverFromRenderFailure(err: unknown): boolean {
    const r = this.renderer;
    if (!r || r.kind !== '3d' || !this.createRenderer || this.forced2d) return false;
    console.warn('The 3D view failed while drawing; switching to the 2D view:', err);
    this.renderer = null;
    try {
      r.destroy();
    } catch (e) {
      console.warn(e);
    }
    this.forced2d = true;
    this.sessionFallback = true;
    this.swapPending = false;
    this.slowFallbackPrev = null;
    this.store[1]('rendererKind', null);
    this.queueNotice('fallback2d');
    // Mid-run (or paused) the player should hear it now, not at the next run.
    const screen = this.store[0].screen;
    if (screen === 'playing' || screen === 'paused') this.showPendingNotice();
    void this.initRenderer();
    return true;
  }

  /** Derive this frame's feel cues and fan them out to the renderer, audio and haptics. */
  /** `frameDt` is the real (capped) frame time, used while the sim isn't stepping (paused timers). */
  private updateFeel(simDt: number, nowMs: number, frameDt: number): void {
    const w = this.world;
    const frame = this.feel.update(w, this.frameEvents, simDt);
    this.frameEvents.length = 0;
    const cues = frame.cues;
    this.fireWatch.flush(cues);
    const foxX = w.fox.x;
    for (const c of cues) this.fanOut(c, foxX, nowMs);
    if (this.feelOn) this.renderer?.feelLevels?.(frame.speed);
    const a = this.audio;
    if (!a) return;
    const screen = this.store[0].screen;
    const live = screen === 'playing' && simDt > 0;
    if (live) {
      const step = this.footsteps.update(w.fox.vx, w.fox.grounded, simDt);
      const surface = surfaceAt(w, foxX);
      if (step !== 0) a.play('step', { surface, front: step === 2, db: stepDb(w.fox.vx) }, foxPan());
      this.playFollowerSteps(simDt);
      this.fillScene(surface, frame.speed, frame.heatHigh);
      updateScene(this.sceneIn, this.scene);
    }
    a.update(live || screen === 'paused' ? this.scene : null, simDt > 0 ? simDt : frameDt);
  }

  /** S2: per-species follower footfalls and the deer brush rustle, panned to each animal. */
  private playFollowerSteps(dt: number): void {
    const a = this.audio;
    if (!a) return;
    const w = this.world;
    const ins = this.followerStepIn;
    ins.length = 0;
    for (const r of w.followers.rabbits) {
      if (r.state !== 'following' && r.state !== 'committed') continue;
      const col = Math.floor(r.x);
      ins.push({ id: r.id, kind: r.kind, x: r.x, vx: r.vx, moving: Math.abs(r.x - r.prevX) > 1e-4, trampled: SPECIES[r.kind].trample !== null && w.fire.isTrampled(col) });
    }
    this.followerSteps.update(ins, w.fox.x, dt, this.followerStepOut);
    for (const o of this.followerStepOut) a.play(o.id, { surface: surfaceAt(w, o.x), db: o.db }, worldPan(o.x, w.fox.x));
  }

  private fanOut(c: FeelCue, foxX: number, nowMs: number): void {
    this.cueCounts[c.type] = (this.cueCounts[c.type] ?? 0) + 1;
    if (c.type === 'fireStopped' && c.first) this.feedback.fireStopped(c.saved, nowMs);
    else if (c.type === 'sparksJumped' && c.first) this.feedback.sparksJumped(nowMs);
    if (!this.feelOn && !STORY_CUES.has(c.type)) return;
    this.renderer?.cue?.(c);
    this.haptics?.cue(c, true);
    const a = this.audio;
    if (!a) return;
    const out = this.stingers;
    out.length = 0;
    stingersFor(c, foxX, out);
    for (const s of out) a.play(s.id, s.params, s.x === null ? foxPan() : worldPan(s.x, foxX), s.delay);
  }

  private fillScene(surface: SceneInput['surface'], speed: number, heatHigh: boolean): void {
    const w = this.world;
    const f = w.fox;
    const i = this.sceneIn;
    const front = w.frontX;
    let waterX: number | null = null;
    let best = Infinity;
    for (const r of w.refuges) {
      const cx = (r.def.x0 + r.def.x1) / 2;
      const d = Math.abs(cx - f.x);
      if (d < best) {
        best = d;
        waterX = cx;
      }
    }
    const carried = w.embers.carried;
    i.foxX = f.x;
    i.foxVx = f.vx;
    i.grounded = f.grounded;
    i.inWater = f.inWater;
    i.surface = surface;
    i.fireGap = f.x - front;
    i.exposure = f.exposure;
    i.wind = w.wind;
    i.windSwell = windSwell(windTrend(w.weather));
    i.waterX = waterX;
    i.carrying = carried !== null;
    i.emberLife = carried ? carried.life : 0;
    i.heatHigh = heatHigh;
    i.heat = f.heat;
    i.speed = speed;
  }

  private dispatch(events: readonly GameEvent[], nowMs: number): void {
    for (const e of events) {
      this.frameEvents.push(e);
      this.renderer?.onEvent(e, this.world);
      this.feedback.handle(e, nowMs);
      switch (e.type) {
        case 'objectiveComplete':
          completeObjective(this.storage, this.progress, e.id);
          this.store[1]('objectives', e.id, true);
          break;
        case 'lowStamina':
          this.hud.staminaPulse++;
          this.store[1]('hud', 'staminaPulse', this.hud.staminaPulse);
          break;
        case 'refugeBanked':
          this.store[1]('hud', 'scorePop', { id: ++this.scorePopId, points: e.points });
          break;
        case 'closeCall':
          this.store[1]('hud', 'scorePop', { id: ++this.scorePopId, points: e.points });
          break;
        case 'followerJoined':
          if (SPECIES[e.species].trample !== null && this.firstTramplerJoinT === null) this.firstTramplerJoinT = this.world.time;
          break;
        case 'owletRescuedByParent':
          this.parentFetched = true;
          break;
        default:
          break;
      }
    }
  }

  private onRunOver(nowMs: number): void {
    const stats = this.world.over;
    if (!stats) return;
    this.overHandled = true;
    this.overAtMs = nowMs;
    this.audio?.runOver();
    const { newBest } = recordRunOver(this.storage, this.progress, stats);
    this.feedback.announceRunOver(stats, newBest);
    this.hints.clear();
    const [, set] = this.store;
    const objectives = { ...this.store[0].objectives };
    for (const id of stats.objectivesCompleted) objectives[id] = true;
    batch(() => {
      set('hint', null);
      set({
        runOver: { stats, newBest },
        bestScore: this.progress.bestScore,
        bestDistance: this.progress.bestDistance,
        objectives,
        firstLaunch: false,
      });
    });
  }

  private readHud(): Partial<HudState> {
    const f = this.world.fox;
    const c = this.world.embers.carried;
    return {
      heat: f.heat,
      stamina: f.stamina,
      emberLife: c ? c.life : 0,
      carrying: c !== null,
      soaked: f.soakT > 0,
      soakT: f.soakT,
    };
  }

  private updateHud(nowMs: number, live: boolean): void {
    const [, set] = this.store;
    const quick = this.readHud();
    set('hud', quick);
    if (!live || nowMs - this.lastStoreMs < 1000 / UI.STORE_HZ) return;
    this.lastStoreMs = nowMs;
    const w = this.world;
    const s = this.pushSnapshot();
    if (w.over) return;
    const hint = this.hints.update(this.hintContext(s.nearestRefugeAhead, s.carryingEmber, s.following), nowMs);
    const cur = this.store[0].hint;
    if ((hint?.id ?? null) !== (cur?.id ?? null)) set('hint', hint);
  }

  /** Push the throttled (20 Hz) HUD fields from a fresh snapshot. */
  private pushSnapshot(): Snapshot {
    const s = this.world.snapshot();
    this.store[1]('hud', {
      distance: s.distance,
      score: s.score,
      smoky: s.smoky,
      following: s.following,
      followingBy: s.animals.line,
      carriedBy: s.animals.carried,
      callerBehind: nearestCaller(s.animals),
      saved: s.saved,
      wind: s.wind,
      windTrend: s.windTrend,
      // While the wild front is held at a gap, measure to it: the backburn flames beyond are the fox's own fire.
      fireGap: this.fireWatch.held ? this.world.fox.x - this.fireWatch.heldX : s.fireGap,
      fireHeld: this.fireWatch.held,
      nextRefuge: s.nearestRefugeAhead?.dist ?? null,
      nextRefugeKind: s.nearestRefugeAhead?.kind ?? null,
    });
    return s;
  }

  private hintContext(ahead: Snapshot['nearestRefugeAhead'], carrying: boolean, following: number): HintContext {
    const refugeAhead = ahead?.dist ?? null;
    const w = this.world;
    const fx = w.fox.x;
    let idleAhead: number | null = null;
    let inDanger = false;
    for (const r of w.followers.rabbits) {
      if (r.state === 'idle' && r.x > fx) {
        const d = r.x - fx;
        if (idleAhead === null || d < idleAhead) idleAhead = d;
      } else if ((r.state === 'following' || r.state === 'committed') && r.scareT > 0.15) inDanger = true;
    }
    let driftAhead: number | null = null;
    for (const d of w.embers.drifts) {
      const dist = d.x - fx;
      if (dist > -2 && (driftAhead === null || dist < driftAhead)) driftAhead = Math.max(0, dist);
    }
    let sheltering = false;
    let shelteringKind: RefugeKind | null = null;
    let banked = false;
    for (const r of w.refuges) {
      if (r.state === 'sheltering' && r.count > 0) {
        sheltering = true;
        shelteringKind = r.def.kind;
      } else if (r.state === 'banked') banked = true;
    }
    const meadowId = w.meadows.activeId;
    const meadow = meadowId === null ? undefined : w.refuges.get(meadowId);
    return {
      runTime: w.time,
      mode: this.input.mode,
      jumped: this.jumped,
      dashed: this.dashed,
      following,
      idleRabbitAhead: idleAhead,
      driftAhead,
      carrying,
      refugeAhead,
      refugeAheadKind: ahead?.kind ?? null,
      sheltering,
      shelteringKind,
      readyKind: meadow?.state === 'idle' ? meadow.def.kind : null,
      bankedThisRun: banked,
      windPhase: windTrend(w.weather)?.phase ?? null,
      followerInDanger: inDanger,
      ...this.speciesHintContext(),
    };
  }

  /** M4 T1: follower facts for hints (PM §5), from the species table flags. */
  private speciesHintContext(): Pick<HintContext, 'callerBehind' | 'carried' | 'carryRoom' | 'tramplerNear' | 'tramplerFollowingS' | 'parentFetched'> {
    return {
      ...speciesHintFacts(summarize(this.world.followers, this.world.fox.x)),
      tramplerFollowingS: this.firstTramplerJoinT === null ? null : this.world.time - this.firstTramplerJoinT,
      parentFetched: this.parentFetched,
    };
  }

  private debugText(): string {
    const w = this.world;
    const s = w.snapshot();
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
      this.renderer ? `zoom ${this.renderer.debugInfo.zoom.toFixed(2)} inset ${this.renderer.debugInfo.inset} particles ${this.renderer.debugInfo.particles}` : '',
    ].join('\n');
  }

  /** Test/debug hook. */
  get currentWorld(): World {
    return this.world;
  }
}

