import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RENDER } from '../config/look/camera';
import { t } from '../copy';
import { selectRenderer, type LoadedRenderer, type RendererParam } from '../render/createRenderer';
import type { RendererOptions } from '../render/types';
import type { GameRenderer, RendererCallbacks, RendererKind } from '../render/types';
import { createAppStore, type AppStore } from '../ui/store';
import { GameController } from './loop';
import type { RendererFactory } from './rendererHost';
import { SETTINGS_KEY } from './settings';
import { SafeStorage, type KeyValueStore } from './storage';

import type { Mock } from 'vitest';
import type { World } from '../sim/world';
import type { QualitySetting } from '../render/types';

type FakeRenderer = GameRenderer & { destroy: Mock<() => void>; resetRun: Mock<(w: World) => void>; setQuality: Mock<(q: QualitySetting) => void> };

function fakeRenderer(kind: RendererKind): FakeRenderer {
  return {
    kind,
    debugInfo: { zoom: 1, inset: -1, particles: 0, kind, tier: kind === '3d' ? 'high' : undefined },
    render: vi.fn(),
    resetRun: vi.fn<(w: World) => void>(),
    onEvent: vi.fn(),
    setFlags: vi.fn(),
    setTouchLayout: vi.fn(),
    setQuality: vi.fn<(q: QualitySetting) => void>(),
    diagnostics: vi.fn(() => ({ kind: '2d' as const })),
    destroy: vi.fn<() => void>(),
  };
}

interface Pending {
  kind: RendererKind;
  opts: RendererOptions;
  resolve(r: LoadedRenderer): void;
  reject(e: unknown): void;
}

/** A renderer factory whose loads resolve only when the test says so. */
function manualFactory(opts: { webgl2?: boolean; param?: RendererParam } = {}) {
  const webgl2 = opts.webgl2 ?? true;
  const loads: Pending[] = [];
  const factory: RendererFactory = {
    webgl2,
    choose: (view, sessionFallback, viewChosen) =>
      selectRenderer({ param: viewChosen ? null : (opts.param ?? null), view, webgl2, sessionFallback }),
    load: (_host, kind, o) =>
      new Promise<LoadedRenderer>((resolve, reject) => {
        loads.push({ kind, opts: o, resolve, reject });
      }),
  };
  /** Resolve the latest pending load with a fresh fake renderer of its kind. */
  const finish = async (notice: 'fallback2d' | null = null): Promise<{ r: FakeRenderer; callbacks: RendererCallbacks }> => {
    const p = loads[loads.length - 1];
    if (!p) throw new Error('no pending load');
    const r = fakeRenderer(notice ? '2d' : p.kind);
    p.resolve({ renderer: r, notice });
    await vi.runOnlyPendingTimersAsync();
    return { r, callbacks: p.opts.callbacks };
  };
  return { factory, loads, finish };
}

function memoryBacking(): KeyValueStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
}

function setup(f = manualFactory(), backing = memoryBacking(), url: { debug?: boolean; catchup?: boolean } = {}): { game: GameController; store: AppStore; f: ReturnType<typeof manualFactory>; backing: typeof backing } {
  const store = createAppStore();
  const game = new GameController(store, { seed: 7, debug: false, ...url }, f.factory, new SafeStorage(backing));
  game.attachStage(document.createElement('div'));
  return { game, store, f, backing };
}

const toastTexts = (store: AppStore): string[] => store[0].toasts.map((x) => x.text);

