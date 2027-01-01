/**
 * The S1 exit test's matrix with no real GL: every animal × every state it has × every light × every tier builds on a
 * recording fake `WebGLRenderer` (as `renderParity.test.ts` does) and renders the animal without error.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Color, Quaternion, Vector3, type Bone, type Camera, type InstancedMesh, type Mesh, type Object3D, type Scene } from 'three';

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

const { ANIMALS, LIGHT_IDS, TIERS, states, createStage, disposeStage, setValue, valueOf, savedValueOf, placementOf } = await import('./index');
const { ActorFx } = await import('../render/three/actorsFx');
const { sceneSignature } = await import('./testHelpers');

/** A signature of the scene the last render drew. */
function lastDrawn(): number {
  const scene = rec.renders.at(-1)?.scene;
  if (!scene) throw new Error('nothing rendered');
  return sceneSignature(scene);
}

afterEach(() => {
  rec.renders.length = 0;
});

/** Whether the stage drew the animal itself: the parent owl in the air, the others on the ground or on the fox. */
function shows(animal: (typeof ANIMALS)[number], d: { fox: boolean; followers: readonly number[]; parent: readonly number[] }): boolean {
  return animal === 'parentOwl' ? d.parent.length >= 4 : d.fox || d.followers.length >= 4;
}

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
            expect(shows(animal, stage.drawn()), `${animal} ${s.id} draws`).toBe(true);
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

  it('draws the same frame at the same time after a build, a scrub back, a loop wrap or another state, for every animal and state', async () => {
    const stage = await createStage(document.createElement('canvas'));
    const at = (d: number): number[] =>
      [0.25, 0.6, 1].map((k) => {
        stage.setTime(d * k);
        stage.render();
        return lastDrawn();
      });
    for (const animal of ANIMALS) {
      stage.setAnimal(animal);
      for (const s of states(animal).filter((x) => x.available)) {
        stage.setState(s.id);
        await stage.rebuild();
        const first = at(s.duration);
        const where = `${animal} ${s.id}`;
        stage.setTime(s.duration * 0.1);
        expect(at(s.duration), `${where}: scrubbed back`).toEqual(first);
        stage.setTime(s.duration * 0.9);
        stage.advance(s.duration * 0.2, 1, true);
        expect(at(s.duration), `${where}: looped`).toEqual(first);
        stage.applyLight('fire');
        stage.setState(states(animal).find((x) => x.available && x.id !== s.id)?.id ?? s.id);
        stage.setTime(0.5);
        stage.applyLight('calm');
        stage.setState(s.id);
        expect(at(s.duration), `${where}: after another state and light`).toEqual(first);
        stage.setTime(s.duration * 0.6);
        await stage.rebuild();
        stage.render();
        expect(lastDrawn(), `${where}: rebuilt mid-state`).toBe(first[1]);
      }
    }
    disposeStage(stage);
  }, 60_000);

  it('after a reset, replays every state step by step bit-identical to a freshly built view, after the fox has jumped (P19)', async () => {
    const STEPS = 120;
    const DT = 1 / 60;
    const frames = (stage: Awaited<ReturnType<typeof createStage>>): number[] => {
      const out: number[] = [];
      for (let i = 0; i <= STEPS; i++) {
        stage.setTime(Math.min(i * DT, stage.duration()));
        stage.render();
        out.push(lastDrawn());
      }
      return out;
    };
    const used = await createStage(document.createElement('canvas'), { animal: 'fox', state: 'jump' });
    for (const animal of ANIMALS) {
      for (const s of states(animal).filter((x) => x.available)) {
        const fresh = await createStage(document.createElement('canvas'), { animal, state: s.id });
        const want = frames(fresh);
        disposeStage(fresh);
        used.setAnimal('fox');
        used.setState('jump');
        used.setTime(2);
        used.setAnimal(animal);
        used.setState(s.id);
        expect(frames(used), `${animal} ${s.id}`).toEqual(want);
      }
    }
    disposeStage(used);
  }, 120_000);

  it("draws the same frame in compare's Saved and Now panes when nothing has changed, after the live pane rebuilds", async () => {
    for (const [animal, state] of [['fox', 'run'], ['rabbit', 'cheer'], ['owlet', 'run']] as const) {
      const live = await createStage(document.createElement('canvas'), { animal, state });
      live.setTime(0.8);
      live.setTime(0.2);
      await live.invalidate();
      const saved = await createStage(document.createElement('canvas'), { animal, state, mode: 'saved' });
      for (const t of [0.3, 0.7]) {
        live.setTime(t);
        saved.setTime(t);
        live.render();
        const a = lastDrawn();
        saved.render();
        expect(lastDrawn(), `${animal} ${state} at ${t}`).toBe(a);
      }
      disposeStage(live);
      disposeStage(saved);
    }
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

  it('builds the live pane from live values when both panes rebuild in the same tick', async () => {
    const key = 'rabbitColors.nose';
    const mark = 0x12ab34;
    const live = await createStage(document.createElement('canvas'), { animal: 'rabbit' });
    const saved = await createStage(document.createElement('canvas'), { animal: 'rabbit', mode: 'saved' });
    const before = valueOf(key);
    await setValue(key, mark);
    try {
      await Promise.all([saved.rebuild(), live.rebuild()]);
      live.render();
      expect(drawsColour(lastScene(), mark)).toBe(true);
      saved.render();
      expect(drawsColour(lastScene(), mark)).toBe(false);
    } finally {
      await setValue(key, before);
      disposeStage(live);
      disposeStage(saved);
    }
  });
});

