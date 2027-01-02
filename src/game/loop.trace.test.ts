import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AudioEngine } from '../audio/AudioEngine';
import { SIM } from '../config/rules/engine';
import { FakeAudioContext } from '../audio/fakeAudio';
import type { GameRenderer, RendererCallbacks } from '../render/types';
import type { World } from '../sim/world';
import { createAppStore, type AppStore } from '../ui/store';
import { Haptics } from './haptics';
import { GameController } from './loop';
import type { RendererFactory } from './rendererHost';
import { SafeStorage } from './storage';

/**
 * M6 WP-0 parity proof (decision 5): a seeded run with pause, hidden tab, context loss, restart, a too-slow report
 * and quit, recording every call the controller makes on the renderer, audio, haptics, store and storage, in order.
 * The pinned hash is the behaviour: a changed hash means a reordered fan-out. Re-pinned once in M9.975 (decision 15)
 * when the 2D swap became the too-slow notice; every other difference was ruled out entry by entry.
 */

type Entry = readonly unknown[];

/** Plain-data copy with numbers rounded to 1e-6 and object keys sorted (key order isn't behaviour). */
function plain(v: unknown, depth = 0): unknown {
  if (typeof v === 'number') return Number.isFinite(v) ? Math.round(v * 1e6) / 1e6 : String(v);
  if (typeof v === 'function') return '<fn>';
  if (v === null || typeof v !== 'object' || depth > 6) return v;
  if (Array.isArray(v)) return v.map((x) => plain(x, depth + 1));
  if (v instanceof Set || v instanceof Map) return `<${v.constructor.name}>`;
  const out: Record<string, unknown> = {};
  for (const k of Object.keys(v).sort()) out[k] = plain((v as Record<string, unknown>)[k], depth + 1);
  return out;
}

