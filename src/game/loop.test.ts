import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AUDIO, SIM } from '../config';
import { FakeAudioContext } from '../audio/fakeAudio';
import { RIGHT, press } from '../sim/testHelpers';
import { createAppStore, type AppStore } from '../ui/store';
import { GameController, parseUrlOptions, type UrlOptions } from './loop';
import { SafeStorage, type KeyValueStore } from './storage';

describe('parseUrlOptions', () => {
  it('uses a random seed and no debug overlay by default', () => {
    expect(parseUrlOptions('')).toEqual({ seed: null, debug: false });
  });

  it('reads a fixed seed and the debug flag', () => {
    expect(parseUrlOptions('?seed=12345&debug=1')).toEqual({ seed: 12345, debug: true });
  });

  it('coerces seeds to unsigned 32-bit integers', () => {
    expect(parseUrlOptions('?seed=-1').seed).toBe(0xffffffff);
  });

  it('ignores a non-numeric seed', () => {
    expect(parseUrlOptions('?seed=abc').seed).toBeNull();
  });

  it('reads ?catchup=1 only together with ?debug=1', () => {
    expect(parseUrlOptions('?debug=1&catchup=1').catchup).toBe(true);
    expect(parseUrlOptions('?catchup=1').catchup).toBeUndefined();
  });
});

const LEFT = press({ left: true });

function memoryBacking(): KeyValueStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
}

function controller(url: Partial<UrlOptions> = {}, backing: KeyValueStore | null = memoryBacking()): { game: GameController; store: AppStore } {
  const store = createAppStore();
  const game = new GameController(store, { seed: 7, debug: false, ...url }, null, new SafeStorage(backing));
  return { game, store };
}

/** Tick at 60 fps from `from` for `n` frames; returns the time of the last frame. */
function frames(game: GameController, from: number, n: number): number {
  let t = from;
  for (let i = 0; i < n; i++) {
    t = from + (i * 1000) / 60;
    game.tick(t);
  }
  return t;
}

