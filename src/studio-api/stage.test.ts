/**
 * The S1 exit test's matrix with no real GL: every animal × every state it has × every light × every tier builds on a
 * recording fake `WebGLRenderer` (as `renderParity.test.ts` does) and renders the animal without error.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Camera, Mesh, Object3D, Scene } from 'three';

const rec = vi.hoisted(() => ({ renders: [] as { scene: Scene; camera: Camera; exposure: number }[], onRender: null as (() => void) | null }));

vi.mock('three', async (importOriginal) => {
  const t = await importOriginal<typeof import('three')>();
  class FakeWebGLRenderer {
    constructor() {
      const data: Record<string, unknown> = { domElement: document.createElement('canvas'), toneMappingExposure: 1, info: { programs: [] }, shadowMap: { enabled: false } };
      const impl: Record<string, (...a: never[]) => unknown> = {
        render: (scene: Scene, camera: Camera) => {
          rec.onRender?.();
          rec.renders.push({ scene, camera, exposure: data.toneMappingExposure as number });
        },
        getContext: () => null,
      };
      return new Proxy(data, {
        get: (o, p) => (typeof p === 'symbol' ? undefined : (impl[p] ?? (p in o ? o[p] : () => undefined))),
        set: (o, p, v) => ((o[p as string] = v), true),
      });
    }
  }
  return { ...t, WebGLRenderer: FakeWebGLRenderer };
});

const { ANIMALS, LIGHT_IDS, TIERS, states, createStage, disposeStage, setValue, valueOf, savedValueOf } = await import('./index');

afterEach(() => {
  rec.renders.length = 0;
});

function visibleMeshes(root: Object3D): number {
  let n = 0;
  root.traverseVisible((o) => {
    if ((o as Mesh).isMesh || (o as { isSkinnedMesh?: boolean }).isSkinnedMesh) n++;
  });
  return n;
}

describe('stage matrix', () => {
  for (const tier of TIERS) {
    it(`builds and renders every animal, state and light at ${tier}`, async () => {
      const stage = await createStage(document.createElement('canvas'), { tier });
      stage.resize(640, 480);
      let combos = 0;
      for (const animal of ANIMALS) {
        stage.setAnimal(animal);
        for (const s of states(animal).filter((x) => x.available)) {
          stage.setState(s.id);
          for (const light of LIGHT_IDS) {
            stage.applyLight(light);
            stage.setTime(s.duration / 2);
            stage.render();
            const last = rec.renders.at(-1);
            expect(last, `${animal} ${s.id} ${light}`).toBeDefined();
            expect(Number.isFinite(last?.exposure)).toBe(true);
            expect(last?.camera.position.toArray().every(Number.isFinite)).toBe(true);
            const drawn = stage.drawn();
            expect(drawn.fox || drawn.followers.length >= 4, `${animal} ${s.id} draws`).toBe(true);
            combos++;
          }
        }
      }
      expect(visibleMeshes(rec.renders[0]?.scene as Object3D)).toBeGreaterThan(0);
      expect(combos).toBe(ANIMALS.reduce((n, a) => n + states(a).filter((x) => x.available).length, 0) * LIGHT_IDS.length);
      disposeStage(stage);
    });
  }
});

describe('stage time', () => {
  it('replays from the start when time goes back, landing on the same pose', async () => {
    const stage = await createStage(document.createElement('canvas'), { animal: 'rabbit', state: 'jump' });
    stage.setTime(0.3);
    const a = [...stage.drawn().followers];
    stage.setTime(0.1);
    stage.setTime(0.3);
    expect([...stage.drawn().followers]).toEqual(a);
    disposeStage(stage);
  });

  it('stops at the end without loop and wraps with it', async () => {
    const stage = await createStage(document.createElement('canvas'), { animal: 'fox', state: 'jump' });
    const d = stage.duration();
    expect(stage.advance(d + 1, 1, false)).toBe(true);
    expect(stage.time()).toBe(d);
    stage.setTime(0);
    expect(stage.advance(d * 1.5, 1, true)).toBe(false);
    expect(stage.time()).toBeCloseTo(d * 0.5, 6);
    disposeStage(stage);
  });

  it('refuses a state the animal does not have', async () => {
    const stage = await createStage(document.createElement('canvas'), { animal: 'fox' });
    expect(() => stage.setState('huddle')).toThrow(/fox has no huddle/);
    disposeStage(stage);
  });
});

describe('stage values', () => {
  it('rebuilds the live stage on a change and the saved stage draws the saved value', async () => {
    const key = 'rabbitColors.back';
    const live = await createStage(document.createElement('canvas'), { animal: 'rabbit' });
    const saved = await createStage(document.createElement('canvas'), { animal: 'rabbit', mode: 'saved' });
    const before = valueOf(key);
    let seenInSaved = -1;
    rec.onRender = () => {
      seenInSaved = valueOf(key);
    };
    await setValue(key, 0x123456);
    saved.render();
    expect(seenInSaved).toBe(savedValueOf(key));
    expect(seenInSaved).not.toBe(0x123456);
    expect(valueOf(key)).toBe(0x123456);
    live.render();
    expect(seenInSaved).toBe(0x123456);
    rec.onRender = null;
    await setValue(key, before);
    disposeStage(live);
    disposeStage(saved);
  });
});