function lastScene(): Scene {
  const s = rec.renders.at(-1)?.scene;
  if (!s) throw new Error('nothing rendered');
  return s;
}

/** Whether any vertex drawn under `root` has the colour `hex` (sRGB, compared in linear as the species write it). */
function drawsColour(root: Object3D, hex: number): boolean {
  const c = new Color(hex);
  let found = false;
  root.traverse((o) => {
    const a = (o as Partial<Mesh>).geometry?.getAttribute('color');
    if (!a || found) return;
    for (let i = 0; i < a.count && !found; i++) {
      found = Math.abs(a.getX(i) - c.r) < 2e-3 && Math.abs(a.getY(i) - c.g) < 2e-3 && Math.abs(a.getZ(i) - c.b) < 2e-3;
    }
  });
  return found;
}

/** Every visible object's world transform and instance matrices in the last render: differs iff something drawn moved. */
function pose(): string {
  const scene = rec.renders.at(-1)?.scene;
  if (!scene) return '';
  scene.updateMatrixWorld(true);
  const out: string[] = [];
  scene.traverseVisible((o) => {
    out.push(o.matrixWorld.elements.map((v) => v.toFixed(4)).join(','));
    const inst = o as InstancedMesh;
    if (inst.isInstancedMesh) out.push([...inst.instanceMatrix.array.slice(0, inst.count * 16)].map((v) => v.toFixed(4)).join(','));
  });
  return out.join(';');
}