describe('GameController', () => {
  beforeEach(() => {
    vi.stubGlobal('requestAnimationFrame', () => 1);
    vi.stubGlobal('cancelAnimationFrame', () => undefined);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('auto-pauses and releases held keys when the window loses focus', () => {
    const { game, store } = controller();
    game.start();
    game.play();
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowLeft' }));
    window.dispatchEvent(new Event('blur'));
    expect(store[0].screen).toBe('paused');
    expect(store[0].autoPaused).toBe(true);
    expect(game.heldKeys().size).toBe(0);
    game.destroy();
  });

  it('auto-pauses when the tab becomes hidden', () => {
    const { game, store } = controller();
    game.start();
    game.play();
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    document.dispatchEvent(new Event('visibilitychange'));
    expect(store[0].screen).toBe('paused');
    game.destroy();
  });

  it('ignores the pause key on the title screen', () => {
    const { game, store } = controller();
    game.start();
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' }));
    expect(store[0].screen).toBe('title');
    game.destroy();
  });

  it('does not feed a key the title already consumed into the run it started', () => {
    const { game } = controller();
    game.start();
    const onTitleKey = (e: KeyboardEvent): void => {
      e.preventDefault();
      game.play();
    };
    window.addEventListener('keydown', onTitleKey, { capture: true });
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', cancelable: true }));
    window.removeEventListener('keydown', onTitleKey, { capture: true });
    expect(game.heldKeys().has('Space')).toBe(false);
    game.destroy();
  });

  it('times the paused audio suspend in real seconds on a 144 Hz display', () => {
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
    const { game } = controller();
    game.start();
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyX' }));
    const ctx = fakes[0];
    if (!ctx) throw new Error('no audio context');
    game.play();
    game.pause();
    const hz = 144;
    const tick = (from: number, seconds: number): number => {
      let t = from;
      for (let i = 0; i < seconds * hz; i++) {
        t += 1000 / hz;
        ctx.currentTime += 1 / hz;
        game.tick(t);
      }
      return t;
    };
    const t = tick(0, AUDIO.PAUSE_SUSPEND_S - 2);
    expect(ctx.state).toBe('running');
    tick(t, 3);
    expect(ctx.state).toBe('suspended');
    game.destroy();
  });

  it('does not advance the simulation while paused', () => {
    const { game } = controller();
    game.play();
    const t = frames(game, 0, 10);
    game.pause();
    const steps = game.currentWorld.steps;
    frames(game, t + 16, 60);
    expect(game.currentWorld.steps).toBe(steps);
  });

  it('does not catch up on the time spent paused after resuming', () => {
    const { game } = controller();
    game.play();
    frames(game, 0, 10);
    game.pause();
    game.resume();
    const steps = game.currentWorld.steps;
    game.tick(60_000);
    expect(game.currentWorld.steps).toBe(steps);
  });

  it('runs at most five simulation steps in one long frame', () => {
    const { game } = controller();
    game.play();
    game.tick(0);
    game.tick(1000);
    expect(game.currentWorld.steps).toBe(SIM.MAX_STEPS_PER_FRAME);
  });

  it('the debug onStep hook sees every sim step of a long frame', () => {
    const { game } = controller({ debug: true });
    const seen: number[] = [];
    window.__ember!.onStep((w) => seen.push(w.steps));
    game.play();
    game.tick(0);
    game.tick(1000);
    expect(seen).toEqual([1, 2, 3, 4, 5]);
    window.__ember!.onStep(null);
    game.tick(1100);
    expect(seen).toHaveLength(5);
  });

  it('a pause raised during a step stops the rest of that frame', () => {
    const { game } = controller({ debug: true });
    window.__ember!.onStep((w) => {
      if (w.steps === 3) game.pause();
    });
    game.play();
    game.tick(0);
    game.tick(1000);
    window.__ember!.onStep(null);
    expect(game.currentWorld.steps).toBe(3);
  });

  it('with catchup keeps real time through a three-second frame', () => {
    const { game } = controller({ debug: true, catchup: true });
    game.play();
    game.tick(0);
    game.tick(3000);
    // Three seconds of 1/60 s steps; float rounding can leave the last step in the accumulator.
    expect(game.currentWorld.steps).toBeGreaterThanOrEqual(179);
  });

  describe('debug advance (E2E fast-forward)', () => {
    const plan = { refuge: 1, backburnOffset: 12, mode: 'stay', holdS: 1 } as const;

    it('reaches the same world as playing the frames, step for step', () => {
      const a = controller({ seed: 1, debug: true, catchup: true });
      window.__ember!.autopilot(plan);
      a.game.play();
      expect(window.__ember!.advance(30)).toEqual({ steps: 1800, reason: 'time' });
      const fast = a.game.currentWorld;

      const b = controller({ seed: 1, debug: true, catchup: true });
      window.__ember!.autopilot(plan);
      b.game.play();
      let t = 0;
      b.game.tick(t);
      while (b.game.currentWorld.steps < 1800) b.game.tick((t += 1000 / 60));
      const played = b.game.currentWorld;

      expect(played.steps).toBe(1800);
      expect(fast.fox.x).toBe(played.fox.x);
      expect(fast.fire.frontX).toBe(played.fire.frontX);
      expect(fast.snapshot().following).toBe(played.snapshot().following);
    });

    it('stops on the step `until` first holds and can pause there', () => {
      const { game, store } = controller({ debug: true, catchup: true });
      game.play();
      const r = window.__ember!.advance(60, { until: (w) => w.steps === 300, pause: true });
      expect(r).toEqual({ steps: 300, reason: 'until' });
      expect(store[0].screen).toBe('paused');
      game.tick(100_000);
      expect(game.currentWorld.steps).toBe(300);
    });

    it('stops when an onStep tap pauses the game', () => {
      const { game } = controller({ debug: true, catchup: true });
      window.__ember!.onStep((w) => {
        if (w.steps === 50) game.pause();
      });
      game.play();
      expect(window.__ember!.advance(10)).toEqual({ steps: 50, reason: 'paused' });
      window.__ember!.onStep(null);
    });

    it('does nothing on the title screen', () => {
      controller({ debug: true, catchup: true });
      expect(window.__ember!.advance(10)).toEqual({ steps: 0, reason: 'notRunning' });
    });

    it('moves the frame clock on, so the next frame runs only real time', () => {
      const { game } = controller({ debug: true, catchup: true });
      game.play();
      game.tick(1000);
      window.__ember!.advance(20);
      const steps = game.currentWorld.steps;
      // The rAF loop adds the skipped time to its timestamps: 1 s of real time later is 1 s of sim, not 21 s.
      game.tick(2000 + 20_000);
      expect(game.currentWorld.steps - steps).toBeGreaterThanOrEqual(59);
      expect(game.currentWorld.steps - steps).toBeLessThanOrEqual(61);
    });
  });

  it('uses the ?seed value for every run, including restarts', () => {
    const { game } = controller({ seed: 4242 });
    game.play();
    frames(game, 0, 5);
    expect(game.currentWorld.seed).toBe(4242);
    game.restart();
    expect(game.currentWorld.seed).toBe(4242);
  });

  it('keeps settings across controller instances sharing storage', () => {
    const backing = memoryBacking();
    controller({}, backing).game.setReducedFlash(true);
    const { store } = controller({}, backing);
    expect(store[0].reducedFlash).toBe(true);
  });

  it('flags storage as unavailable when localStorage throws', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const broken: KeyValueStore = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('denied');
      },
    };
    const { game, store } = controller({}, broken);
    expect(store[0].storageOk).toBe(false);
    game.setReducedFlash(true);
    expect(store[0].reducedFlash).toBe(true);
  });

  it('records a new best when a run ends', () => {
    const { game, store } = controller();
    game.play();
    const w = game.currentWorld;
    for (let i = 0; i < 300; i++) w.step(RIGHT);
    for (let i = 0; i < 120 * 60 && !w.over; i++) w.step(LEFT);
    frames(game, 0, 3);
    expect(w.over).not.toBeNull();
    expect(store[0].bestDistance).toBeGreaterThan(0);
  });

  it('does not record a best when quitting to the title mid-run', () => {
    const { game, store } = controller();
    game.play();
    frames(game, 0, 120);
    game.quitToTitle();
    expect(store[0].bestDistance).toBe(0);
  });

  it('shows the same fire gap in the debug overlay as the HUD', () => {
    const { game, store } = controller({ debug: true });
    game.play();
    frames(game, 0, 31);
    const gap = Number(/gap (-?[\d.]+)/.exec(store[0].debug ?? '')?.[1]);
    expect(gap).toBeCloseTo(game.currentWorld.snapshot().fireGap, 1);
  });

  it('freezes the HUD on the exact paused state', () => {
    const { game, store } = controller();
    game.play();
    frames(game, 0, 3);
    game.pause();
    const s = game.currentWorld.snapshot();
    expect(store[0].hud.fireGap).toBeCloseTo(s.fireGap, 6);
    expect(store[0].hud.distance).toBe(s.distance);
  });
});
