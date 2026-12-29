import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { RENDER3D } from '../config/look/camera';
import { loadRenderer, probeWebGL2 } from './createRenderer';
import type { GameRenderer, RendererOptions } from './types';

const mocks = vi.hoisted(() => ({ threeCreate: vi.fn() as Mock }));

vi.mock('./three/ThreeRenderer', () => ({ ThreeRenderer: { create: (...a: unknown[]) => mocks.threeCreate(...a) } }));

function fake(): GameRenderer & { destroy: Mock<() => void> } {
  return {
    debugInfo: { zoom: 1, inset: -1, particles: 0, kind: '3d' },
    render: vi.fn(),
    resetRun: vi.fn(),
    onEvent: vi.fn(),
    setFlags: vi.fn(),
    setTouchLayout: vi.fn(),
    diagnostics: vi.fn(),
    destroy: vi.fn<() => void>(),
  } as unknown as GameRenderer & { destroy: Mock<() => void> };
}

const opts: RendererOptions = {
  quality: 'auto',
  flags: { reducedMotion: false, reducedFlash: false },
  autoFallback: true,
  callbacks: { onTooSlow: vi.fn(), onContextLost: vi.fn(), onContextRestored: vi.fn(), onTierChange: vi.fn() },
};

describe('loadRenderer', () => {
  // A fresh mock per test: resetting the shared one in place broke the async cases under Vitest 5.
  beforeEach(() => {
    mocks.threeCreate = vi.fn();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('resolves with the 3D view when it starts inside the timeout', async () => {
    vi.useFakeTimers();
    const r = fake();
    let finish: (r: GameRenderer) => void = () => {};
    mocks.threeCreate.mockImplementation(() => new Promise<GameRenderer>((res) => (finish = res)));
    const p = loadRenderer(document.createElement('div'), opts);
    await vi.advanceTimersByTimeAsync(RENDER3D.LOAD_TIMEOUT_MS - 100);
    finish(r);
    await expect(p).resolves.toBe(r);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('rejects when the 3D view throws while starting, so the host can show the error screen', async () => {
    mocks.threeCreate.mockRejectedValue(new Error('shader compile failed'));
    await expect(loadRenderer(document.createElement('div'), opts)).rejects.toThrow('shader compile failed');
  });

  it('rejects when the 3D chunk fails to download', async () => {
    mocks.threeCreate.mockImplementation(() => {
      throw new Error('Failed to fetch dynamically imported module');
    });
    await expect(loadRenderer(document.createElement('div'), opts)).rejects.toThrow('Failed to fetch');
  });

  it('rejects and aborts the half-built view when the 3D view has not loaded within the timeout', async () => {
    vi.useFakeTimers();
    let signal: AbortSignal | undefined;
    mocks.threeCreate.mockImplementation((_h: HTMLElement, _o: RendererOptions, s: AbortSignal) => {
      signal = s;
      return new Promise(() => {});
    });
    const p = loadRenderer(document.createElement('div'), opts);
    const settled = expect(p).rejects.toThrow('took too long');
    await vi.advanceTimersByTimeAsync(0);
    expect(signal?.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(RENDER3D.LOAD_TIMEOUT_MS + 1);
    await settled;
    expect(signal?.aborted).toBe(true);
  });

  it('destroys a 3D view that finishes loading after the timeout', async () => {
    vi.useFakeTimers();
    const late = fake();
    let finish: (r: GameRenderer) => void = () => {};
    mocks.threeCreate.mockImplementation(() => new Promise<GameRenderer>((res) => (finish = res)));
    const p = loadRenderer(document.createElement('div'), opts);
    const settled = expect(p).rejects.toThrow();
    await vi.advanceTimersByTimeAsync(RENDER3D.LOAD_TIMEOUT_MS + 1);
    await settled;
    finish(late);
    await vi.advanceTimersByTimeAsync(0);
    expect(late.destroy).toHaveBeenCalledTimes(1);
  });
});

describe('probeWebGL2', () => {
  afterEach(() => vi.restoreAllMocks());

  function stubContext(ctx: unknown | (() => never)) {
    const created: HTMLCanvasElement[] = [];
    const orig = document.createElement.bind(document);
    vi.spyOn(document, 'createElement').mockImplementation(((tag: string) => {
      const el = orig(tag);
      if (tag === 'canvas') {
        created.push(el as HTMLCanvasElement);
        (el as HTMLCanvasElement).getContext = (() => (typeof ctx === 'function' ? (ctx as () => never)() : ctx)) as HTMLCanvasElement['getContext'];
      }
      return el;
    }) as typeof document.createElement);
    return created;
  }

  it('reports WebGL2 available and releases the probe context', async () => {
    const loseContext = vi.fn();
    const created = stubContext({ isContextLost: () => false, getExtension: () => ({ loseContext }) });
    expect(probeWebGL2()).toBe(true);
    expect(loseContext).toHaveBeenCalledTimes(1);
    expect(created[0]?.isConnected).toBe(false);
  });

  it('reports WebGL2 unavailable when the context is null', async () => {
    stubContext(null);
    expect(probeWebGL2()).toBe(false);
  });

  it('reports WebGL2 unavailable when getContext throws', async () => {
    stubContext(() => {
      throw new Error('blocked');
    });
    expect(probeWebGL2()).toBe(false);
  });

  it('reports WebGL2 unavailable when the new context is already lost', async () => {
    stubContext({ isContextLost: () => true, getExtension: () => null });
    expect(probeWebGL2()).toBe(false);
  });

  it('still reports WebGL2 available when the lose-context extension is missing', async () => {
    stubContext({ isContextLost: () => false, getExtension: () => null });
    expect(probeWebGL2()).toBe(true);
  });
});