describe('stage poses (S1 exit check 2)', () => {
  it("draws a different rabbit when the near ear's rest angle changes, and the same one when it goes back", async () => {
    const key = 'rabbitPose.ears.restNearDeg';
    const stage = await createStage(document.createElement('canvas'), { animal: 'rabbit', state: 'huddle' });
    stage.setTime(0.5);
    stage.render();
    const before = pose();
    const was = valueOf(key);
    await setValue(key, was + 20);
    stage.setTime(0.5);
    stage.render();
    expect(pose()).not.toBe(before);
    await setValue(key, was);
    stage.setTime(0.5);
    stage.render();
    expect(pose()).toBe(before);
    disposeStage(stage);
  });

  // M9.985 WP-3: the rabbit's legs carry it on planted feet, so its root no longer hops, whatever the old hop height.
  it("keeps the running rabbit's root level: its legs, not a whole-body hop, carry it", async () => {
    const key = 'followerMotion.rabbit.hop';
    const stage = await createStage(document.createElement('canvas'), { animal: 'rabbit', state: 'run' });
    const lift = (): number => {
      const ys: number[] = [];
      for (let i = 0; i <= 20; i++) {
        stage.setTime((stage.duration() * i) / 20);
        ys.push(stage.drawn().followers[3] ?? 0);
      }
      return Math.max(...ys) - Math.min(...ys);
    };
    const was = valueOf(key);
    expect(lift()).toBeLessThan(1e-6);
    await setValue(key, was * 3);
    expect(lift()).toBeLessThan(1e-6);
    await setValue(key, was);
    disposeStage(stage);
  });

  it('draws a different pose for every state an animal has (no state is a copy of another)', async () => {
    const stage = await createStage(document.createElement('canvas'), {});
    for (const animal of ANIMALS) {
      stage.setAnimal(animal);
      const seen = new Map<string, string>();
      for (const s of states(animal).filter((x) => x.available)) {
        stage.setState(s.id);
        // M9.99: the shake and the walk off start with the climb out, so they are drawn in the part each adds.
        stage.setTime(s.id === 'shakeDry' || s.id === 'walkOff' ? s.duration - 0.2 : Math.min(0.4, s.duration / 2));
        stage.render();
        const p = pose();
        expect(seen.get(p), `${animal} ${s.id} is drawn like ${seen.get(p)}`).toBeUndefined();
        seen.set(p, s.id);
      }
    }
    disposeStage(stage);
  });

  it('lists only run, jump, wade and the two shakes for the fox, and puts the owlet on the fox in those three', async () => {
    expect(states('fox').filter((x) => x.available).map((x) => x.id)).toEqual(['run', 'jump', 'wade', 'shakeDry', 'shakeRun']);
    const stage = await createStage(document.createElement('canvas'), { animal: 'owlet' });
    for (const s of states('owlet').filter((x) => x.available)) {
      stage.setState(s.id);
      stage.setTime(0.2);
      expect(stage.drawn().fox, `owlet ${s.id}`).toBe(['run', 'jump', 'wade'].includes(s.id));
    }
    disposeStage(stage);
  });

  it('keeps an animal that travels (fear, climb out) in the camera while it is drawn', async () => {
    const stage = await createStage(document.createElement('canvas'), { animal: 'rabbit' });
    stage.resize(640, 480);
    for (const id of ['fear', 'climbOut'] as const) {
      stage.setState(id);
      for (const k of [0.25, 0.5, 0.75]) {
        stage.setTime(stage.duration() * k);
        stage.render();
        const [x = 0, y = 0, z = 0] = stage.drawn().followers;
        if (stage.drawn().followers.length < 4) continue;
        const camera = rec.renders.at(-1)?.camera as Camera;
        camera.updateMatrixWorld();
        const p = new Vector3(x, y, z).project(camera);
        expect(Math.abs(p.x) <= 1 && Math.abs(p.y) <= 1, `${id} at ${k}: ${p.toArray().map((v) => v.toFixed(2)).join(', ')}`).toBe(true);
      }
    }
    disposeStage(stage);
  });

  it('draws both owls in the swoop and keeps the one it is about in the camera', async () => {
    const stage = await createStage(document.createElement('canvas'), { animal: 'parentOwl' });
    stage.resize(640, 480);
    expect(stage.state).toBe('swoop');
    for (const [animal, id] of [['parentOwl', 'swoop'], ['owlet', 'pickedUp']] as const) {
      stage.setAnimal(animal);
      stage.setState(id);
      for (const k of [0, 0.25, 0.5, 0.75, 1]) {
        stage.setTime(stage.duration() * k);
        stage.render();
        const d = stage.drawn();
        expect(d.fox, `${id} at ${k}`).toBe(false);
        expect(d.parent.length, `${id} parent at ${k}`).toBe(4);
        expect(d.followers.length, `${id} owlet at ${k}`).toBe(4);
        const [x = 0, y = 0, z = 0] = animal === 'parentOwl' ? d.parent : d.followers;
        const camera = rec.renders.at(-1)?.camera as Camera;
        camera.updateMatrixWorld();
        const p = new Vector3(x, y, z).project(camera);
        expect(Math.abs(p.x) <= 1 && Math.abs(p.y) <= 1, `${id} at ${k}: ${p.toArray().map((v) => v.toFixed(2)).join(', ')}`).toBe(true);
        // Framed to the parent's size, not the owlet's: once picked up, a camera sized to the owlet sits inside the parent.
        const [px = 0, py = 0, pz = 0, top = 0] = d.parent;
        expect(camera.position.distanceTo(new Vector3(px, py, pz)), `${id} camera clear of the parent at ${k}`).toBeGreaterThan(3 * (top - py));
      }
    }
    disposeStage(stage);
  });

  it("carries the owlet off in Picked up: on the ground before the pickup moment, then up in the parent owl's talons", async () => {
    const stage = await createStage(document.createElement('canvas'), { animal: 'owlet', state: 'pickedUp' });
    const pick = valueOf('owlMotion.PICK_S');
    const at = (t: number): { owlet: readonly number[]; parent: readonly number[] } => {
      stage.setTime(t);
      stage.render();
      const d = stage.drawn();
      return { owlet: d.followers, parent: d.parent };
    };
    const before = at(pick * 0.5);
    expect(before.owlet[1], 'owlet on the ground before the pickup').toBeCloseTo(0, 3);
    expect(before.parent[1] ?? 0, 'parent still gliding in above it').toBeGreaterThan(before.owlet[3] ?? 0);
    const after = at(Math.min(stage.duration(), pick + 0.25));
    expect(after.owlet[1] ?? 0, 'owlet lifted off the ground').toBeGreaterThan(1);
    expect(Math.hypot((after.owlet[0] ?? 0) - (after.parent[0] ?? 0), (after.owlet[2] ?? 0) - (after.parent[2] ?? 0)), 'owlet under the parent').toBeLessThan(0.1);
    expect(after.owlet[1] ?? 0, 'owlet hangs below the parent').toBeLessThan(after.parent[1] ?? 0);
    disposeStage(stage);
  });
});

