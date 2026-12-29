import { batch } from 'solid-js';
import { SIM } from '../config/rules/engine';
import { RENDER } from '../config/look/camera';
import { t, type TextKey } from '../copy';
import type { GameRenderer, QualitySetting, RendererCallbacks, RendererOptions, RenderMode } from '../render/types';
import type { World } from '../sim/world';
import type { AppStore, Screen } from '../ui/store';
import type { Feedback } from './feedback';
import type { RenderTimer } from './renderTiming';
import type { SettingsSession } from './settings';
import type { SafeStorage } from './storage';
import type { UrlOptions } from './urlOptions';
import { ViewLoss } from './viewLoss';
import { LOADING } from '../config/ui/hud';

/** How the controller checks for WebGL 2 and loads the 3D view (main.tsx wires the real one; tests pass null). */
export interface RendererFactory {
  /** Checked before every build (boot, Retry, Redraw, rebuild). */
  probe(): boolean;
  /** Rejects when the 3D view can't start (chunk, create or timeout). */
  load(host: HTMLElement, opts: RendererOptions): Promise<GameRenderer>;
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

/** Why a view is being built: decides the error kind on failure and what is announced on success. */
type BuildCause = 'boot' | 'retry' | 'redraw' | 'rebuild';

/** One-time notices, shown at the start of a run in this order, at most once per install. */
type NoticeKind = 'retired2d' | 'lowest';
const NOTICE_ORDER: readonly NoticeKind[] = ['retired2d', 'lowest'];
const NOTICE_TEXT: Record<NoticeKind, [TextKey, TextKey]> = {
  retired2d: ['notice.retired2d', 'notice.retired2d.sr'],
  lowest: ['notice.lowest', 'notice.lowest.sr'],
};

/**
 * Owns the 3D view: probing and loading it (stale loads dropped by sequence number), Play pressed while loading,
 * the three failure paths (can't start → error screen with Retry; context loss → `ViewLoss`, then Redraw; a frame
 * throw → one quiet rebuild per session, then the generic error), the once-per-install notices, the quality
 * setting and the per-frame draw.
 */
export class RendererHost {
  renderer: GameRenderer | null = null;
  /** `__ember.timeRender` window (debug hook only). */
  timer: RenderTimer | null = null;
  private readonly viewLoss: ViewLoss;
  private host: HTMLElement | null = null;
  private loadSeq = 0;
  /** A renderer build is in flight. */
  private loading = false;
  /** Play was pressed before the renderer was ready: start the run once it is. */
  private playQueued = false;
  private destroyed = false;
  private readonly noteTimers = new Set<ReturnType<typeof setTimeout>>();
  private readonly pendingNotices = new Set<NoticeKind>();
  /** Notices shown this session (the once-per-install record when storage is unavailable). */
  private readonly shownNotices = new Set<NoticeKind>();
  /** The once-per-session rebuild after a frame throw has been used. */
  private frameRebuilt = false;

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
    if (session.retired2d) this.queueNotice('retired2d');
  }

  /** The sim may step: a view is up (or there is no factory, as in headless tests). */
  get viewReady(): boolean {
    return this.renderer !== null || !this.factory;
  }

  private readonly callbacks: RendererCallbacks = {
    // Auto is already on Low: nothing lighter to switch to. Keep playing and tell the player once.
    onTooSlow: () => this.queueNotice('lowest'),
    onContextLost: () => {
      this.hooks.autoPause();
      this.viewLoss.lost();
    },
    onContextRestored: () => this.viewLoss.restored(),
    onTierChange: (tier) => this.store[1]('autoTier', tier),
  };

  attach(el: HTMLElement): void {
    this.host = el;
    void this.init('boot');
  }

  /** The error screen's Retry: probe again and build a fresh view. Ignored while a build is in flight. */
  retry(): void {
    if (this.store[0].viewBuilding) return;
    this.store[1]('retryFailed', false);
    void this.init('retry');
  }

  /** The view-lost dialog's Redraw: rebuild the view and keep the run (or the screen) as it was. */
  redraw(): void {
    this.viewLoss.acceptRedraw();
    this.store[1]('viewLost', null);
    this.swap('redraw');
  }

  private async init(cause: BuildCause): Promise<void> {
    if (!this.host || !this.factory) return;
    const [, set] = this.store;
    const seq = ++this.loadSeq;
    this.loading = true;
    set('viewBuilding', true);
    const f = this.factory;
    if (!f.probe()) {
      this.fail(seq, cause);
      return;
    }
    const settings = this.session.settings;
    const showT = setTimeout(() => {
      if (seq === this.loadSeq) {
        set('loading', 'loading');
        set('announcement', (a) => ({ id: a.id + 1, text: t('loading.view3d.sr') }));
      }
    }, LOADING.LOADING_SHOW_MS);
    const noteTimers = [showT, setTimeout(() => seq === this.loadSeq && set('loading', 'slow'), LOADING.LOADING_SLOW_MS)];
    for (const id of noteTimers) this.noteTimers.add(id);
    try {
      const r = await f.load(this.host, {
        quality: settings.quality,
        flags: { reducedMotion: this.session.reducedMotion(), reducedFlash: settings.reducedFlash },
        autoFallback: true,
        callbacks: this.callbacks,
        debug: this.url.debug,
        ...(this.url.asset ? { asset: this.url.asset } : {}),
        ...(import.meta.env.DEV && this.url.swaps ? { swaps: this.url.swaps } : {}),
      });
      if (this.destroyed || seq !== this.loadSeq) {
        r.destroy();
        return;
      }
      this.install(r, cause);
    } catch (err) {
      console.error(err);
      this.fail(seq, cause);
    } finally {
      for (const id of noteTimers) {
        clearTimeout(id);
        this.noteTimers.delete(id);
      }
    }
  }

