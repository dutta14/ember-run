import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RENDER } from '../config/look/camera';
import { t } from '../copy';
import type { GameRenderer, RendererCallbacks, RendererOptions } from '../render/types';
import { createAppStore, type AppStore } from '../ui/store';
import { GameController } from './loop';
import type { RendererFactory } from './rendererHost';
import { SETTINGS_KEY } from './settings';
import { SafeStorage, type KeyValueStore } from './storage';

import type { Mock } from 'vitest';
import type { World } from '../sim/world';
import type { QualitySetting } from '../render/types';

type FakeRenderer = GameRenderer & { destroy: Mock<() => void>; resetRun: Mock<(w: World) => void>; setQuality: Mock<(q: QualitySetting) => void> };

function fakeRenderer(): FakeRenderer {
  return {
    debugInfo: { zoom: 1, inset: -1, particles: 0, kind: '3d', tier: 'high' },
    render: vi.fn(),
    resetRun: vi.fn<(w: World) => void>(),
    onEvent: vi.fn(),
    setFlags: vi.fn(),
    setTouchLayout: vi.fn(),
    setQuality: vi.fn<(q: QualitySetting) => void>(),
    diagnostics: vi.fn(),
    destroy: vi.fn<() => void>(),
  } as unknown as FakeRenderer;
}

interface Pending {
  opts: RendererOptions;
  resolve(r: GameRenderer): void;
  reject(e: unknown): void;
}

/** A renderer factory whose WebGL 2 probe the test controls and whose loads settle only when the test says so. */
function manualFactory(opts: { webgl2?: boolean } = {}) {
  const state = { webgl2: opts.webgl2 ?? true, probes: 0 };
  const loads: Pending[] = [];
  const factory: RendererFactory = {
    probe: () => {
      state.probes++;
      return state.webgl2;
    },
    load: (_host, o) =>
      new Promise<GameRenderer>((resolve, reject) => {
        loads.push({ opts: o, resolve, reject });
      }),
  };
  /** Resolve the latest pending load with a fresh fake renderer. */
  const finish = async (): Promise<{ r: FakeRenderer; callbacks: RendererCallbacks }> => {
    const p = loads[loads.length - 1];
    if (!p) throw new Error('no pending load');
    const r = fakeRenderer();
    p.resolve(r);
    await vi.runOnlyPendingTimersAsync();
    return { r, callbacks: p.opts.callbacks };
  };
  /** Reject the latest pending load. */
  const fail = async (): Promise<void> => {
    const p = loads[loads.length - 1];
    if (!p) throw new Error('no pending load');
    p.reject(new Error('3D view could not start'));
    await vi.runOnlyPendingTimersAsync();
  };
  return { factory, loads, finish, fail, state };
}

function memoryBacking(): KeyValueStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
}

const brokenBacking: KeyValueStore = {
  getItem: () => {
    throw new Error('denied');
  },
  setItem: () => {
    throw new Error('denied');
  },
};

function setup<B extends KeyValueStore = KeyValueStore & { data: Map<string, string> }>(
  f = manualFactory(),
  backing: B = memoryBacking() as unknown as B,
  url: { debug?: boolean; catchup?: boolean } = {},
): { game: GameController; store: AppStore; f: ReturnType<typeof manualFactory>; backing: B } {
  const store = createAppStore();
  const game = new GameController(store, { seed: 7, debug: false, ...url }, f.factory, new SafeStorage(backing));
  game.attachStage(document.createElement('div'));
  return { game, store, f, backing };
}

const toastTexts = (store: AppStore): string[] => store[0].toasts.map((x) => x.text);
const NOTICES_KEY = 'emberrun.notices';
const storedSettings = (backing: { data: Map<string, string> }): Record<string, unknown> => JSON.parse(backing.data.get(SETTINGS_KEY) ?? '{}');

