import { batch } from 'solid-js';
import { SIM, UI } from '../config';
import { COPY } from '../copy';
import type { Renderer, RenderMode } from '../render/Renderer';
import type { GameEvent, Snapshot } from '../sim/types';
import { World } from '../sim/world';
import type { AppStore, GameActions, HudState } from '../ui/store';
import { Feedback } from './feedback';
import { Hints, type HintContext } from './hints';
import { Autopilot, type AutopilotPlan } from './autopilot';
import { InputController, isGameKey, isPauseKey, type InputMode } from './input';
import { completedObjectives, completeObjective, loadProgress, markHintSeen, recordRunOver, type Progress } from './progress';
import { effectiveReducedMotion, loadSettings, osPrefersReducedMotion, saveSettings, type Settings } from './settings';
import { SafeStorage } from './storage';

export interface UrlOptions {
  /** Fixed seed from `?seed=`, or null for a fresh random seed every run. */
  seed: number | null;
  debug: boolean;
}

/** Parse `?seed=` (coerced to uint32; NaN → random) and `?debug=1`. */
export function parseUrlOptions(search: string): UrlOptions {
  const p = new URLSearchParams(search);
  const raw = p.get('seed');
  let seed: number | null = null;
  if (raw !== null && raw.trim() !== '') {
    const v = Number(raw);
    if (Number.isFinite(v)) seed = v >>> 0;
  }
  return { seed, debug: p.get('debug') === '1' };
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

type RendererFactory = (host: HTMLElement) => Promise<Renderer>;

/** `window.__ember`, installed only with `?debug=1` (visual checks / scripted play). */
export interface EmberDebugHook {
  readonly world: World;
  /** Start a deterministic scripted run (or null to hand control back). Cleared on restart. */
  autopilot(plan: AutopilotPlan | null): void;
  readonly phase: string | null;
  info(): { zoom: number; inset: number; particles: number; fps: number } | null;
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
  private renderer: Renderer | null = null;
  private autopilot: Autopilot | null = null;
  private host: HTMLElement | null = null;
  private world: World;
  private raf = 0;
  private lastT = -1;
  private acc = 0;
  private overAtMs = -1;
  private overHandled = false;
  private lastStoreMs = 0;
  private lastDebugMs = 0;
  private frames = 0;
  private fps = 0;
  private jumped = false;
  private dashed = false;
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
    const [, set] = store;
    this.mql = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    this.coarse = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(pointer: coarse)') : null;
    this.feedback = new Feedback({
      toasts: (list) => set('toasts', list),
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
    };
  }

  // ───────────────────────── lifecycle ─────────────────────────

  private newWorld(): World {
    return new World({ seed: this.url.seed ?? randomSeed(), completedObjectives: completedObjectives(this.progress) });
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
      if (e.pointerType === 'mouse') return;
      this.markTouch();
      this.input.setMode('touch');
    });
    on('blur', () => this.autoPause());
    on('resize', () => this.checkRotate());
    on('orientationchange', () => this.checkRotate());
    const onVis = (): void => {
      if (document.visibilityState === 'hidden') this.autoPause();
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
  }

  attachStage(el: HTMLElement): void {
    this.host = el;
    void this.initRenderer();
  }

  private async initRenderer(): Promise<void> {
    if (!this.host || !this.createRenderer) return;
    const [, set] = this.store;
    try {
      const r = await this.createRenderer(this.host);
      if (this.destroyed) {
        r.destroy();
        return;
      }
      this.renderer = r;
      this.applyFlags();
      r.resetRun(this.world);
      set('error', null);
    } catch (err) {
      console.error(err);
      set('error', 'webgl');
    }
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
    if (this.world.steps > 0 || this.world.over) {
      this.world = this.newWorld();
      this.autopilot = null;
    }
    this.acc = 0;
    this.overAtMs = -1;
    this.overHandled = false;
    this.jumped = false;
    this.dashed = false;
    this.input.clear();
    this.feedback.reset();
    this.hints.clear();
    this.renderer?.resetRun(this.world);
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
    set({ screen: 'paused', autoPaused: auto });
  }

  resume(): void {
    const [state, set] = this.store;
    if (state.screen !== 'paused') return;
    this.input.clear();
    this.lastT = -1;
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
    this.renderer?.resetRun(this.world);
    this.input.clear();
    this.feedback.reset();
    this.hints.clear();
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

  // ───────────────────────── frame loop ─────────────────────────

  private readonly frame = (t: number): void => {
    if (this.destroyed) return;
    this.raf = requestAnimationFrame(this.frame);
    try {
      this.tick(t);
    } catch (err) {
      console.error(err);
      cancelAnimationFrame(this.raf);
      this.store[1]('error', 'generic');
    }
  };

  /** One animation frame. Public for tests (`t` in ms, like rAF). */
  tick(t: number): void {
    const dt = this.lastT < 0 ? 0 : Math.min(0.25, (t - this.lastT) / 1000);
    this.lastT = t;
    const [state] = this.store;
    const screen = state.screen;
    const running = screen === 'playing' && !state.rotate;
    const w = this.world;

    if (running && !w.over) {
      this.acc += dt;
      let steps = 0;
      while (this.acc >= SIM.DT && steps < SIM.MAX_STEPS_PER_FRAME && !w.over) {
        const inp = this.autopilot ? this.autopilot.next(w) : this.input.sample();
        if (inp.jumpPressed) this.jumped = true;
        w.step(inp);
        if (w.fox.dashT > 0) this.dashed = true;
        this.acc -= SIM.DT;
        steps++;
        this.dispatch(w.drainEvents(), t);
      }
      if (steps >= SIM.MAX_STEPS_PER_FRAME && this.acc >= SIM.DT) this.acc = 0;
    } else {
      this.input.discardEdges();
    }
    if (w.over && !this.overHandled) this.onRunOver(t);
    if (this.overHandled && screen === 'playing' && this.overAtMs >= 0 && t - this.overAtMs >= UI.RUN_OVER_DELAY_MS) {
      this.store[1]('screen', 'runOver');
    }

    if (screen === 'playing' || screen === 'paused') this.updateHud(t, screen === 'playing');
    this.feedback.update(t);

    if (this.renderer) {
      this.renderer.setTouchLayout(state.touch);
      let mode: RenderMode = 'title';
      if (screen === 'paused' || (screen === 'playing' && state.rotate)) mode = 'paused';
      else if (screen === 'playing') mode = w.over ? 'over' : 'play';
      else if (screen === 'runOver') mode = 'over';
      const alpha = mode === 'play' ? Math.min(1, this.acc / SIM.DT) : 1;
      this.renderer.render(w, mode, alpha, mode === 'title' || mode === 'over' || mode === 'play' ? dt : 0);
    }

    this.frames++;
    if (this.url.debug && t - this.lastDebugMs >= 250) {
      this.fps = this.lastDebugMs > 0 ? Math.round((this.frames * 1000) / (t - this.lastDebugMs)) : 0;
      this.frames = 0;
      this.lastDebugMs = t;
      this.store[1]('debug', this.debugText());
    }
  }

  private dispatch(events: readonly GameEvent[], nowMs: number): void {
    for (const e of events) {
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
    const hint = this.hints.update(this.hintContext(s.nearestRefugeAhead, s.emberInReach, s.carryingEmber, s.following), nowMs);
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
      saved: s.saved,
      emberInReach: s.emberInReach,
      wind: s.wind,
      fireGap: s.fireGap,
      nextRefuge: s.nearestRefugeAhead,
    });
    return s;
  }

  private hintContext(refugeAhead: number | null, emberInReach: boolean, carrying: boolean, following: number): HintContext {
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
    for (const r of w.refuges) if (r.state === 'sheltering' && r.count > 0) sheltering = true;
    return {
      runTime: w.time,
      mode: this.input.mode,
      jumped: this.jumped,
      dashed: this.dashed,
      following,
      idleRabbitAhead: idleAhead,
      driftAhead,
      emberInReach,
      carrying,
      refugeAhead,
      sheltering,
      followerInDanger: inDanger,
    };
  }

  private debugText(): string {
    const w = this.world;
    const s = w.snapshot();
    const refuges = w.refuges
      .filter((r) => r.def.x1 > w.fox.x - 60 && r.def.x0 < w.fox.x + 120)
      .map((r) => `#${r.def.id}@${r.def.x0}:${r.state}(${r.count}) exp ${r.exposure.toFixed(2)} fail ${r.failAccum.toFixed(2)}`)
      .join('\n  ');
    return [
      `fps ${this.fps}  seed ${w.seed}`,
      `fox x ${w.fox.x.toFixed(1)} heat ${w.fox.heat.toFixed(2)} stam ${w.fox.stamina.toFixed(2)}`,
      `front ${Number.isFinite(s.frontX) ? s.frontX.toFixed(0) : '—'} gap ${Number.isFinite(s.fireGap) ? s.fireGap.toFixed(1) : '—'} wind ${w.director.wind.toFixed(2)} burning ${w.fire.burningCount}`,
      `refuges\n  ${refuges || '—'}`,
      this.renderer ? `zoom ${this.renderer.debugInfo.zoom.toFixed(2)} inset ${this.renderer.debugInfo.inset} particles ${this.renderer.debugInfo.particles}` : '',
    ].join('\n');
  }

  /** Test/debug hook. */
  get currentWorld(): World {
    return this.world;
  }
}

