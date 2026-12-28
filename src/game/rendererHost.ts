import { batch } from 'solid-js';
import { SIM } from '../config/rules/engine';
import { RENDER } from '../config/look/camera';
import { t } from '../copy';
import type { LoadedRenderer, RendererChoice } from '../render/createRenderer';
import type { GameRenderer, QualitySetting, RendererCallbacks, RendererKind, RendererOptions, RenderMode } from '../render/types';
import type { World } from '../sim/world';
import type { AppStore, Screen } from '../ui/store';
import type { Feedback } from './feedback';
import type { RenderTimer } from './renderTiming';
import type { SettingsSession } from './settings';
import type { SafeStorage } from './storage';
import type { UrlOptions } from './urlOptions';
import { ViewLoss } from './viewLoss';

/** How the controller picks and starts renderers (main.tsx wires the real one; tests pass null). */
export interface RendererFactory {
  readonly webgl2: boolean;
  /** `viewChosen`: the player picked a view this session, so it outranks a `?renderer=` URL override. */
  choose(view: RendererKind | null, sessionFallback: boolean, viewChosen?: boolean): RendererChoice;
  load(host: HTMLElement, kind: RendererKind, opts: RendererOptions): Promise<LoadedRenderer>;
}

/** What the host needs from the controller: the run, the clock and the run lifecycle. */
interface HostHooks {
  world(): World;
  now(): number;
  /** A view was installed: restart the frame clock so the held sim doesn't catch up. */
  installed(): void;
  play(): void;
  autoPause(): void;
}

const NOTICES_KEY = 'emberrun.notices';
export const LOADING_SHOW_MS = 300;
export const LOADING_SLOW_MS = 4000;

/**
 * Owns the renderer: choosing and loading it (stale loads dropped by sequence number), Play pressed while loading,
 * swaps at run boundaries, the slow-device / forced-2D / render-failure fallbacks and their once-per-install
 * notices, the view and quality settings, context loss (`ViewLoss`) and the per-frame draw.
 */
export class RendererHost {
  renderer: GameRenderer | null = null;
  /** `__ember.timeRender` window (debug hook only). */
  timer: RenderTimer | null = null;
  private readonly viewLoss: ViewLoss;
  private host: HTMLElement | null = null;
  private loadSeq = 0;
  private swapPending = false;
  private sessionFallback = false;
  private viewChosen = false;
  private pendingNotice: 'fallback2d' | 'fallbackSlow' | null = null;
  /** A renderer load is in flight (initial, retry or swap). */
  private loading = false;
  /** Play was pressed before the renderer was ready: start the run once it is. */
  private playQueued = false;
  /** The 3D view failed while rendering: 2D for the rest of this session, whatever the settings or URL say. */
  private forced2d = false;
  /** View setting before a slow-device fallback, so a manual quality pick can cancel it. */
  private slowFallbackPrev: { view: RendererKind | null } | null = null;
  private destroyed = false;
  private readonly noteTimers = new Set<ReturnType<typeof setTimeout>>();

  constructor(
    private readonly store: AppStore,
    private readonly session: SettingsSession,
    private readonly storage: SafeStorage,
    private readonly feedback: Feedback,
    private readonly factory: RendererFactory | null,
    private readonly url: Pick<UrlOptions, 'debug' | 'catchup' | 'asset' | 'swaps'>,
    private readonly hooks: HostHooks,
  ) {
    this.viewLoss = new ViewLoss(store);
  }

  /** The sim may step: a view is up (or there is no factory, as in headless tests). */
  get viewReady(): boolean {
    return this.renderer !== null || !this.factory;
  }

  private readonly callbacks: RendererCallbacks = {
    onFallbackRequest: () => {
      // Auto on Low is still too slow: 2D from the next run, told once at its start.
      const settings = this.session.settings;
      this.slowFallbackPrev = { view: settings.view };
      this.sessionFallback = true;
      settings.view = '2d';
      this.session.persist();
      this.store[1]('view', '2d');
      this.swapPending = true;
      this.queueNotice('fallbackSlow');
    },
    onContextLost: () => {
      this.hooks.autoPause();
      this.viewLoss.lost();
    },
    onContextRestored: () => this.viewLoss.restored(),
    onTierChange: (tier) => this.store[1]('autoTier', tier),
  };

