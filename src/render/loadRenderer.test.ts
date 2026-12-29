import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { RENDER3D } from '../config/look/camera';
import type { GameRenderer, RendererKind } from './types';
import type { RendererOptions } from './types';

const mocks = vi.hoisted(() => ({
  threeImported: 0,
  pixiImported: 0,
  threeCreate: vi.fn(),
  pixiCreate: vi.fn(),
}));

vi.mock('./three/ThreeRenderer', () => {
  mocks.threeImported++;
  return { ThreeRenderer: { create: mocks.threeCreate } };
});
vi.mock('./pixi/Renderer', () => {
  mocks.pixiImported++;
  return { Renderer: { create: mocks.pixiCreate } };
});

function fake(kind: RendererKind): GameRenderer & { destroy: Mock<() => void> } {
  return {
    kind,
    debugInfo: { zoom: 1, inset: -1, particles: 0, kind },
    render: vi.fn(),
    resetRun: vi.fn(),
    onEvent: vi.fn(),
    setFlags: vi.fn(),
    setTouchLayout: vi.fn(),
    diagnostics: vi.fn(() => ({ kind: '2d' as const })),
    destroy: vi.fn<() => void>(),
  };
}

const opts: RendererOptions = {
  quality: 'auto',
  flags: { reducedMotion: false, reducedFlash: false },
  autoFallback: true,
  callbacks: { onFallbackRequest: vi.fn(), onContextLost: vi.fn(), onContextRestored: vi.fn(), onTierChange: vi.fn() },
};

async function freshModule() {
  vi.resetModules();
  mocks.threeImported = 0;
  mocks.pixiImported = 0;
  return import('./createRenderer');
}

describe('loadRenderer', () => {
  beforeEach(() => {
    mocks.threeCreate.mockReset();
    mocks.pixiCreate.mockReset();
    mocks.pixiCreate.mockImplementation(async () => fake('2d'));
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('never imports the 3D renderer module on the 2D path', async () => {
    const { loadRenderer } = await freshModule();
    const res = await loadRenderer(document.createElement('div'), '2d', opts);
    expect(res.renderer.kind).toBe('2d');
    expect(res.notice).toBeNull();
    expect(mocks.threeImported).toBe(0);
    expect(mocks.pixiImported).toBe(1);
  });

  it('never imports the 2D renderer module when the 3D view starts', async () => {
    const { loadRenderer } = await freshModule();
    mocks.threeCreate.mockImplementation(async () => fake('3d'));
    const res = await loadRenderer(document.createElement('div'), '3d', opts);
    expect(res.renderer.kind).toBe('3d');
    expect(mocks.pixiImported).toBe(0);
  });

  it('starts 2D with the fallback notice when the 3D view throws while starting', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { loadRenderer } = await freshModule();
    mocks.threeCreate.mockRejectedValue(new Error('shader compile failed'));
    const res = await loadRenderer(document.createElement('div'), '3d', opts);
    expect(res.renderer.kind).toBe('2d');
    expect(res.notice).toBe('fallback2d');
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('falls back to 2D when the 3D view has not loaded within the timeout', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.useFakeTimers();
    const { loadRenderer } = await freshModule();
    mocks.threeCreate.mockImplementation(() => new Promise(() => {}));
    const p = loadRenderer(document.createElement('div'), '3d', opts);
    await vi.advanceTimersByTimeAsync(RENDER3D.LOAD_TIMEOUT_MS + 1);
    const res = await p;
    expect(res.renderer.kind).toBe('2d');
    expect(res.notice).toBe('fallback2d');
  });

  it('aborts the hung 3D start before the 2D view is created, so only one view is ever built', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.useFakeTimers();
    const { loadRenderer } = await freshModule();
    let signal: AbortSignal | undefined;
    let abortedBefore2d: boolean | undefined;
    mocks.threeCreate.mockImplementation((_h: HTMLElement, _o: RendererOptions, s: AbortSignal) => {
      signal = s;
      return new Promise(() => {});
    });
    mocks.pixiCreate.mockImplementation(async () => {
      abortedBefore2d = signal?.aborted;
      return fake('2d');
    });
    const p = loadRenderer(document.createElement('div'), '3d', opts);
    await vi.advanceTimersByTimeAsync(0);
    expect(signal?.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(RENDER3D.LOAD_TIMEOUT_MS + 1);
    await p;
    expect(abortedBefore2d).toBe(true);
  });

  it('does not fall back while the 3D view is still inside the timeout', async () => {
    vi.useFakeTimers();
    const { loadRenderer } = await freshModule();
    let finish: (r: GameRenderer) => void = () => {};
    mocks.threeCreate.mockImplementation(() => new Promise<GameRenderer>((res) => (finish = res)));
    const p = loadRenderer(document.createElement('div'), '3d', opts);
    await vi.advanceTimersByTimeAsync(RENDER3D.LOAD_TIMEOUT_MS - 100);
    finish(fake('3d'));
    const res = await p;
    expect(res.renderer.kind).toBe('3d');
    expect(mocks.pixiCreate).not.toHaveBeenCalled();
  });

  it('destroys a 3D view that finishes loading after the timeout already fell back', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.useFakeTimers();
    const { loadRenderer } = await freshModule();
    const late = fake('3d');
    let finish: (r: GameRenderer) => void = () => {};
    mocks.threeCreate.mockImplementation(() => new Promise<GameRenderer>((res) => (finish = res)));
    const p = loadRenderer(document.createElement('div'), '3d', opts);
    await vi.advanceTimersByTimeAsync(RENDER3D.LOAD_TIMEOUT_MS + 1);
    await p;
    finish(late);
    await vi.advanceTimersByTimeAsync(0);
    expect(late.destroy).toHaveBeenCalledTimes(1);
  });

  it('rejects when 2D cannot start either, so the error screen can show', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { loadRenderer } = await freshModule();
    mocks.threeCreate.mockRejectedValue(new Error('no 3D'));
    mocks.pixiCreate.mockRejectedValue(new Error('no 2D'));
    await expect(loadRenderer(document.createElement('div'), '3d', opts)).rejects.toThrow('no 2D');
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
    const { probeWebGL2 } = await import('./createRenderer');
    const loseContext = vi.fn();
    const created = stubContext({ isContextLost: () => false, getExtension: () => ({ loseContext }) });
    expect(probeWebGL2()).toBe(true);
    expect(loseContext).toHaveBeenCalledTimes(1);
    expect(created[0]?.isConnected).toBe(false);
  });

  it('reports WebGL2 unavailable when the context is null', async () => {
    const { probeWebGL2 } = await import('./createRenderer');
    stubContext(null);
    expect(probeWebGL2()).toBe(false);
  });

  it('reports WebGL2 unavailable when getContext throws', async () => {
    const { probeWebGL2 } = await import('./createRenderer');
    stubContext(() => {
      throw new Error('blocked');
    });
    expect(probeWebGL2()).toBe(false);
  });

  it('reports WebGL2 unavailable when the new context is already lost', async () => {
    const { probeWebGL2 } = await import('./createRenderer');
    stubContext({ isContextLost: () => true, getExtension: () => null });
    expect(probeWebGL2()).toBe(false);
  });

  it('still reports WebGL2 available when the lose-context extension is missing', async () => {
    const { probeWebGL2 } = await import('./createRenderer');
    stubContext({ isContextLost: () => false, getExtension: () => null });
    expect(probeWebGL2()).toBe(true);
  });
});