function fnv1a(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

function recordingStore(trace: Entry[]): AppStore {
  const [state, set] = createAppStore();
  const rec = ((...args: unknown[]) => {
    // A functional setter's result is the behaviour (e.g. the announcement text): resolve it against the current state.
    const last = args[args.length - 1];
    let shown: unknown = last;
    if (typeof last === 'function' && args.slice(0, -1).every((a) => typeof a === 'string')) {
      let cur: unknown = state;
      for (const k of args.slice(0, -1) as string[]) cur = (cur as Record<string, unknown>)[k];
      shown = (last as (p: unknown) => unknown)(cur);
    }
    trace.push(['store', ...args.slice(0, -1).map((a) => plain(a)), plain(shown)]);
    return (set as (...a: unknown[]) => void)(...args);
  }) as AppStore[1];
  return [state, rec];
}

function recordingRenderer(trace: Entry[]): GameRenderer {
  const log = (name: string, ...args: unknown[]): void => void trace.push([`r.${name}`, ...args.map((a) => plain(a))]);
  return {
    debugInfo: { zoom: 1, inset: -1, particles: 0, kind: '3d', tier: 'high' },
    render: (_w: World, mode, alpha, dt, frameMs) => log('render', mode, alpha, dt, frameMs),
    resetRun: (w: World) => log('resetRun', w.seed, w.steps),
    onEvent: (e) => log('onEvent', e),
    cue: (c) => log('cue', c),
    feelLevels: (speed) => log('feelLevels', speed),
    setFlags: (f) => log('setFlags', f),
    setTouchLayout: (touch) => log('setTouchLayout', touch),
    setQuality: (q) => log('setQuality', q),
    diagnostics: () => {
      throw new Error('the trace never reads diagnostics');
    },
    destroy: () => log('destroy'),
  };
}

const AUDIO_METHODS = ['unlock', 'setEnabled', 'setVolumes', 'preview', 'setPaused', 'setHidden', 'runOver', 'quit', 'startRun', 'duck', 'play', 'update', 'dispose'] as const;
const HAPTIC_METHODS = ['cue', 'sample', 'stop'] as const;

function spyMethods<T extends object>(proto: T, names: readonly (keyof T & string)[], tag: string, trace: Entry[]): void {
  for (const name of names) {
    const orig = proto[name] as unknown as (...a: unknown[]) => unknown;
    vi.spyOn(proto, name as never).mockImplementation(function (this: unknown, ...args: unknown[]) {
      trace.push([`${tag}.${name}`, ...args.map((a) => plain(a))]);
      return orig.apply(this, args);
    } as never);
  }
}

async function recordRun(): Promise<Entry[]> {
  const trace: Entry[] = [];
  spyMethods(AudioEngine.prototype, AUDIO_METHODS, 'audio', trace);
  spyMethods(Haptics.prototype, HAPTIC_METHODS, 'haptics', trace);
  const data = new Map<string, string>();
  const storage = new SafeStorage({
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => {
      trace.push(['storage', k, v]);
      data.set(k, v);
    },
  });
  const callbacks: RendererCallbacks[] = [];
  const factory: RendererFactory = {
    probe: () => true,
    load: (_host, opts) => {
      trace.push(['load', plain({ ...opts, callbacks: null })]);
      callbacks.push(opts.callbacks);
      return Promise.resolve(recordingRenderer(trace));
    },
  };
  const store = recordingStore(trace);
  const game = new GameController(store, { seed: 1, debug: true }, factory, storage);
  game.attachStage(document.createElement('div'));
  await vi.runOnlyPendingTimersAsync();
  game.start();

  let t = 1000;
  const frames = (seconds: number): void => {
    for (let i = 0; i < seconds * 60; i++) game.tick((t += 1000 / 60));
  };
  const plan = { refuge: 1, backburnOffset: 12, mode: 'stay', holdS: 1 } as const;
  const hook = window.__ember;
  if (!hook) throw new Error('no debug hook');
  const cb = (): RendererCallbacks => {
    const c = callbacks[callbacks.length - 1];
    if (!c) throw new Error('no renderer callbacks');
    return c;
  };

  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyX' }));
  hook.autopilot(plan);
  game.play();
  frames(8);
  game.pause();
  frames(1);
  game.resume();
  frames(4);
  const vis = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
  document.dispatchEvent(new Event('visibilitychange'));
  frames(1);
  vis.mockReturnValue('visible');
  document.dispatchEvent(new Event('visibilitychange'));
  game.resume();
  game.setVolume('effects', 40, false);
  game.setVolume('effects', 45, true);
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyM' }));
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyM' }));
  frames(4);
  cb().onContextLost();
  vi.advanceTimersByTime(1000);
  cb().onContextRestored();
  vi.advanceTimersByTime(3500);
  game.resume();
  frames(13);
  game.restart();
  hook.autopilot(plan);
  frames(5);
  cb().onTooSlow();
  game.setReducedMotion(true);
  game.setVibration(false);
  game.quitToTitle();
  await vi.runOnlyPendingTimersAsync();
  frames(0.5);
  game.play();
  frames(2);
  // No input: the fire catches the fox. Fast-forward to the run's end, then watch the run-over screen arrive.
  const res = hook.advance(300);
  trace.push(['advance', plain(res)]);
  // The rAF clock carries the fast-forwarded time from here on (FrameClock skew).
  t += res.steps * SIM.DT * 1000;
  frames(2);
  game.runAgain();
  frames(1);
  game.destroy();
  return trace;
}

describe('GameController call trace (M6 parity proof)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    // Toast copy variants and sound variation draw from Math.random: a fixed LCG makes the run repeatable.
    let r = 1;
    vi.spyOn(Math, 'random').mockImplementation(() => (r = Math.imul(r, 1664525) + 1013904223 >>> 0) / 2 ** 32);
    vi.stubGlobal('requestAnimationFrame', () => 1);
    vi.stubGlobal('cancelAnimationFrame', () => undefined);
    vi.stubGlobal(
      'AudioContext',
      class {
        constructor() {
          return new FakeAudioContext().asContext();
        }
      },
    );
  });
  afterEach(async () => {
    delete window.__ember;
    vi.useRealTimers();
    // The debug hook loads its timing chunk without awaiting it: let it land before the test's DOM is torn down.
    await vi.dynamicImportSettled();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('makes the same calls in the same order over a seeded run with pause, hidden tab, context loss, restart, too-slow report and quit', async () => {
    const trace = await recordRun();
    const count = (prefix: string): number => trace.filter((e) => String(e[0]).startsWith(prefix)).length;
    expect({
      entries: trace.length,
      store: count('store'),
      renderer: count('r.'),
      audio: count('audio.'),
      haptics: count('haptics.'),
      storage: count('storage'),
      hash: fnv1a(JSON.stringify(trace)),
    }).toEqual({ entries: 23261, store: 7436, renderer: 9369, audio: 6344, haptics: 84, storage: 26, hash: 'a3d9b331' }); // M9.98: a02c2884; only 7 audio.update waterPan signs moved (rock 2 is longer). Then b3d5069b: the rock pill counts to the crack (+13 m), so the run ends before "Rocks ahead" fires and "followersDanger" takes its slot. Then ecab0173 (19,494 entries): M13.5 decision 42's tuning (lower opening wind, closer streams) lets the scripted run go on longer
  }, 60_000);
});