  private install(r: GameRenderer, cause: BuildCause): void {
    const [, set] = this.store;
    this.loading = false;
    this.renderer = r;
    this.hooks.installed();
    this.session.applyFlags(r);
    r.resetRun(this.hooks.world());
    const wasLoading = this.store[0].loading !== 'none';
    batch(() => {
      set('error', null);
      set('loading', 'none');
      set('viewBuilding', false);
      set('retryFailed', false);
      set('autoTier', r.debugInfo.tier ?? null);
    });
    const screen = this.store[0].screen;
    // After Redraw in a run the player hears that the run is still paused; elsewhere there is no run to resume.
    if (cause === 'redraw' && (screen === 'paused' || screen === 'playing')) set('announcement', (a) => ({ id: a.id + 1, text: t('view.restored.sr') }));
    else if (wasLoading || cause === 'redraw') set('announcement', (a) => ({ id: a.id + 1, text: t('loading.done.sr') }));
    if (this.playQueued) {
      this.playQueued = false;
      set('playPending', false);
      this.hooks.play();
    }
  }

  /** The build failed (no WebGL 2, or the load threw or timed out): show the error screen. Stale builds are ignored. */
  private fail(seq: number, cause: BuildCause): void {
    if (seq !== this.loadSeq) return;
    const [, set] = this.store;
    this.loading = false;
    this.playQueued = false;
    batch(() => {
      set('playPending', false);
      set('loading', 'none');
      set('viewBuilding', false);
      // The frame-throw rebuild failing too is a crash, not a missing feature: Reload, not Retry.
      set('error', cause === 'rebuild' ? 'generic' : 'webgl');
      if (cause === 'retry') set('retryFailed', true);
    });
    if (cause === 'retry') set('announcement', (a) => ({ id: a.id + 1, text: t('error.webgl.retryFailed.sr') }));
  }

  /** Tear down the current view and build a fresh one; the world is never reset here. */
  private swap(cause: BuildCause): void {
    this.finishTimer();
    const r = this.renderer;
    this.renderer = null;
    try {
      r?.destroy();
    } catch (e) {
      console.warn(e);
    }
    void this.init(cause);
  }

  /** Run start: hold Play while a view is loading (it starts once the view is up). True when the run must not start now. */
  holdPlay(): boolean {
    if (this.playQueued) return true;
    if (!this.renderer && this.loading) {
      // Never run the sim with nothing on screen: start as soon as the view is ready.
      this.playQueued = true;
      this.store[1]('playPending', true);
      return true;
    }
    return false;
  }

  /** Back on the title: the view shows the new world. */
  toTitle(world: World): void {
    this.renderer?.resetRun(world);
  }

  finishTimer(): void {
    this.timer?.finish();
  }

  private noticeShown(kind: NoticeKind): boolean {
    return this.shownNotices.has(kind) || (this.storage.get(NOTICES_KEY) ?? '').split(',').includes(kind);
  }

  /** Queue a notice for the next run start, unless it was already shown on this install. */
  private queueNotice(kind: NoticeKind): void {
    if (!this.noticeShown(kind)) this.pendingNotices.add(kind);
  }

  /** Run start: show the first pending notice (one per run start) and record it as shown. */
  showPendingNotice(): void {
    const kind = NOTICE_ORDER.find((k) => this.pendingNotices.has(k));
    if (!kind) return;
    this.pendingNotices.delete(kind);
    if (this.noticeShown(kind)) return;
    this.shownNotices.add(kind);
    const prev = this.storage.get(NOTICES_KEY) ?? '';
    this.storage.set(NOTICES_KEY, prev ? `${prev},${kind}` : kind);
    // The record still holds the retired `view` until the player has been told; rewrite it now.
    if (kind === 'retired2d') this.session.persist();
    const [text, sr] = NOTICE_TEXT[kind];
    this.feedback.notice(t(text), t(sr), this.hooks.now());
  }

  setQuality(q: QualitySetting): void {
    // A manual level before the notice showed: it no longer describes the game, so drop it unshown.
    if (q !== 'auto') this.pendingNotices.delete('lowest');
    this.session.settings.quality = q;
    this.store[1]('quality', q);
    this.session.save();
    this.renderer?.setQuality?.(q);
    const tier = this.renderer?.debugInfo.tier;
    if (tier) this.store[1]('autoTier', tier);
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
   * A 3D frame threw (e.g. a driver rejects a shader on the first draw): the first time in a session, rebuild the
   * view quietly through the same path as Redraw. The run carries on, held until the new view is up. A second
   * throw returns false: the draw rethrows and the frame clock shows the generic error.
   */
  private recoverFromRenderFailure(err: unknown): boolean {
    if (!this.renderer || !this.factory || this.frameRebuilt) return false;
    console.warn('The 3D view failed while drawing; rebuilding it once:', err);
    this.frameRebuilt = true;
    this.swap('rebuild');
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
