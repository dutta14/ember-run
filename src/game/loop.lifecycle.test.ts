import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeAudioContext } from '../audio/fakeAudio';
import { AUDIO } from '../config/sound/mix';
import { MUSIC } from '../config/sound/music';
import { createAppStore } from '../ui/store';
import { GameController } from './loop';
import { SafeStorage, type KeyValueStore } from './storage';

function memoryBacking(): KeyValueStore {
  const data = new Map<string, string>();
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
}

function controller(debug = false): GameController {
  return new GameController(createAppStore(), { seed: 7, debug }, null, new SafeStorage(memoryBacking()));
}

/** Counts listeners still attached to `window`, `document` and every media query handed out. */
function trackListeners(): () => number {
  const live = new Set<string>();
  const ids = new WeakMap<object, number>();
  let next = 0;
  const key = (target: string, type: string, fn: unknown): string => {
    const f = fn as object;
    if (!ids.has(f)) ids.set(f, next++);
    return `${target}:${type}:${ids.get(f)}`;
  };
  const watch = (target: string, obj: { addEventListener: unknown; removeEventListener: unknown }): void => {
    const add = obj.addEventListener as (this: unknown, ...a: unknown[]) => void;
    const remove = obj.removeEventListener as (this: unknown, ...a: unknown[]) => void;
    vi.spyOn(obj as EventTarget, 'addEventListener').mockImplementation(function (this: unknown, type, fn, opts) {
      live.add(key(target, type, fn));
      add.call(this, type, fn, opts);
    });
    vi.spyOn(obj as EventTarget, 'removeEventListener').mockImplementation(function (this: unknown, type, fn, opts) {
      live.delete(key(target, type, fn));
      remove.call(this, type, fn, opts);
    });
  };
  watch('window', window);
  watch('document', document);
  let queries = 0;
  vi.stubGlobal('matchMedia', (query: string): MediaQueryList => {
    const mql = new EventTarget() as MediaQueryList;
    Object.assign(mql, { matches: false, media: query, onchange: null });
    watch(`mql${queries++}`, mql);
    return mql;
  });
  return () => live.size;
}

describe('GameController resource hygiene (M6)', () => {
  beforeEach(() => {
    vi.stubGlobal('requestAnimationFrame', () => 1);
    vi.stubGlobal('cancelAnimationFrame', () => undefined);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('keeps the listener count flat over 20 restarts and a quit, and removes every listener on destroy', () => {
    const active = trackListeners();
    const game = controller();
    game.start();
    const afterStart = active();
    expect(afterStart).toBeGreaterThan(0);
    game.play();
    for (let i = 0; i < 20; i++) {
      game.tick(i * 1000);
      game.restart();
    }
    game.quitToTitle();
    expect(active()).toBe(afterStart);
    game.destroy();
    expect(active()).toBe(0);
  });

  it('keeps one audio context and no stray nodes over 20 restarts, and closes the context on destroy', () => {
    const fakes: FakeAudioContext[] = [];
    vi.stubGlobal(
      'AudioContext',
      class {
        constructor() {
          const f = new FakeAudioContext();
          fakes.push(f);
          return f.asContext();
        }
      },
    );
    const game = controller(true);
    game.start();
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyX' }));
    const ctx = fakes[0];
    if (!ctx) throw new Error('no audio context');
    let t = 0;
    const run = (): void => {
      for (let i = 0; i < 180; i++) {
        t += 1000 / 60;
        ctx.currentTime += 1 / 60;
        game.tick(t);
      }
    };
    game.play();
    run();
    game.restart();
    // Music plays on across restarts, so the engine's node total follows the music phase. A leak shows as
    // context nodes the engine no longer accounts for, or as a growing pool.
    const run1 = window.__ember!.audio()!;
    const untracked = ctx.live.size - run1.nodes;
    for (let i = 0; i < 20; i++) {
      run();
      game.restart();
      const c = window.__ember!.audio()!;
      expect(c.contexts).toBe(1);
      expect(ctx.live.size - c.nodes).toBe(untracked);
      expect(c.beds).toBe(run1.beds);
      expect(c.voices).toBeLessThanOrEqual(AUDIO.MAX_VOICES);
      expect(c.musicVoices).toBeLessThanOrEqual(MUSIC.MAX_VOICES);
    }
    expect(fakes).toHaveLength(1);
    game.destroy();
    expect(ctx.state).toBe('closed');
  });

  it('creates no audio context across restarts when sound was never unlocked, and destroy does not create one', () => {
    const made = vi.fn();
    vi.stubGlobal(
      'AudioContext',
      class {
        constructor() {
          made();
          return new FakeAudioContext().asContext();
        }
      },
    );
    const game = controller(true);
    game.start();
    game.play();
    for (let i = 0; i < 5; i++) {
      game.tick(i * 100);
      game.restart();
    }
    game.quitToTitle();
    expect(window.__ember!.audio()!.contexts).toBe(0);
    game.destroy();
    expect(made).not.toHaveBeenCalled();
  });

  it('keeps audio muted and one context when the run restarts while the tab is hidden', () => {
    const fakes: FakeAudioContext[] = [];
    vi.stubGlobal(
      'AudioContext',
      class {
        constructor() {
          const f = new FakeAudioContext();
          fakes.push(f);
          return f.asContext();
        }
      },
    );
    const game = controller(true);
    game.start();
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyX' }));
    game.play();
    game.tick(16);
    const vis = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    document.dispatchEvent(new Event('visibilitychange'));
    expect(fakes[0]?.state).toBe('suspended');
    game.restart();
    for (let i = 2; i < 30; i++) game.tick(i * 16);
    expect(fakes[0]?.state).toBe('suspended');
    expect(window.__ember!.audio()!.contexts).toBe(1);
    vis.mockReturnValue('visible');
    document.dispatchEvent(new Event('visibilitychange'));
    expect(fakes[0]?.state).toBe('running');
    expect(fakes).toHaveLength(1);
    game.destroy();
  });

  it('treats a second destroy as a no-op', () => {
    const game = controller(true);
    game.start();
    game.play();
    game.tick(16);
    game.destroy();
    expect(() => game.destroy()).not.toThrow();
  });
});