  attach(el: HTMLElement): void {
    this.host = el;
    void this.init();
  }

  retry(): void {
    void this.init();
  }

  private async init(): Promise<void> {
    if (!this.host || !this.factory) return;
    const [, set] = this.store;
    const seq = ++this.loadSeq;
    this.swapPending = false;
    this.slowFallbackPrev = null;
    this.loading = true;
    const f = this.factory;
    const settings = this.session.settings;
    const choice: RendererChoice = this.forced2d
      ? { kind: '2d', notice: null, autoFallback: false }
      : f.choose(settings.view, this.sessionFallback, this.viewChosen);
    const noteTimers: ReturnType<typeof setTimeout>[] = [];
    if (choice.kind === '3d') {
      const showT = setTimeout(() => {
        if (seq === this.loadSeq) {
          set('loading', 'loading');
          set('announcement', (a) => ({ id: a.id + 1, text: t('loading.view3d.sr') }));
        }
      }, LOADING_SHOW_MS);
      noteTimers.push(showT, setTimeout(() => seq === this.loadSeq && set('loading', 'slow'), LOADING_SLOW_MS));
      for (const id of noteTimers) this.noteTimers.add(id);
    }
    try {
      const { renderer: r, notice } = await f.load(this.host, choice.kind, {
        quality: settings.quality,
        flags: { reducedMotion: this.session.reducedMotion(), reducedFlash: settings.reducedFlash },
        autoFallback: choice.autoFallback,
        callbacks: this.callbacks,
        debug: this.url.debug,
        ...(this.url.asset ? { asset: this.url.asset } : {}),
        ...(import.meta.env.DEV && this.url.swaps ? { swaps: this.url.swaps } : {}),
      });
      if (this.destroyed || seq !== this.loadSeq) {
        r.destroy();
        return;
      }
      this.loading = false;
      this.renderer = r;
      this.hooks.installed();
      this.session.applyFlags(r);
      r.resetRun(this.hooks.world());
      const wasLoading = this.store[0].loading !== 'none';
      batch(() => {
        set('error', null);
        set('loading', 'none');
        set('rendererKind', r.kind);
        set('autoTier', r.debugInfo.tier ?? null);
      });
      if (wasLoading) set('announcement', (a) => ({ id: a.id + 1, text: t('loading.done.sr') }));
      const why = choice.notice ?? notice;
      if (why) {
        if (notice) this.sessionFallback = true;
        this.queueNotice(why);
      }
      if (this.playQueued) {
        this.playQueued = false;
        set('playPending', false);
        this.hooks.play();
      }
    } catch (err) {
      console.error(err);
      if (seq === this.loadSeq) {
        this.loading = false;
        this.playQueued = false;
        batch(() => {
          set('playPending', false);
          set('loading', 'none');
          set('error', 'webgl');
        });
      }
    } finally {
      for (const id of noteTimers) {
        clearTimeout(id);
        this.noteTimers.delete(id);
      }
    }
  }

  /** Tear down the current renderer and start the one the settings now call for. */
  private swap(): void {
    this.finishTimer();
    this.renderer?.destroy();
    this.renderer = null;
    this.store[1]('rendererKind', null);
    void this.init();
  }

  /**
   * Run start: apply a pending swap, and hold Play while a view is loading (it starts once the view is up).
   * True when the run must not start now.
   */
  holdPlay(): boolean {
    if (this.playQueued) return true;
    if (this.swapPending) this.swap();
    if (!this.renderer && this.loading) {
      // Never run the sim with nothing on screen: start as soon as the view is ready.
      this.playQueued = true;
      this.store[1]('playPending', true);
      return true;
    }
    return false;
  }

  /** Back on the title (a run boundary): a pending swap applies now, otherwise the view shows the new world. */
  toTitle(world: World): void {
    if (this.swapPending) this.swap();
    else this.renderer?.resetRun(world);
  }

  finishTimer(): void {
    this.timer?.finish();
  }

  /** A fallback notice shows once per install, at the start of the next run. */
  private queueNotice(kind: 'fallback2d' | 'fallbackSlow'): void {
    if (this.storage.get(NOTICES_KEY)?.includes(kind)) return;
    this.pendingNotice = kind;
  }

