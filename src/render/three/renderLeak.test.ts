/**
 * M6 WP-I (render side): restarts don't grow GPU resources or the scene, and destroy releases what the renderer held.
 * Drives the real `ThreeRenderer` against a no-op fake `WebGLRenderer`. Resource growth is read from three's global
 * id counters (every new Object3D / Material / BufferGeometry / Texture takes the next id), so an allocation anywhere
 * in a restart cycle shows up even if nothing in the scene still references it.
 */
import { describe, expect, it, vi } from 'vitest';
import { BufferGeometry, Material, Object3D, Texture, type Scene } from 'three';
import { Autopilot } from '../../game/autopilot';
import { Feel } from '../../game/feel';
import { SIM } from '../../config/rules/engine';
import { type GameEvent } from '../../sim/types';
import { World } from '../../sim/world';

const rec = vi.hoisted(() => ({ scene: null as unknown as Scene, glCalls: 0 }));

vi.mock('three', async (importOriginal) => {
  const t = await importOriginal<typeof import('three')>();
  class FakeWebGLRenderer {
    constructor() {
      const canvas = document.createElement('canvas');
      const data: Record<string, unknown> = {
        domElement: canvas,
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
        compileAsync: (scene: Scene) => {
          rec.scene = scene;
          return Promise.resolve();
        },
      };
      return new Proxy(data, {
        get(o, p) {
          if (typeof p === 'symbol') return undefined;
          const f = impl[p];
          if (f || !(p in o)) {
            return (...args: never[]) => {
              rec.glCalls++;
              return f?.(...args);
            };
          }
          return o[p];
        },
      });
    }
  }
  return { ...t, WebGLRenderer: FakeWebGLRenderer };
});

type Disposable = { addEventListener(t: string, f: () => void): void };

/** Next id of each global counter (probes take an id, so compare deltas between probes). */
function nextIds(): string {
  const g = new BufferGeometry();
  const m = new Material();
  const x = new Texture();
  const o = new Object3D();
  return `geometry ${g.id}, material ${m.id}, texture ${x.id}, object ${o.id}`;
}

function reachable(scene: Scene): Set<Disposable> {
  const out = new Set<Disposable>();
  scene.traverse((o) => {
    const g = (o as Object3D & { geometry?: Disposable }).geometry;
    if (g) out.add(g);
    const mm = (o as Object3D & { material?: Material | Material[] }).material;
    for (const m of mm ? (Array.isArray(mm) ? mm : [mm]) : []) {
      out.add(m);
      for (const v of Object.values(m)) if (v instanceof Texture) out.add(v);
      const u = (m as Material & { uniforms?: Record<string, { value: unknown }> }).uniforms;
      if (u) for (const v of Object.values(u)) if (v?.value instanceof Texture) out.add(v.value);
    }
  });
  return out;
}

async function boot(): Promise<{ r: Awaited<ReturnType<typeof import('./ThreeRenderer').ThreeRenderer.create>>; host: HTMLElement; lost: () => number }> {
  const { ThreeRenderer } = await import('./ThreeRenderer');
  const host = document.createElement('div');
  Object.defineProperty(host, 'clientWidth', { value: 960, configurable: true });
  Object.defineProperty(host, 'clientHeight', { value: 540, configurable: true });
  document.body.appendChild(host);
  let lostN = 0;
  const callbacks = { onFallbackRequest: () => undefined, onContextLost: () => lostN++, onContextRestored: () => undefined, onTierChange: () => undefined };
  const r = await ThreeRenderer.create(host, { quality: 'high', flags: { reducedMotion: false, reducedFlash: false }, autoFallback: true, callbacks, debug: false });
  return { r, host, lost: () => lostN };
}

/** One restart: a fresh run of the same seed played to its first refuge, then the game-over leave. */
function cycle(r: Awaited<ReturnType<typeof boot>>['r']): void {
  const world = new World({ seed: 20261225, completedObjectives: [], feel: true });
  const feel = new Feel();
  r.resetRun(world);
  feel.reset(world.fox);
  const pilot = new Autopilot({ refuge: 1, backburnOffset: 12, mode: 'runOn', holdS: 1 });
  const events: GameEvent[] = [];
  for (let f = 0; f < 90; f++) {
    events.length = 0;
    for (let s = 0; s < 6; s++) {
      world.step(pilot.next(world));
      for (const e of world.drainEvents()) {
        events.push(e);
        r.onEvent(e, world);
      }
    }
    const ff = feel.update(world, events, 6 * SIM.DT);
    r.feelLevels(ff.speed);
    for (const c of ff.cues) r.cue(c);
    r.render(world, world.over ? 'over' : 'play', 0.5, 6 * SIM.DT, 16);
  }
  for (let f = 0; f < 10; f++) r.render(world, 'title', 1, 1 / 60, 16);
}

describe('ThreeRenderer resource lifetime (M6 WP-I)', () => {
  it('allocates no GPU resources or scene objects across restarts once warm', async () => {
    const { r } = await boot();
    cycle(r);
    cycle(r);
    const objects = (): number => {
      let n = 0;
      rec.scene.traverse(() => n++);
      return n;
    };
    const warm = { ids: nextIds(), objects: objects(), reachable: reachable(rec.scene) };
    const delta = (a: string, b: string): number[] => {
      const na = a.match(/\d+/g)?.map(Number) ?? [];
      const nb = b.match(/\d+/g)?.map(Number) ?? [];
      return nb.map((v, i) => v - (na[i] ?? 0));
    };
    for (let i = 0; i < 3; i++) cycle(r);
    const after = nextIds();
    // Each probe takes one id per counter; anything above 1 was allocated by the renderer during the cycles.
    expect(delta(warm.ids, after)).toEqual([1, 1, 1, 1]);
    expect(objects()).toBe(warm.objects);
    expect([...reachable(rec.scene)]).toEqual([...warm.reachable]);
    r.destroy();
  }, 120_000);

  it('releases every reachable GPU resource, the DOM and its listeners on destroy, and is inert afterwards', async () => {
    const { r, host, lost } = await boot();
    cycle(r);
    const canvas = host.querySelector('canvas');
    const res = reachable(rec.scene);
    const disposed = new Set<Disposable>();
    for (const x of res) x.addEventListener('dispose', () => disposed.add(x));
    r.destroy();
    expect(res.size).toBeGreaterThan(50);
    expect(disposed.size).toBe(res.size);
    expect(host.childElementCount).toBe(0);
    canvas?.dispatchEvent(new Event('webglcontextlost', { cancelable: true }));
    expect(lost()).toBe(0);
    const calls = rec.glCalls;
    r.destroy();
    const world = new World({ seed: 1, completedObjectives: [], feel: true });
    r.render(world, 'play', 1, 1 / 60, 16);
    r.cue({ type: 'nearMiss', strength: 1 });
    expect(rec.glCalls).toBe(calls);
  }, 120_000);
});
