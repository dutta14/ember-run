/**
 * M8 criteria 13 and 14 end to end, on the real `ThreeRenderer` against a no-op fake `WebGLRenderer`: the critical
 * `fox` entry resolves before `create` does (inside the 3D boot), and when it fails the 3D start rejects with no canvas
 * left behind, so `loadRenderer` rejects and the host shows the error screen.
 */
import { describe, expect, it, vi } from 'vitest';
import type { RendererOptions } from '../../types';

const ctl = vi.hoisted(() => ({ foxFails: false, builds: 0 }));

vi.mock('three', async (importOriginal) => {
  const t = await importOriginal<typeof import('three')>();
  class FakeWebGLRenderer {
    constructor() {
      const data: Record<string, unknown> = {
        domElement: document.createElement('canvas'),
        info: { autoReset: true, reset: () => undefined, render: { calls: 0, triangles: 0, frame: 0 }, memory: { geometries: 0, textures: 0 }, programs: [] },
        shadowMap: { enabled: false, type: 0, autoUpdate: true, needsUpdate: false },
        autoClear: true,
      };
      const impl: Record<string, (...a: never[]) => unknown> = {
        getPixelRatio: () => 1,
        getSize: (v: InstanceType<typeof t.Vector2>) => v.set(1, 1),
        getDrawingBufferSize: (v: InstanceType<typeof t.Vector2>) => v.set(1, 1),
        getRenderTarget: () => null,
        getClearColor: (c: InstanceType<typeof t.Color>) => c,
        getClearAlpha: () => 1,
        getContext: () => null,
        compileAsync: () => Promise.resolve(),
      };
      return new Proxy(data, {
        get(o, p) {
          if (typeof p === 'symbol') return undefined;
          const f = impl[p];
          if (f || !(p in o)) return (...args: never[]) => f?.(...args);
          return o[p];
        },
      });
    }
  }
  return { ...t, WebGLRenderer: FakeWebGLRenderer };
});

vi.mock('./generators', async (importOriginal) => {
  const real = await importOriginal<typeof import('./generators')>();
  return {
    GENERATORS: {
      ...real.GENERATORS,
      fox: (...args: Parameters<typeof real.GENERATORS.fox>) => {
        ctl.builds++;
        if (ctl.foxFails) throw new Error('generator exploded');
        return real.GENERATORS.fox(...args);
      },
    },
  };
});

const opts: RendererOptions = {
  quality: 'high',
  flags: { reducedMotion: false, reducedFlash: false },
  autoFallback: true,
  callbacks: { onTooSlow: () => undefined, onContextLost: () => undefined, onContextRestored: () => undefined, onTierChange: () => undefined },
  debug: false,
};

describe('critical content at 3D boot (M8 criteria 13, 14)', () => {
  it('waits for every critical preload (actors, trees, props, the rock refuge, scenery) before the 3D renderer resolves', async () => {
    ctl.foxFails = false;
    const { ContentLoader } = await import('./loader');
    const real = ContentLoader.prototype.preload;
    let open: () => void = () => undefined;
    const gate = new Promise<void>((r) => (open = r));
    const spy = vi.spyOn(ContentLoader.prototype, 'preload').mockImplementation(async function (this: InstanceType<typeof ContentLoader>, ...args) {
      await gate;
      return real.apply(this, args);
    });
    const { ThreeRenderer } = await import('../ThreeRenderer');
    let done = false;
    const p = ThreeRenderer.create(document.createElement('div'), opts).then((r) => ((done = true), r));
    for (let i = 0; i < 50; i++) await Promise.resolve();
    await new Promise((r) => setTimeout(r, 20));
    expect(done).toBe(false);
    open();
    const r = await p;
    expect(r.stage.content.preloaded).toEqual(['deer', 'fox', 'owlet', 'parent-owl', 'rabbit', 'aspen', 'fir', 'pine', 'boulder', 'log', 'stump', 'refuge-rock', 'shrub', 'trunk', 'tuft']);
    expect(r.stage.content.errors).toEqual([]);
    r.destroy();
    spy.mockRestore();
  });

  it('rejects the 3D start when the critical fox fails, without a retry, leaving no canvas behind', async () => {
    ctl.foxFails = true;
    ctl.builds = 0;
    const { ThreeRenderer } = await import('../ThreeRenderer');
    const host = document.createElement('div');
    await expect(ThreeRenderer.create(host, opts)).rejects.toThrow('fox High: generator exploded');
    expect(ctl.builds).toBe(1);
    expect(host.querySelector('canvas')).toBeNull();
  });

  it('rejects the 3D load with the fox error, leaving no canvas, when the critical fox fails', async () => {
    ctl.foxFails = true;
    const { loadRenderer } = await import('../../createRenderer');
    const host = document.createElement('div');
    await expect(loadRenderer(host, opts)).rejects.toThrow('fox High: generator exploded');
    expect(host.querySelector('canvas')).toBeNull();
  });
});