  showPendingNotice(): void {
    const kind = this.pendingNotice;
    if (!kind) return;
    this.pendingNotice = null;
    const prev = this.storage.get(NOTICES_KEY) ?? '';
    this.storage.set(NOTICES_KEY, prev ? `${prev},${kind}` : kind);
    const now = this.hooks.now();
    if (kind === 'fallback2d') this.feedback.notice(t('notice.fallback2d'), t('notice.fallback2d.sr'), now);
    else this.feedback.notice(t('notice.fallbackSlow'), t('notice.fallbackSlow.sr'), now);
  }

  setQuality(q: QualitySetting): void {
    const settings = this.session.settings;
    settings.quality = q;
    const prev = this.slowFallbackPrev;
    if (q !== 'auto' && prev) {
      // A manual level pins the 3D view: cancel the not-yet-applied slow-device fallback.
      this.slowFallbackPrev = null;
      settings.view = prev.view;
      this.sessionFallback = false;
      this.swapPending = false;
      if (this.pendingNotice === 'fallbackSlow') this.pendingNotice = null;
      this.store[1]('view', prev.view);
    }
    this.store[1]('quality', q);
    this.session.save();
    this.renderer?.setQuality?.(q);
    const tier = this.renderer?.debugInfo.tier;
    if (tier) this.store[1]('autoTier', tier);
  }

  /** The View setting swaps renderers between runs (straight away on the title screen). */
  setView(v: RendererKind): void {
    this.session.settings.view = v;
    this.viewChosen = true;
    if (v === '3d') this.sessionFallback = false;
    this.store[1]('view', v);
    this.session.save();
    const want = this.factory?.choose(v, this.sessionFallback, true).kind ?? v;
    this.swapPending = want !== (this.renderer?.kind ?? this.store[0].rendererKind);
    if (this.swapPending && this.store[0].screen === 'title') this.swap();
    else if (this.swapPending) this.store[1]('announcement', (a) => ({ id: a.id + 1, text: t('settings.view.next.sr') }));
  }

  continueIn2d(): void {
    this.viewLoss.accept2d();
    this.session.settings.view = '2d';
    this.viewChosen = true;
    this.sessionFallback = true;
    this.session.persist();
    batch(() => {
      this.store[1]('view', '2d');
      this.store[1]('viewLost', null);
    });
    this.swap();
  }

  /** Draw one frame of `w` as seen from `screen` (the screen at the start of the frame). */
  draw(w: World, screen: Screen, acc: number, frameDt: number, frameMs: number): void {
    const r = this.renderer;
    if (!r) return;
    const state = this.store[0];
    r.setTouchLayout(state.touch);
    let mode: RenderMode = 'title';
    if (screen === 'paused' || (screen === 'playing' && state.rotate)) mode = 'paused';
    else if (screen === 'playing') mode = w.over ? 'over' : 'play';
    else if (screen === 'runOver') mode = 'over';
    const alpha = mode === 'play' ? Math.min(1, acc / SIM.DT) : 1;
    try {
      const animDt = this.url.catchup === true ? frameDt : Math.min(RENDER.MAX_ANIM_DT, frameDt);
      const t0 = this.timer?.active ? performance.now() : 0;
      r.render(w, mode, alpha, mode === 'title' || mode === 'over' || mode === 'play' ? animDt : 0, frameMs);
      if (this.timer?.active) {
        if (this.timer.gpuSync) r.syncGpu?.();
        this.timer.sample(performance.now() - t0, mode);
      }
    } catch (err) {
      if (!this.recoverFromRenderFailure(err)) throw err;
    }
  }

  /**
   * A 3D frame threw (e.g. a driver rejects a shader on the first draw): drop the 3D view,
   * start 2D for the rest of the session and tell the player, instead of the error screen.
   * The run carries on; the sim is held until the 2D view is up. 2D failures still throw.
   */
  private recoverFromRenderFailure(err: unknown): boolean {
    const r = this.renderer;
    if (!r || r.kind !== '3d' || !this.factory || this.forced2d) return false;
    console.warn('The 3D view failed while drawing; switching to the 2D view:', err);
    this.finishTimer();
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
    void this.init();
    return true;
  }

  destroy(): void {
    this.destroyed = true;
    // A load still in flight would otherwise keep its loading-note timers until it settles.
    for (const id of this.noteTimers) clearTimeout(id);
    this.noteTimers.clear();
    this.renderer?.destroy();
    this.renderer = null;
    this.viewLoss.dispose();
  }
}