describe('GameController renderer lifecycle', () => {
  // The debug hook's lazy timing chunk must land before the file's DOM is torn down.
  afterAll(() => vi.dynamicImportSettled());
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('requestAnimationFrame', () => 1);
    vi.stubGlobal('cancelAnimationFrame', () => undefined);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  describe('loading', () => {
    it('marks Play busy and keeps the title when Play is pressed before the view is ready', () => {
      const { game, store } = setup();
      game.play();
      expect(store[0].playPending).toBe(true);
      expect(store[0].screen).toBe('title');
    });

    it('does not advance the simulation while a queued run waits for the view', () => {
      const { game } = setup();
      game.play();
      for (let i = 0; i < 30; i++) game.tick(i * 16.7);
      expect(game.currentWorld.steps).toBe(0);
    });

    it('starts exactly one run when the view becomes ready after Play was pressed twice', async () => {
      const { game, store, f } = setup();
      game.play();
      game.play();
      const { r } = await f.finish();
      expect(store[0].screen).toBe('playing');
      expect(store[0].playPending).toBe(false);
      expect(f.loads).toHaveLength(1);
      expect(r.resetRun).toHaveBeenCalled();
    });

    it('starts the queued run in 2D when the 3D view falls back while loading', async () => {
      const { game, store, f } = setup();
      game.play();
      const { r } = await f.finish('fallback2d');
      expect(r.kind).toBe('2d');
      expect(store[0].screen).toBe('playing');
    });

    it('clears the busy Play state and shows the error screen when no view can start', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      const { game, store, f } = setup();
      game.play();
      f.loads[0]?.reject(new Error('no 2D either'));
      await vi.runOnlyPendingTimersAsync();
      expect(store[0].error).toBe('webgl');
      expect(store[0].playPending).toBe(false);
    });

    it('announces loading after a short delay and announces readiness when the 3D view is up', async () => {
      const { store, f } = setup();
      vi.advanceTimersByTime(350);
      expect(store[0].loading).toBe('loading');
      expect(store[0].announcement.text).toBe(t('loading.view3d.sr'));
      await f.finish();
      expect(store[0].loading).toBe('none');
      expect(store[0].announcement.text).toBe(t('loading.done.sr'));
    });

    it('does not flash the loading note when the view is ready quickly', async () => {
      const { store, f } = setup();
      await f.finish();
      vi.advanceTimersByTime(5000);
      expect(store[0].loading).toBe('none');
    });

    it('switches the loading note to the slow wording after four seconds', () => {
      const { store } = setup();
      vi.advanceTimersByTime(4100);
      expect(store[0].loading).toBe('slow');
    });

    it('shows no loading note at all when starting the 2D view', () => {
      const { store, f } = setup(manualFactory({ param: '2d' }));
      vi.advanceTimersByTime(1000);
      expect(f.loads[0]?.kind).toBe('2d');
      expect(store[0].loading).toBe('none');
    });
  });

  describe('fallback notice', () => {
    it('tells the player once, at the first run, that the device is using the 2D view', async () => {
      const { game, store, f } = setup(manualFactory({ webgl2: false }));
      await f.finish();
      expect(toastTexts(store)).toEqual([]);
      game.play();
      expect(toastTexts(store)).toContain(t('notice.fallback2d'));
      game.tick(performance.now() + 16);
      expect(store[0].announcement.text).toBe(t('notice.fallback2d.sr'));
    });

    it('does not repeat the 2D notice on the next run', async () => {
      const { game, store, f } = setup(manualFactory({ webgl2: false }));
      await f.finish();
      game.play();
      game.restart();
      expect(toastTexts(store)).not.toContain(t('notice.fallback2d'));
    });

    it('does not repeat the 2D notice in a later visit sharing the same storage', async () => {
      const backing = memoryBacking();
      const first = setup(manualFactory({ webgl2: false }), backing);
      await first.f.finish();
      first.game.play();
      const second = setup(manualFactory({ webgl2: false }), backing);
      await second.f.finish();
      second.game.play();
      expect(toastTexts(second.store)).not.toContain(t('notice.fallback2d'));
    });

    it('shows no notice when 2D was chosen explicitly with ?renderer=2d', async () => {
      const { game, store, f } = setup(manualFactory({ param: '2d' }));
      await f.finish();
      game.play();
      expect(toastTexts(store)).not.toContain(t('notice.fallback2d'));
    });

    it('shows the 2D notice when the 3D view could not start and 2D took over', async () => {
      const { game, store, f } = setup();
      await f.finish('fallback2d');
      game.play();
      expect(toastTexts(store)).toContain(t('notice.fallback2d'));
      expect(store[0].rendererKind).toBe('2d');
    });
  });

  describe('slow-device fallback', () => {
    it('keeps the 3D view for the rest of the run when a fallback is requested mid-run', async () => {
      const { game, f } = setup();
      const { r, callbacks } = await f.finish();
      game.play();
      callbacks.onFallbackRequest();
      game.pause();
      game.resume();
      for (let i = 0; i < 10; i++) game.tick(i * 16.7);
      expect(r.destroy).not.toHaveBeenCalled();
      expect(f.loads).toHaveLength(1);
    });

    it('swaps to 2D at the next run start and tells the player once', async () => {
      const { game, store, f } = setup();
      const { r, callbacks } = await f.finish();
      game.play();
      callbacks.onFallbackRequest();
      game.restart();
      expect(r.destroy).toHaveBeenCalledTimes(1);
      expect(f.loads[1]?.kind).toBe('2d');
      await f.finish();
      expect(store[0].screen).toBe('playing');
      expect(toastTexts(store)).toContain(t('notice.fallbackSlow'));
    });

    it('applies the pending swap on returning to the title', async () => {
      const { game, f } = setup();
      const { r, callbacks } = await f.finish();
      game.play();
      callbacks.onFallbackRequest();
      game.quitToTitle();
      expect(r.destroy).toHaveBeenCalledTimes(1);
      expect(f.loads[1]?.kind).toBe('2d');
    });

    it('cancels a pending fallback when the player picks a fixed graphics level', async () => {
      const { game, store, f } = setup();
      const { r, callbacks } = await f.finish();
      game.play();
      callbacks.onFallbackRequest();
      game.pause();
      game.setQuality('high');
      game.restart();
      expect(r.destroy).not.toHaveBeenCalled();
      expect(r.setQuality).toHaveBeenCalledWith('high');
      expect(store[0].view).toBeNull();
      expect(toastTexts(store)).not.toContain(t('notice.fallbackSlow'));
    });

    it('saves the 2D view after a slow-device fallback so the next visit starts in 2D', async () => {
      const { game, f, backing } = setup();
      const { callbacks } = await f.finish();
      game.play();
      callbacks.onFallbackRequest();
      expect(JSON.parse(backing.data.get(SETTINGS_KEY) ?? '{}').view).toBe('2d');
    });
  });

  describe('view interrupted (context lost)', () => {
    async function playing() {
      const s = setup();
      const loaded = await s.f.finish();
      s.game.play();
      return { ...s, ...loaded };
    }

    it('auto-pauses the run and announces the interruption', async () => {
      const { store, callbacks } = await playing();
      callbacks.onContextLost();
      expect(store[0].screen).toBe('paused');
      expect(store[0].autoPaused).toBe(true);
      expect(store[0].viewLost).toBe('lost');
      expect(store[0].announcement.text).toBe(t('view.lost.sr'));
    });

    it('freezes the simulation while the view is lost', async () => {
      const { game, callbacks } = await playing();
      game.tick(0);
      game.tick(100);
      callbacks.onContextLost();
      const steps = game.currentWorld.steps;
      for (let i = 2; i < 40; i++) game.tick(i * 50);
      expect(game.currentWorld.steps).toBe(steps);
    });

    it('stays paused and says so when the view is restored, then clears the note', async () => {
      const { store, callbacks } = await playing();
      callbacks.onContextLost();
      vi.advanceTimersByTime(1000);
      callbacks.onContextRestored();
      expect(store[0].viewLost).toBe('restored');
      expect(store[0].screen).toBe('paused');
      expect(store[0].announcement.text).toBe(t('view.restored.sr'));
      vi.advanceTimersByTime(3100);
      expect(store[0].viewLost).toBeNull();
    });

    it('offers the 2D view when the view is not restored in time', async () => {
      const { store, callbacks } = await playing();
      callbacks.onContextLost();
      vi.advanceTimersByTime(5100);
      expect(store[0].viewLost).toBe('final');
    });

    it('continues the same paused run in 2D after the player accepts the offer', async () => {
      const { game, store, f, r, callbacks } = await playing();
      game.tick(0);
      game.tick(200);
      const world = game.currentWorld;
      const steps = world.steps;
      callbacks.onContextLost();
      vi.advanceTimersByTime(5100);
      game.continueIn2d();
      expect(r.destroy).toHaveBeenCalledTimes(1);
      expect(f.loads[1]?.kind).toBe('2d');
      const next = await f.finish();
      expect(next.r.resetRun).toHaveBeenCalledWith(world);
      expect(game.currentWorld).toBe(world);
      expect(world.steps).toBe(steps);
      expect(store[0].screen).toBe('paused');
      expect(store[0].viewLost).toBeNull();
      expect(store[0].rendererKind).toBe('2d');
    });

    it('switches to 2D after the offer is accepted even when ?renderer=3d forced the 3D view', async () => {
      const { game, store, f } = setup(manualFactory({ param: '3d' }));
      const { callbacks } = await f.finish();
      game.play();
      callbacks.onContextLost();
      vi.advanceTimersByTime(5100);
      game.continueIn2d();
      expect(f.loads[1]?.kind).toBe('2d');
      await f.finish();
      expect(store[0].rendererKind).toBe('2d');
    });

    it('ignores a restore that arrives after the 2D offer was shown', async () => {
      const { store, callbacks } = await playing();
      callbacks.onContextLost();
      vi.advanceTimersByTime(5100);
      callbacks.onContextRestored();
      expect(store[0].viewLost).toBe('final');
    });

    it('goes straight to the 2D offer on a second interruption in the same session', async () => {
      const { game, store, callbacks } = await playing();
      callbacks.onContextLost();
      callbacks.onContextRestored();
      game.resume();
      callbacks.onContextLost();
      expect(store[0].viewLost).toBe('final');
    });

    it('does not pause or leave the title screen when the view is lost there', async () => {
      const { store, f } = setup();
      const { callbacks } = await f.finish();
      callbacks.onContextLost();
      expect(store[0].screen).toBe('title');
    });
  });

  describe('settings', () => {
    it('applies a quality change to the running 3D view immediately and saves it', async () => {
      const { game, store, f, backing } = setup();
      const { r } = await f.finish();
      game.play();
      game.pause();
      game.setQuality('low');
      expect(r.setQuality).toHaveBeenCalledWith('low');
      expect(store[0].quality).toBe('low');
      expect(JSON.parse(backing.data.get(SETTINGS_KEY) ?? '{}').quality).toBe('low');
    });

    it('starts the next visit with the saved quality level', async () => {
      const backing = memoryBacking();
      const first = setup(manualFactory(), backing);
      first.game.setQuality('medium');
      const second = setup(manualFactory(), backing);
      expect(second.store[0].quality).toBe('medium');
      expect(second.f.loads[0]?.opts.quality).toBe('medium');
    });

    it('keeps the quality choice in memory when storage is unavailable', async () => {
      const broken: KeyValueStore = {
        getItem: () => {
          throw new Error('denied');
        },
        setItem: () => {
          throw new Error('denied');
        },
      };
      const store = createAppStore();
      const game = new GameController(store, { seed: 7, debug: false }, manualFactory().factory, new SafeStorage(broken));
      game.setQuality('low');
      expect(store[0].quality).toBe('low');
      expect(store[0].settingsNote).toBe(t('settings.savedSession'));
    });

    it('loads Auto when the stored quality is corrupt', () => {
      const backing = memoryBacking();
      backing.data.set(SETTINGS_KEY, JSON.stringify({ v: 1, reducedFlash: true, quality: 3 }));
      const { store } = setup(manualFactory(), backing);
      expect(store[0].quality).toBe('auto');
      expect(store[0].reducedFlash).toBe(true);
    });

    it('swaps the view straight away when changed on the title screen', async () => {
      const { game, f } = setup();
      const { r } = await f.finish();
      game.setView('2d');
      expect(r.destroy).toHaveBeenCalledTimes(1);
      expect(f.loads[1]?.kind).toBe('2d');
    });

    it('lets a View choice in Settings outrank the ?renderer= URL override', async () => {
      const { game, f } = setup(manualFactory({ param: '3d' }));
      await f.finish();
      game.setView('2d');
      expect(f.loads[1]?.kind).toBe('2d');
    });

    it('waits for the next run to swap a view changed mid-run, and says so', async () => {
      const { game, store, f } = setup();
      const { r } = await f.finish();
      game.play();
      game.pause();
      game.setView('2d');
      expect(r.destroy).not.toHaveBeenCalled();
      expect(store[0].announcement.text).toBe(t('settings.view.next.sr'));
      game.restart();
      expect(r.destroy).toHaveBeenCalledTimes(1);
      expect(f.loads[1]?.kind).toBe('2d');
    });

    it('leaves the stored quality untouched when running with ?renderer=2d', async () => {
      const backing = memoryBacking();
      backing.data.set(SETTINGS_KEY, JSON.stringify({ v: 1, quality: 'high' }));
      const { store, f } = setup(manualFactory({ param: '2d' }), backing);
      await f.finish();
      expect(store[0].rendererKind).toBe('2d');
      expect(store[0].quality).toBe('high');
      expect(JSON.parse(backing.data.get(SETTINGS_KEY) ?? '{}').quality).toBe('high');
    });
  });

  describe('no sim without a view', () => {
    /** Step 2 s of frames starting at `t0` ms; returns the last timestamp. */
    function run(game: GameController, t0: number, frames = 120): number {
      let t = t0;
      for (let i = 0; i < frames; i++) game.tick((t += 16.7));
      return t;
    }

    it('holds the run while a View change swaps renderers at Run again, then starts it on a fresh clock', async () => {
      const { game, store, f } = setup();
      await f.finish();
      game.play();
      game.setView('2d');
      game.restart();
      expect(store[0].playPending).toBe(true);
      run(game, 0);
      expect(game.currentWorld.steps).toBe(0);
      const { r } = await f.finish();
      expect(store[0].screen).toBe('playing');
      // The first frame after the view is up only starts the clock: no catch-up burst.
      game.tick(60_000);
      expect(game.currentWorld.steps).toBe(0);
      run(game, 60_000, 6);
      expect(game.currentWorld.steps).toBeGreaterThan(0);
      expect(game.currentWorld.steps).toBeLessThanOrEqual(8);
      expect(r.resetRun).toHaveBeenCalled();
    });

    it('holds the run when a slow-device swap starts at the next run', async () => {
      const { game, f } = setup();
      const { callbacks } = await f.finish();
      game.play();
      callbacks.onFallbackRequest();
      game.restart();
      run(game, 0);
      expect(game.currentWorld.steps).toBe(0);
    });

    it('does not step a resumed run while the 2D view started from the context-loss offer is loading', async () => {
      const { game, f } = setup();
      const { callbacks } = await f.finish();
      game.play();
      run(game, 0, 10);
      const before = game.currentWorld.steps;
      callbacks.onContextLost();
      game.continueIn2d();
      game.resume();
      run(game, 1000);
      expect(game.currentWorld.steps).toBe(before);
      const { r } = await f.finish();
      expect(r.kind).toBe('2d');
      run(game, 5000, 10);
      expect(game.currentWorld.steps).toBeGreaterThan(before);
    });

    it('starts a run queued on the title after a quit-to-title swap only once the new view is up', async () => {
      const { game, store, f } = setup();
      const { callbacks } = await f.finish();
      game.play();
      callbacks.onFallbackRequest();
      game.quitToTitle();
      game.play();
      run(game, 0);
      expect(game.currentWorld.steps).toBe(0);
      expect(store[0].screen).toBe('title');
      await f.finish();
      expect(store[0].screen).toBe('playing');
    });
  });

  describe('frame timing for quality', () => {
    it('hands the renderer the real frame time while clamping the animation step', async () => {
      const { game, f } = setup();
      const { r } = await f.finish();
      game.play();
      game.tick(1000);
      game.tick(1400);
      const call = (r.render as Mock).mock.calls.at(-1) as unknown[];
      expect(call[3]).toBe(RENDER.MAX_ANIM_DT);
      expect(call[4]).toBe(400);
    });

    it('with catchup the animation step is the real frame time, so presentation keeps pace with the sim', async () => {
      const { game, f } = setup(manualFactory(), memoryBacking(), { debug: true, catchup: true });
      const { r } = await f.finish();
      game.play();
      game.tick(1000);
      game.tick(3500);
      const call = (r.render as Mock).mock.calls.at(-1) as unknown[];
      expect(call[3]).toBe(2.5);
    });
  });

  describe('3D fails while drawing', () => {
    function throwingOnRender(r: FakeRenderer): void {
      (r.render as Mock).mockImplementation(() => {
        throw new Error('shader link failed');
      });
    }

    it('falls back to 2D with the notice instead of the error screen when the first 3D frame throws', async () => {
      vi.spyOn(console, 'warn').mockImplementation(() => {});
      const { game, store, f } = setup();
      const { r } = await f.finish();
      throwingOnRender(r);
      game.play();
      game.tick(0);
      expect(r.destroy).toHaveBeenCalledTimes(1);
      expect(store[0].error).toBeNull();
      expect(f.loads[1]?.kind).toBe('2d');
      expect(toastTexts(store)).toContain(t('notice.fallback2d'));
      const { r: r2 } = await f.finish();
      expect(r2.kind).toBe('2d');
      expect(store[0].screen).toBe('playing');
    });

    it('stays on 2D for the session even when ?renderer=3d asked for 3D', async () => {
      vi.spyOn(console, 'warn').mockImplementation(() => {});
      const { game, f } = setup(manualFactory({ param: '3d' }));
      const { r } = await f.finish();
      throwingOnRender(r);
      game.tick(0);
      await f.finish();
      game.setView('3d');
      expect(f.loads[2]?.kind ?? '2d').toBe('2d');
    });

    it('rethrows when the 2D view fails while drawing, so the error screen shows', async () => {
      const { game, f } = setup(manualFactory({ param: '2d' }));
      const { r } = await f.finish();
      throwingOnRender(r);
      expect(() => game.tick(0)).toThrow('shader link failed');
    });
  });

  it('destroys a renderer that finishes loading after the controller was destroyed', async () => {
    const { game, f } = setup();
    game.destroy();
    const { r } = await f.finish();
    expect(r.destroy).toHaveBeenCalledTimes(1);
  });

  it('keeps exactly one renderer when the view is swapped while a load is still in flight', async () => {
    const { game, f } = setup();
    game.setView('2d');
    const stale = fakeRenderer('3d');
    f.loads[0]?.resolve({ renderer: stale, notice: null });
    const { r } = await f.finish();
    expect(stale.destroy).toHaveBeenCalledTimes(1);
    expect(r.destroy).not.toHaveBeenCalled();
  });
  describe('debug hook (M5)', () => {
    afterEach(() => {
      delete window.__ember;
    });

    it('without ?debug=1 no hook is installed, even once a renderer is up', async () => {
      delete window.__ember;
      const { f } = setup(manualFactory(), memoryBacking());
      await f.finish();
      expect(window.__ember).toBeUndefined();
    });

    it('diagnostics, projectToScreen and timeRender are null and snapCamera false while no renderer is up', () => {
      setup(manualFactory(), memoryBacking(), { debug: true });
      const h = window.__ember!;
      expect(h.diagnostics()).toBeNull();
      expect(h.projectToScreen([[0, 0, 0]])).toBeNull();
      expect(h.timeRender({ seconds: 1 })).toBeNull();
      expect(h.snapCamera()).toBe(false);
      expect(h.probeActors()).toBeNull();
    });

    it('diagnostics passes through the renderer snapshot', async () => {
      const { f } = setup(manualFactory({ param: '2d' }), memoryBacking(), { debug: true });
      await f.finish();
      expect(window.__ember!.diagnostics()).toEqual({ kind: '2d' });
    });

    it('advance with settle snaps the camera once after stepping; without it the camera is left alone', async () => {
      const { game, f } = setup(manualFactory(), memoryBacking(), { debug: true });
      const { r } = await f.finish();
      const snap = vi.fn<(w: World) => void>();
      r.snapCamera = snap;
      game.play();
      window.__ember!.advance(0.5);
      expect(snap).not.toHaveBeenCalled();
      const res = window.__ember!.advance(0.5, { settle: true });
      expect(res.steps).toBeGreaterThan(0);
      expect(snap).toHaveBeenCalledTimes(1);
      expect(snap).toHaveBeenCalledWith(game.currentWorld);
      expect(window.__ember!.snapCamera()).toBe(true);
    });

    it('timeRender times the loop draws over its window, fencing the GPU per frame, and reports mode and tier', async () => {
      const { game, f } = setup(manualFactory(), memoryBacking(), { debug: true });
      const { r } = await f.finish();
      const fence = vi.fn();
      r.syncGpu = fence;
      game.play();
      const win = window.__ember!.timeRender({ seconds: 1, warmupFrames: 0 })!;
      await expect(window.__ember!.timeRender({ seconds: 1 })).rejects.toThrow('already open');
      for (let i = 0; i < 5; i++) game.tick(1000 + i * 16);
      vi.advanceTimersByTime(1000);
      const res = await win;
      expect(res.frames).toBe(5);
      expect(fence).toHaveBeenCalledTimes(5);
      expect(res).toMatchObject({ gpuSynced: true, tier: 'high', mode: 'play' });
      game.tick(2000);
      expect(fence).toHaveBeenCalledTimes(5);
    });

    describe('frame budget overlay', () => {
      const overlay = (): string | null | undefined => document.querySelector('.app-budget')?.textContent;
      beforeEach(() => {
        document.body.innerHTML = '<div class="app"></div>';
      });
      afterEach(() => {
        document.body.innerHTML = '';
      });

      it('shows the loop frame, sim and render times and the renderer counts, without fencing the GPU', async () => {
        const { game, f } = setup(manualFactory(), memoryBacking(), { debug: true });
        const { r } = await f.finish();
        Object.assign(r.debugInfo, { drawCalls: 200, triangles: 1000, lights: 3 });
        const fence = vi.fn();
        r.syncGpu = fence;
        game.play();
        for (let i = 0; i < 40; i++) game.tick(1000 + i * 16);
        const text = overlay();
        expect(text).toMatch(/^budget high /);
        expect(text).toMatch(/frame +16\.0 +16\.0 +16\.7 +ok\nsim +\d+\.\d +\d+\.\d +-\nrender +\d+\.\d +\d+\.\d +-\n/);
        expect(text).toMatch(/draws +200 +84 +OVER\n/);
        expect(fence).not.toHaveBeenCalled();
      });

      it.each(['paused', 'playing'])('leaves the time a tab was hidden while %s out of the frame times', async (screen) => {
        const { game, store, f } = setup(manualFactory(), memoryBacking(), { debug: true });
        await f.finish();
        game.play();
        for (let i = 0; i < 5; i++) game.tick(1000 + i * 16);
        if (screen === 'paused') game.pause();
        document.dispatchEvent(new Event('visibilitychange'));
        document.dispatchEvent(new Event('visibilitychange'));
        for (let i = 0; i < 20; i++) game.tick(61_064 + i * 16);
        expect(store[0].screen).toBe(screen);
        expect(overlay()).toMatch(/frame +16\.0 +16\.0 +16\.7 +ok\n/);
      });

      it('is absent without ?debug=1', async () => {
        const { game, f } = setup();
        await f.finish();
        game.play();
        for (let i = 0; i < 40; i++) game.tick(1000 + i * 16);
        await vi.runOnlyPendingTimersAsync();
        expect(overlay()).toBeUndefined();
      });
    });

    it('timeRender rejects a window outside 0.5..30 s and closes early on restart', async () => {
      const { game, f } = setup(manualFactory(), memoryBacking(), { debug: true });
      await f.finish();
      await expect(window.__ember!.timeRender({ seconds: 0.1 })).rejects.toThrow(RangeError);
      await expect(window.__ember!.timeRender({ seconds: 31 })).rejects.toThrow(RangeError);
      const win = window.__ember!.timeRender({ seconds: 30, gpuSync: false })!;
      game.restart();
      const res = await win;
      expect(res).toMatchObject({ frames: 0, meanMs: 0, gpuSynced: false });
    });

    it('on the 2D view snapCamera is false and leaves the sim alone, projectToScreen is null, and settle steps normally', async () => {
      const { game, f } = setup(manualFactory({ param: '2d' }), memoryBacking(), { debug: true });
      await f.finish();
      game.play();
      const h = window.__ember!;
      const steps = game.currentWorld.steps;
      expect(h.snapCamera()).toBe(false);
      expect(game.currentWorld.steps).toBe(steps);
      expect(h.projectToScreen([[0, 0, 0]])).toBeNull();
      expect(h.advance(0.5, { settle: true })).toMatchObject({ reason: 'time' });
      expect(game.currentWorld.steps).toBeGreaterThan(steps);
    });

    it('advance with settle steps exactly as advance without it, and settle: false never snaps', async () => {
      const run = async (opts?: { settle: boolean }) => {
        const { game, f } = setup(manualFactory(), memoryBacking(), { debug: true });
        const { r } = await f.finish();
        const snap = vi.fn<(w: World) => void>();
        r.snapCamera = snap;
        game.play();
        const res = window.__ember!.advance(1, opts);
        const w = game.currentWorld;
        return { res, snaps: snap.mock.calls.length, at: [w.steps, w.time, w.fox.x, w.fox.y] };
      };
      const plain = await run();
      const settled = await run({ settle: true });
      const off = await run({ settle: false });
      expect(settled.res).toEqual(plain.res);
      expect(settled.at).toEqual(plain.at);
      expect(settled.snaps).toBe(1);
      expect(off.snaps).toBe(0);
      expect(off.at).toEqual(plain.at);
    });

    it('timeRender on 2D reports no GPU sync, no tier and zero draw counts', async () => {
      const { game, f } = setup(manualFactory({ param: '2d' }), memoryBacking(), { debug: true });
      await f.finish();
      game.play();
      const win = window.__ember!.timeRender({ seconds: 1, warmupFrames: 0 })!;
      for (let i = 0; i < 3; i++) game.tick(1000 + i * 16);
      vi.advanceTimersByTime(1000);
      expect(await win).toMatchObject({ frames: 3, gpuSynced: false, tier: null, drawCalls: 0, triangles: 0 });
    });

    it('timeRender closes early with the samples so far when the 3D view fails mid-window and 2D takes over', async () => {
      vi.spyOn(console, 'warn').mockImplementation(() => {});
      const { game, f } = setup(manualFactory(), memoryBacking(), { debug: true });
      const { r } = await f.finish();
      game.play();
      const win = window.__ember!.timeRender({ seconds: 30, warmupFrames: 0 })!;
      game.tick(1000);
      game.tick(1016);
      (r.render as Mock).mockImplementation(() => {
        throw new Error('shader link failed');
      });
      game.tick(1032);
      const res = await win;
      expect(res.frames).toBe(2);
      expect(Number.isNaN(res.meanMs)).toBe(false);
    });

    it('timeRender closes early when the view is swapped', async () => {
      const { game, f } = setup(manualFactory(), memoryBacking(), { debug: true });
      await f.finish();
      const win = window.__ember!.timeRender({ seconds: 30 })!;
      game.setView('2d');
      await expect(win).resolves.toMatchObject({ frames: 0 });
    });
  });

  describe('resource hygiene (M6)', () => {
    it('destroys every replaced renderer exactly once over ten 3D/2D swaps, one of them mid-load', async () => {
      const { game, f } = setup();
      game.setView('2d');
      const made = [fakeRenderer('3d')];
      f.loads[0]?.resolve({ renderer: made[0]!, notice: null });
      made.push((await f.finish()).r);
      for (let i = 1; i < 10; i++) {
        game.setView(i % 2 ? '3d' : '2d');
        made.push((await f.finish()).r);
      }
      const current = made.pop()!;
      expect(current.kind).toBe('3d');
      expect(current.destroy).not.toHaveBeenCalled();
      for (const r of made) expect(r.destroy).toHaveBeenCalledTimes(1);
    });

    it('leaves no timer behind after context loss, the 2D offer, a pending load and destroy', async () => {
      const { game, f } = setup();
      const { callbacks } = await f.finish();
      game.play();
      callbacks.onContextLost();
      vi.advanceTimersByTime(5100);
      game.continueIn2d();
      await f.finish();
      game.quitToTitle();
      game.setView('3d');
      game.destroy();
      expect(vi.getTimerCount()).toBe(0);
    });

    it('clears both view-loss timers when destroyed while the view is lost, and nothing fires afterwards', async () => {
      const { game, store, f } = setup();
      const { callbacks } = await f.finish();
      game.play();
      callbacks.onContextLost();
      const lost = store[0].viewLost;
      expect(lost).not.toBeNull();
      game.destroy();
      expect(vi.getTimerCount()).toBe(0);
      vi.advanceTimersByTime(10_000);
      expect(store[0].viewLost).toBe(lost);
    });

    it('installs one renderer and leaves no loading timer when the run restarts while the view is still loading', async () => {
      const { game, store, f } = setup();
      game.play();
      game.restart();
      game.restart();
      vi.advanceTimersByTime(5000);
      const { r } = await f.finish();
      expect(f.loads).toHaveLength(1);
      expect(store[0].screen).toBe('playing');
      expect(r.resetRun).toHaveBeenLastCalledWith(game.currentWorld);
      game.destroy();
      expect(r.destroy).toHaveBeenCalledTimes(1);
      expect(vi.getTimerCount()).toBe(0);
    });

    it('stops the frame loop and shows the error screen when a frame throws, with no unhandled rejection', async () => {
      const raf = vi.fn((_cb: FrameRequestCallback) => 7);
      const cancel = vi.fn();
      vi.stubGlobal('requestAnimationFrame', raf);
      vi.stubGlobal('cancelAnimationFrame', cancel);
      const err = vi.spyOn(console, 'error').mockImplementation(() => {});
      const { game, store, f } = setup(manualFactory({ param: '2d' }));
      const { r } = await f.finish();
      game.start();
      game.play();
      (r.render as Mock).mockImplementation(() => {
        throw new Error('boom');
      });
      const frame = raf.mock.calls[0]![0];
      expect(() => frame(16)).not.toThrow();
      expect(err).toHaveBeenCalled();
      expect(cancel).toHaveBeenCalledWith(7);
      expect(store[0].error).toBe('generic');
    });
  });

  describe('debug hook install (M6 criterion 15)', () => {
    afterEach(() => {
      delete window.__ember;
    });

    it('installs window.__ember synchronously in the constructor with ?debug=1, before any renderer loads', () => {
      delete window.__ember;
      const hook = () => window.__ember;
      const { f } = setup(manualFactory(), memoryBacking(), { debug: true });
      expect(hook()).toBeDefined();
      expect(hook()?.info()).toBeNull();
      expect(f.loads).toHaveLength(1);
    });
  });
});