/** Step `frames` frames of 16.7 ms starting at `t0` ms; returns the last timestamp. */
function run(game: GameController, t0: number, frames = 120): number {
  let t = t0;
  for (let i = 0; i < frames; i++) game.tick((t += 16.7));
  return t;
}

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

    it('drops a run queued while loading and shows the error screen when the view cannot start', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      const { game, store, f } = setup();
      game.play();
      await f.fail();
      expect(store[0].error).toBe('webgl');
      expect(store[0].playPending).toBe(false);
      game.retryRenderer();
      await f.finish();
      expect(store[0].error).toBeNull();
      expect(store[0].screen).toBe('title');
    });

    it('marks the view as building from the start of the load until it is installed', async () => {
      const { store, f } = setup();
      expect(store[0].viewBuilding).toBe(true);
      await f.finish();
      expect(store[0].viewBuilding).toBe(false);
    });

    it('starts the 3D view with Auto allowed to report that Low is still too slow', () => {
      const { f } = setup();
      expect(f.loads[0]?.opts.autoFallback).toBe(true);
    });

    it('announces loading after a short delay and announces readiness when the view is up', async () => {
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
  });

  describe('the view cannot start', () => {
    it('shows the error screen without loading the 3D view when there is no WebGL 2', async () => {
      const { store, f } = setup(manualFactory({ webgl2: false }));
      await vi.runOnlyPendingTimersAsync();
      expect(store[0].error).toBe('webgl');
      expect(f.loads).toHaveLength(0);
      expect(store[0].viewBuilding).toBe(false);
      expect(store[0].loading).toBe('none');
    });

    it('shows the error screen when the 3D load throws or times out, and does not mark it as a failed retry', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      const { store, f } = setup();
      await f.fail();
      expect(store[0].error).toBe('webgl');
      expect(store[0].viewBuilding).toBe(false);
      expect(store[0].retryFailed).toBe(false);
    });

    it('checks for WebGL 2 again on Retry and closes the error screen once the view is up', async () => {
      const { game, store, f } = setup(manualFactory({ webgl2: false }));
      expect(f.state.probes).toBe(1);
      f.state.webgl2 = true;
      game.retryRenderer();
      expect(f.state.probes).toBe(2);
      expect(f.loads).toHaveLength(1);
      expect(store[0].viewBuilding).toBe(true);
      expect(store[0].error).toBe('webgl');
      await f.finish();
      expect(store[0].error).toBeNull();
      expect(store[0].viewBuilding).toBe(false);
      expect(store[0].screen).toBe('title');
    });

    it('marks a Retry that fails again and announces it once per press', () => {
      const { game, store } = setup(manualFactory({ webgl2: false }));
      game.retryRenderer();
      expect(store[0].error).toBe('webgl');
      expect(store[0].retryFailed).toBe(true);
      expect(store[0].announcement.text).toBe(t('error.webgl.retryFailed.sr'));
      const id = store[0].announcement.id;
      game.retryRenderer();
      expect(store[0].announcement).toEqual({ id: id + 1, text: t('error.webgl.retryFailed.sr') });
    });

    it('clears the failed mark as soon as Retry is pressed again', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      const { game, store, f } = setup();
      await f.fail();
      game.retryRenderer();
      await f.fail();
      expect(store[0].retryFailed).toBe(true);
      game.retryRenderer();
      expect(store[0].retryFailed).toBe(false);
      expect(store[0].viewBuilding).toBe(true);
    });

    it('ignores Retry while a view is already being built', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      const { game, f } = setup();
      await f.fail();
      game.retryRenderer();
      game.retryRenderer();
      expect(f.loads).toHaveLength(2);
    });
  });

  describe('view interrupted (context lost)', () => {
    async function playing() {
      const s = setup();
      const loaded = await s.f.finish();
      s.game.play();
      return { ...s, ...loaded };
    }

    async function lostForGood() {
      const s = await playing();
      s.game.tick(0);
      s.game.tick(200);
      s.callbacks.onContextLost();
      vi.advanceTimersByTime(5100);
      return s;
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

    it('offers Redraw when the view is not restored in time', async () => {
      const { store } = await lostForGood();
      expect(store[0].viewLost).toBe('final');
    });

    it('ignores a restore that arrives after the Redraw offer was shown', async () => {
      const { store, callbacks } = await lostForGood();
      callbacks.onContextRestored();
      expect(store[0].viewLost).toBe('final');
    });

    it('goes straight to the Redraw offer on a second interruption in the same cycle', async () => {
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

    it('Redraw rebuilds the view and keeps the same paused run, with the sim held until it is up', async () => {
      const { game, store, f, r } = await lostForGood();
      const world = game.currentWorld;
      const steps = world.steps;
      game.redraw();
      expect(store[0].viewLost).toBeNull();
      expect(r.destroy).toHaveBeenCalledTimes(1);
      expect(f.loads).toHaveLength(2);
      expect(store[0].viewBuilding).toBe(true);
      game.resume();
      expect(store[0].screen).toBe('paused');
      run(game, 1000);
      expect(world.steps).toBe(steps);
      const next = await f.finish();
      expect(next.r.resetRun).toHaveBeenCalledWith(world);
      expect(game.currentWorld).toBe(world);
      expect(world.steps).toBe(steps);
      expect(store[0].screen).toBe('paused');
      expect(store[0].viewBuilding).toBe(false);
      expect(store[0].announcement.text).toBe(t('view.restored.sr'));
      game.resume();
      game.tick(60_000);
      run(game, 60_000, 6);
      expect(world.steps).toBeGreaterThan(steps);
      expect(world.steps).toBeLessThanOrEqual(steps + 8);
    });

    it('starts the loss cycle again after a successful Redraw', async () => {
      const { game, store, f } = await lostForGood();
      game.redraw();
      const { callbacks } = await f.finish();
      game.resume();
      callbacks.onContextLost();
      expect(store[0].viewLost).toBe('lost');
    });

    it('shows the error screen when the Redraw build fails, and a later Retry brings back the same paused run', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      const { game, store, f } = await lostForGood();
      const world = game.currentWorld;
      const steps = world.steps;
      game.redraw();
      await f.fail();
      expect(store[0].error).toBe('webgl');
      expect(store[0].viewLost).toBeNull();
      game.retryRenderer();
      const { r } = await f.finish();
      expect(store[0].error).toBeNull();
      expect(store[0].screen).toBe('paused');
      expect(game.currentWorld).toBe(world);
      expect(world.steps).toBe(steps);
      expect(r.resetRun).toHaveBeenLastCalledWith(world);
    });

    it.each(['title', 'runOver'] as const)('Redraw on the %s screen rebuilds the view behind it and leaves the screen as it was', async (screen) => {
      const { game, store, f } = setup();
      const { callbacks } = await f.finish();
      if (screen === 'runOver') store[1]('screen', 'runOver');
      callbacks.onContextLost();
      expect(store[0].screen).toBe(screen);
      callbacks.onContextLost();
      expect(store[0].viewLost).toBe('final');
      game.redraw();
      await f.finish();
      expect(store[0].screen).toBe(screen);
      expect(store[0].announcement.text).toBe(t('loading.done.sr'));
    });

    it('does not use up the once-per-session frame rebuild', async () => {
      vi.spyOn(console, 'warn').mockImplementation(() => {});
      const { game, store, f } = await lostForGood();
      game.redraw();
      const { r } = await f.finish();
      game.resume();
      (r.render as Mock).mockImplementation(() => {
        throw new Error('shader link failed');
      });
      game.tick(90_000);
      expect(store[0].error).toBeNull();
      expect(f.loads).toHaveLength(3);
    });
  });

  describe('Auto on Low is still too slow', () => {
    async function slow(backing: KeyValueStore = memoryBacking()) {
      const s = setup(manualFactory(), backing);
      const loaded = await s.f.finish();
      s.game.play();
      loaded.callbacks.onTooSlow();
      return { ...s, ...loaded };
    }

    it('changes nothing about the view or the settings', async () => {
      const backing = memoryBacking();
      const { game, store, f, r } = await slow(backing);
      game.restart();
      run(game, 0, 10);
      expect(r.destroy).not.toHaveBeenCalled();
      expect(f.loads).toHaveLength(1);
      expect(store[0].quality).toBe('auto');
      expect(backing.data.has(SETTINGS_KEY)).toBe(false);
    });

    it('tells the player once, at the start of the next run, that Graphics are on the lightest level', async () => {
      const backing = memoryBacking();
      const { game, store } = await slow(backing);
      expect(toastTexts(store)).not.toContain(t('notice.lowest'));
      game.quitToTitle();
      expect(toastTexts(store)).not.toContain(t('notice.lowest'));
      game.play();
      expect(toastTexts(store)).toContain(t('notice.lowest'));
      game.tick(performance.now() + 16);
      expect(store[0].announcement.text).toBe(t('notice.lowest.sr'));
      expect(backing.data.get(NOTICES_KEY)).toBe('lowest');
      game.restart();
      expect(toastTexts(store)).not.toContain(t('notice.lowest'));
    });

    it('does not tell the player again in a later visit', async () => {
      const backing = memoryBacking();
      const first = await slow(backing);
      first.game.restart();
      const second = await slow(backing);
      second.game.restart();
      expect(toastTexts(second.store)).not.toContain(t('notice.lowest'));
    });

    it('ignores the retired fallback notices already recorded by older versions', async () => {
      const backing = memoryBacking();
      backing.data.set(NOTICES_KEY, 'fallback2d,fallbackSlow');
      const { game, store } = await slow(backing);
      game.restart();
      expect(toastTexts(store)).toContain(t('notice.lowest'));
      expect(backing.data.get(NOTICES_KEY)).toBe('fallback2d,fallbackSlow,lowest');
    });

    it('cancels the notice, without marking it shown, when the player picks a fixed level first', async () => {
      const backing = memoryBacking();
      const { game, store } = await slow(backing);
      game.pause();
      game.setQuality('medium');
      game.restart();
      expect(toastTexts(store)).not.toContain(t('notice.lowest'));
      expect(backing.data.has(NOTICES_KEY)).toBe(false);
    });

    it('shows the notice at most once per session when storage is unavailable', async () => {
      const { game, store, callbacks } = await slow(brokenBacking);
      game.restart();
      expect(toastTexts(store)).toContain(t('notice.lowest'));
      callbacks.onTooSlow();
      game.restart();
      expect(toastTexts(store)).not.toContain(t('notice.lowest'));
    });
  });

  describe('a saved 2D view', () => {
    const SAVED = { v: 1, reducedMotion: true, reducedFlash: true, quality: 'high', view: '2d', sound: false, volMaster: 70, volEffects: 50, volAmbience: 20, volMusic: 10, vibration: false };
    function saved(...args: [view?: unknown, notices?: string]) {
      const view = args.length > 0 ? args[0] : '2d';
      const notices = args[1];
      const backing = memoryBacking();
      backing.data.set(SETTINGS_KEY, JSON.stringify({ ...SAVED, view }));
      if (notices) backing.data.set(NOTICES_KEY, notices);
      return backing;
    }

    it('starts 3D on Graphics Low and leaves the stored record alone until the notice shows', async () => {
      const backing = saved();
      const { store, f } = setup(manualFactory(), backing);
      expect(store[0].quality).toBe('low');
      expect(f.loads[0]?.opts.quality).toBe('low');
      await f.finish();
      expect(backing.data.get(SETTINGS_KEY)).toBe(JSON.stringify(SAVED));
    });

    it('tells the player once, at the first run start, and then rewrites the record without the view', async () => {
      const backing = saved();
      const { game, store, f } = setup(manualFactory(), backing);
      await f.finish();
      expect(toastTexts(store)).toEqual([]);
      game.play();
      expect(toastTexts(store)).toContain(t('notice.retired2d'));
      game.tick(performance.now() + 16);
      expect(store[0].announcement.text).toBe(t('notice.retired2d.sr'));
      const { view: _view, ...rest } = SAVED;
      expect(storedSettings(backing)).toEqual({ ...rest, quality: 'low' });
      expect(backing.data.get(NOTICES_KEY)).toBe('retired2d');
      game.restart();
      expect(toastTexts(store)).not.toContain(t('notice.retired2d'));
    });

    it('rewrites the record without the view at the first settings save', async () => {
      const backing = saved();
      const { game } = setup(manualFactory(), backing);
      game.setVibration(true);
      const { view: _view, ...rest } = SAVED;
      expect(storedSettings(backing)).toEqual({ ...rest, quality: 'low', vibration: true });
    });

    it('migrates and tells a player who closed the game before starting a run on the next launch', async () => {
      const backing = saved();
      setup(manualFactory(), backing);
      const { game, store, f } = setup(manualFactory(), backing);
      await f.finish();
      expect(store[0].quality).toBe('low');
      game.play();
      expect(toastTexts(store)).toContain(t('notice.retired2d'));
    });

    it('sets Low but shows no notice when it was already shown', async () => {
      const { game, store, f } = setup(manualFactory(), saved('2d', 'retired2d'));
      await f.finish();
      game.play();
      expect(store[0].quality).toBe('low');
      expect(toastTexts(store)).not.toContain(t('notice.retired2d'));
    });

    it.each([['3d'], [null], [undefined], ['flat']])('keeps the stored quality and shows nothing for a stored view of %s', async (view) => {
      const { game, store, f } = setup(manualFactory(), saved(view));
      await f.finish();
      game.play();
      expect(store[0].quality).toBe('high');
      expect(toastTexts(store)).toEqual([]);
    });

    it('shows the 2D notice first and the lightest-level notice at the following run start', async () => {
      const { game, store, f } = setup(manualFactory(), saved());
      const { callbacks } = await f.finish();
      callbacks.onTooSlow();
      game.play();
      expect(toastTexts(store)).toContain(t('notice.retired2d'));
      expect(toastTexts(store)).not.toContain(t('notice.lowest'));
      game.restart();
      expect(toastTexts(store)).toContain(t('notice.lowest'));
    });
  });

  describe('settings', () => {
    it('applies a quality change to the running view immediately and saves it', async () => {
      const backing = memoryBacking();
      const { game, store, f } = setup(manualFactory(), backing);
      const { r } = await f.finish();
      game.play();
      game.pause();
      game.setQuality('low');
      expect(r.setQuality).toHaveBeenCalledWith('low');
      expect(store[0].quality).toBe('low');
      expect(storedSettings(backing).quality).toBe('low');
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
      const store = createAppStore();
      const game = new GameController(store, { seed: 7, debug: false }, manualFactory().factory, new SafeStorage(brokenBacking));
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

  describe('a 3D frame throws', () => {
    function throwingOnRender(r: FakeRenderer): void {
      (r.render as Mock).mockImplementation(() => {
        throw new Error('shader link failed');
      });
    }

    it('rebuilds the view once, quietly, and the run carries on without pausing', async () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const { game, store, f } = setup();
      const { r } = await f.finish();
      game.play();
      throwingOnRender(r);
      game.tick(0);
      expect(warn).toHaveBeenCalledTimes(1);
      expect(r.destroy).toHaveBeenCalledTimes(1);
      expect(f.loads).toHaveLength(2);
      expect(store[0].error).toBeNull();
      expect(store[0].screen).toBe('playing');
      run(game, 0);
      expect(game.currentWorld.steps).toBe(0);
      const world = game.currentWorld;
      const { r: r2 } = await f.finish();
      expect(r2.resetRun).toHaveBeenCalledWith(world);
      expect(toastTexts(store)).toEqual([]);
      expect(store[0].screen).toBe('playing');
      game.tick(10_000);
      run(game, 10_000, 6);
      expect(game.currentWorld.steps).toBeGreaterThan(0);
    });

    it('shows the generic error screen on a second frame throw in the session', async () => {
      vi.spyOn(console, 'warn').mockImplementation(() => {});
      const { game, f } = setup();
      const { r } = await f.finish();
      throwingOnRender(r);
      game.tick(0);
      const { r: r2 } = await f.finish();
      throwingOnRender(r2);
      expect(() => game.tick(16)).toThrow('shader link failed');
      expect(f.loads).toHaveLength(2);
    });

    it('shows the generic error screen when the rebuild itself fails', async () => {
      vi.spyOn(console, 'warn').mockImplementation(() => {});
      vi.spyOn(console, 'error').mockImplementation(() => {});
      const { game, store, f } = setup();
      const { r } = await f.finish();
      throwingOnRender(r);
      game.tick(0);
      await f.fail();
      expect(store[0].error).toBe('generic');
    });

    it('does not use up the Redraw after a context loss', async () => {
      vi.spyOn(console, 'warn').mockImplementation(() => {});
      const { game, store, f } = setup();
      const { r } = await f.finish();
      game.play();
      throwingOnRender(r);
      game.tick(0);
      const { callbacks } = await f.finish();
      callbacks.onContextLost();
      callbacks.onContextLost();
      game.redraw();
      await f.finish();
      expect(store[0].error).toBeNull();
      expect(store[0].screen).toBe('paused');
    });
  });

  it('destroys a renderer that finishes loading after the controller was destroyed', async () => {
    const { game, f } = setup();
    game.destroy();
    const { r } = await f.finish();
    expect(r.destroy).toHaveBeenCalledTimes(1);
  });

  it('keeps exactly one renderer when Redraw is pressed while a load is still in flight', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { game, f } = setup();
    const { r: first, callbacks } = await f.finish();
    callbacks.onContextLost();
    callbacks.onContextLost();
    game.redraw();
    callbacks.onContextLost();
    callbacks.onContextLost();
    game.redraw();
    expect(first.destroy).toHaveBeenCalledTimes(1);
    const stale = fakeRenderer();
    f.loads[1]?.resolve(stale);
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
      const { f } = setup(manualFactory(), memoryBacking(), { debug: true });
      const { r } = await f.finish();
      const snap = { kind: '3d' };
      (r.diagnostics as Mock).mockReturnValue(snap);
      expect(window.__ember!.diagnostics()).toBe(snap);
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

    it('timeRender closes early with the samples so far when a frame throws mid-window and the view is rebuilt', async () => {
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

    it('timeRender closes early when the view is redrawn', async () => {
      const { game, f } = setup(manualFactory(), memoryBacking(), { debug: true });
      const { callbacks } = await f.finish();
      const win = window.__ember!.timeRender({ seconds: 30 })!;
      callbacks.onContextLost();
      callbacks.onContextLost();
      game.redraw();
      await expect(win).resolves.toMatchObject({ frames: 0 });
    });
  });

  describe('resource hygiene (M6)', () => {
    it('destroys every replaced renderer exactly once over ten redraws, one of them mid-load', async () => {
      const { game, f } = setup();
      const lose = (cb: RendererCallbacks): void => {
        cb.onContextLost();
        cb.onContextLost();
      };
      const first = fakeRenderer();
      lose(f.loads[0]!.opts.callbacks);
      game.redraw();
      f.loads[0]?.resolve(first);
      const made = [first, (await f.finish()).r];
      for (let i = 1; i < 10; i++) {
        lose(f.loads.at(-1)!.opts.callbacks);
        game.redraw();
        made.push((await f.finish()).r);
      }
      const current = made.pop()!;
      expect(current.destroy).not.toHaveBeenCalled();
      for (const r of made) expect(r.destroy).toHaveBeenCalledTimes(1);
    });

    it('leaves no timer behind after context loss, Redraw, a pending load and destroy', async () => {
      const { game, f } = setup();
      const { callbacks } = await f.finish();
      game.play();
      callbacks.onContextLost();
      vi.advanceTimersByTime(5100);
      game.redraw();
      vi.advanceTimersByTime(350);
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

    it('stops the frame loop and shows the error screen when a frame throws again after the rebuild, with no unhandled rejection', async () => {
      const raf = vi.fn((_cb: FrameRequestCallback) => 7);
      const cancel = vi.fn();
      vi.stubGlobal('requestAnimationFrame', raf);
      vi.stubGlobal('cancelAnimationFrame', cancel);
      vi.spyOn(console, 'warn').mockImplementation(() => {});
      const err = vi.spyOn(console, 'error').mockImplementation(() => {});
      const { game, store, f } = setup();
      const { r } = await f.finish();
      game.start();
      game.play();
      (r.render as Mock).mockImplementation(() => {
        throw new Error('boom');
      });
      game.tick(0);
      const { r: r2 } = await f.finish();
      (r2.render as Mock).mockImplementation(() => {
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