describe('stage framing', () => {
  /** The parent owl's body height on screen (clip units) at the middle of the swoop. */
  const onScreen = (stage: Awaited<ReturnType<typeof createStage>>): number => {
    stage.setTime(stage.duration() / 2);
    stage.render();
    const [x = 0, y = 0, z = 0, top = 0] = stage.drawn().parent;
    const camera = rec.renders.at(-1)?.camera as Camera;
    camera.updateMatrixWorld();
    return new Vector3(x, top, z).project(camera).y - new Vector3(x, y, z).project(camera).y;
  };

  it('keeps the framing when a value changes, so a bigger parent owl draws bigger, in one pane and in compare', async () => {
    const key = 'followerMotion.parentOwl.scaleBy';
    expect(placementOf(key)?.animals).toContain('parentOwl');
    const before = valueOf(key);
    const live = await createStage(document.createElement('canvas'), { animal: 'parentOwl' });
    const saved = await createStage(document.createElement('canvas'), { animal: 'parentOwl', mode: 'saved' });
    for (const st of [live, saved]) st.resize(640, 480);
    try {
      const was = onScreen(live);
      const size = live.frameSize;
      await setValue(key, before + 1);
      expect(live.frameSize, 'framing kept').toBe(size);
      expect(onScreen(live), 'drawn bigger on screen').toBeGreaterThan(was * 1.3);
      // Compare: Now holds Saved's framing, so the two panes differ in size.
      live.holdFrameSize(saved.frameSize);
      expect(onScreen(live), 'Now bigger than Saved').toBeGreaterThan(onScreen(saved) * 1.3);
      // Reset view frames the bigger owl.
      live.holdFrameSize(null);
      live.reframe();
      expect(live.frameSize).toBeGreaterThan(size * 1.3);
    } finally {
      await setValue(key, before);
      disposeStage(live);
      disposeStage(saved);
    }
  });

  it('frames again when the animal or state changes', async () => {
    const stage = await createStage(document.createElement('canvas'), { animal: 'rabbit' });
    const rabbit = stage.frameSize;
    stage.setAnimal('deer');
    expect(stage.frameSize).toBeGreaterThan(rabbit);
    disposeStage(stage);
  });
});

describe('stage never empty', () => {
  it('draws the animal at every frame of every state, to the last (fear and climb out end before it is gone)', async () => {
    const stage = await createStage(document.createElement('canvas'), {});
    for (const animal of ANIMALS) {
      stage.setAnimal(animal);
      for (const s of states(animal).filter((x) => x.available)) {
        stage.setState(s.id);
        for (let t = 0; t < s.duration + 1 / 120; t += 1 / 30) {
          stage.setTime(Math.min(t, s.duration));
          expect(shows(animal, stage.drawn()), `${animal} ${s.id} at ${Math.min(t, s.duration).toFixed(3)}`).toBe(true);
        }
      }
    }
    disposeStage(stage);
  });
});

