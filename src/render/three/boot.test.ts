/**
 * M9 boot order (decision 10, PM criterion 18): `stage.ready`, then the compile, then the debug chunk, under one abort
 * race; an abort at either step stops the rest and tears the renderer down.
 */
import { describe, expect, it, vi } from 'vitest';
import { Mesh, PerspectiveCamera, Scene } from 'three';
import { bootThree } from './boot';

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

function bootable(ready: Promise<void>): { scene: Scene; camera: PerspectiveCamera; stage: { ready: Promise<void> }; diag: null; destroy: () => void } {
  const scene = new Scene();
  const hidden = new Mesh();
  hidden.visible = false;
  scene.add(hidden);
  return {
    scene,
    camera: new PerspectiveCamera(),
    stage: { ready: ready.then(() => void log.steps.push('ready')) },
    diag: null,
    destroy: () => void log.steps.push('destroy'),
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
    let r: ReturnType<typeof bootable> | undefined;
    const p = bootThree(document.createElement('div'), false, undefined, () => (r = bootable(gate.promise)));
    await settle();
    expect(log.steps).toEqual([]);
    gate.resolve();
    await p;
    expect(log.steps).toEqual(['ready', 'compile (hidden mesh visible: true)']);
    expect(r?.scene.children[0]?.visible).toBe(false);
  });

  it('an abort while waiting for the preload stops the start before the compile and tears down', async () => {
    log.steps = [];
    const ac = new AbortController();
    const p = bootThree(document.createElement('div'), true, ac.signal, () => bootable(new Promise<void>(() => undefined)));
    await settle();
    ac.abort(new Error('load timeout'));
    await expect(p).rejects.toThrow('load timeout');
    expect(log.steps).toEqual(['destroy']);
  });

  it('an abort during the compile stops the start before the debug chunk and tears down', async () => {
    log.steps = [];
    log.compile = () => new Promise<void>(() => undefined);
    const ac = new AbortController();
    let r: ReturnType<typeof bootable> | undefined;
    const p = bootThree(document.createElement('div'), true, ac.signal, () => (r = bootable(Promise.resolve())));
    await settle();
    ac.abort(new Error('load timeout'));
    await expect(p).rejects.toThrow('load timeout');
    expect(log.steps).toEqual(['ready', 'compile (hidden mesh visible: true)', 'destroy']);
    expect(r?.diag).toBeNull();
    expect(r?.scene.children[0]?.visible).toBe(false);
  });
});
