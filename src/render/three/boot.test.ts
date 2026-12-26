/**
 * M9 boot order (decision 10, PM criterion 18; architecture §3.1): the critical preload (`ready`), then the views attach,
 * then the compile, then the debug chunk, under one abort race; an abort at any step stops the rest and tears down.
 */
import { describe, expect, it, vi } from 'vitest';
import { Mesh, PerspectiveCamera, Scene } from 'three';
import { bootThree, type Staged } from './boot';

const log = vi.hoisted(() => ({ steps: [] as string[], compile: (): Promise<void> => Promise.resolve() }));

vi.mock('three', async (importOriginal) => {
  const t = await importOriginal<typeof import('three')>();
  class FakeWebGLRenderer {
    readonly domElement = document.createElement('canvas');
    readonly info = { autoReset: true };
    readonly shadowMap = { enabled: false, type: 0, autoUpdate: true };
    setClearColor(): void {}
    compileAsync(scene: InstanceType<typeof t.Scene>): Promise<void> {
      log.steps.push(`compile (hidden mesh visible: ${scene.children.every((o) => o.visible)})`);
      return log.compile();
    }
    dispose(): void {}
    forceContextLoss(): void {}
  }
  return { ...t, WebGLRenderer: FakeWebGLRenderer };
});

function deferred(): { promise: Promise<void>; resolve: () => void } {
  let resolve: () => void = () => undefined;
  const promise = new Promise<void>((r) => (resolve = r));
  return { promise, resolve };
}

interface Fake {
  scene: Scene;
  camera: PerspectiveCamera;
  diag: null;
  destroy: () => void;
}

function bootable(): Fake {
  const scene = new Scene();
  const hidden = new Mesh();
  hidden.visible = false;
  scene.add(hidden);
  return { scene, camera: new PerspectiveCamera(), diag: null, destroy: () => void log.steps.push('destroy') };
}

function staged(ready: Promise<void>, made: (r: Fake) => void = () => undefined, attach: () => Fake = bootable): Staged<Fake> {
  return {
    ready: ready.then(() => void log.steps.push('ready')),
    attach: () => {
      log.steps.push('attach');
      const r = attach();
      made(r);
      return r;
    },
    abandon: () => void log.steps.push('abandon'),
  };
}

const settle = async (): Promise<void> => {
  for (let i = 0; i < 10; i++) await Promise.resolve();
};

describe('bootThree order (M9 decision 10)', () => {
  it('compiles only after every critical entry is ready, with hidden objects shown for the compile and hidden again', async () => {
    log.steps = [];
    log.compile = () => Promise.resolve();
    const gate = deferred();
    let r: Fake | undefined;
    const p = bootThree(document.createElement('div'), false, undefined, () => staged(gate.promise, (x) => (r = x)));
    await settle();
    expect(log.steps).toEqual([]);
    gate.resolve();
    await p;
    expect(log.steps).toEqual(['ready', 'attach', 'compile (hidden mesh visible: true)']);
    expect(r?.scene.children[0]?.visible).toBe(false);
  });

  it('an abort while waiting for the preload stops the start before the views attach and frees the staged loader', async () => {
    log.steps = [];
    const ac = new AbortController();
    const host = document.createElement('div');
    const p = bootThree(host, true, ac.signal, () => staged(new Promise<void>(() => undefined)));
    await settle();
    ac.abort(new Error('load timeout'));
    await expect(p).rejects.toThrow('load timeout');
    expect(log.steps).toEqual(['abandon']);
    expect(host.children).toHaveLength(0);
  });

  it('a views attach that throws frees the staged loader and leaves no canvas', async () => {
    log.steps = [];
    const host = document.createElement('div');
    const p = bootThree(host, false, undefined, () =>
      staged(Promise.resolve(), undefined, () => {
        throw new Error('attach failed');
      }),
    );
    await expect(p).rejects.toThrow('attach failed');
    expect(log.steps).toEqual(['ready', 'attach', 'abandon']);
    expect(host.children).toHaveLength(0);
  });

  it('an abort during the compile stops the start before the debug chunk and tears down', async () => {
    log.steps = [];
    log.compile = () => new Promise<void>(() => undefined);
    const ac = new AbortController();
    let r: Fake | undefined;
    const p = bootThree(document.createElement('div'), true, ac.signal, () => staged(Promise.resolve(), (x) => (r = x)));
    await settle();
    ac.abort(new Error('load timeout'));
    await expect(p).rejects.toThrow('load timeout');
    expect(log.steps).toEqual(['ready', 'attach', 'compile (hidden mesh visible: true)', 'destroy']);
    expect(r?.diag).toBeNull();
    expect(r?.scene.children[0]?.visible).toBe(false);
  });
});