describe('water ring colour', () => {
  // A follower's wake sheds no ring (it passes no dt): only the fox's wade drops rings (S1.1 R2).
  it('is shown under exactly the animals whose wade sheds a ring', async () => {
    let rings = 0;
    const real = ActorFx.prototype.add;
    const spy = vi.spyOn(ActorFx.prototype, 'add').mockImplementation(function (this: InstanceType<typeof ActorFx>, ...a) {
      if (a[0] === 'ring') rings++;
      return real.apply(this, a);
    });
    const stage = await createStage(document.createElement('canvas'), { state: 'wade' });
    const leaves: string[] = [];
    for (const animal of ANIMALS) {
      stage.setAnimal(animal);
      if (!states(animal).some((x) => x.id === 'wade' && x.available)) continue;
      stage.setState('wade');
      rings = 0;
      stage.setTime(stage.duration());
      if (rings > 0) leaves.push(animal);
    }
    spy.mockRestore();
    disposeStage(stage);
    expect(leaves.length).toBeGreaterThan(0);
    expect([...(placementOf('palette.FIXED.rabbitTail')?.animals ?? [])].sort()).toEqual([...leaves].sort());
    expect(placementOf('palette.FIXED.rabbitTail')?.section).toBe('effects');
  });
});

describe('follower state poses (M9.985 criteria 27, 28)', () => {
  type Bones = Map<string, Quaternion>;
  /** The first drawn skinned copy's bones (local rotations, by name). */
  const bonesOf = (stage: Awaited<ReturnType<typeof createStage>>, id: string): Bones => {
    const view = (stage as unknown as { view: { drawMeshes(id: string): readonly Mesh[] } | null }).view;
    const root = view?.drawMeshes(id).find((m) => m.parent?.visible)?.parent;
    const out: Bones = new Map();
    root?.traverse((o) => {
      if ((o as Bone).isBone) out.set(o.name, o.quaternion.clone());
    });
    return out;
  };
  const angle = (a: Quaternion, b: Quaternion): number => 2 * Math.acos(Math.min(1, Math.abs(a.dot(b)))) * (180 / Math.PI);
  const maxTurn = (a: Bones, b: Bones): number => Math.max(0, ...[...a].map(([n, q]) => (b.has(n) ? angle(q, b.get(n) as Quaternion) : 0)));
  const STEP = 1 / 60;

  for (const animal of ['rabbit', 'deer'] as const) {
    it(`gives every ${animal} state a finite skeleton pose at least 5° off following, and records Picked up as unreachable`, async () => {
      // The rabbit and deer are never carried in the sim: Picked up is unreachable for them, not a default pose.
      expect(states(animal).find((s) => s.id === 'pickedUp')?.available).toBe(false);
      const ref = await createStage(document.createElement('canvas'), { animal, state: 'run' });
      const stage = await createStage(document.createElement('canvas'), { animal });
      for (const s of states(animal).filter((x) => x.available && x.id !== 'run')) {
        stage.setState(s.id);
        let apart = 0;
        let seen = 0;
        for (let t = STEP; t <= s.duration; t += STEP) {
          stage.setTime(t);
          stage.render();
          const now = bonesOf(stage, animal);
          if (!now.size) continue;
          seen++;
          for (const q of now.values()) expect(q.toArray().every(Number.isFinite), `${animal} ${s.id} t=${t.toFixed(2)}`).toBe(true);
          ref.setTime(t % ref.duration());
          ref.render();
          apart = Math.max(apart, maxTurn(now, bonesOf(ref, animal)));
        }
        expect(seen, `${animal} ${s.id} draws a skinned copy`).toBeGreaterThan(0);
        expect(apart, `${animal} ${s.id} differs from following`).toBeGreaterThanOrEqual(5);
      }
      disposeStage(ref);
      disposeStage(stage);
    }, 120_000);
  }
});
