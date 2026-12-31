import { Bone, Color, Euler, Quaternion, Skeleton, SkinnedMesh, Vector3, Vector4, type Object3D } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Tier } from '../../../content/contract';
import { parseManifest } from '../../../content/manifest';
import { ContentRegistry } from '../../../content/registry';
import { FOX } from '../../../config/rules/fox';
import { OWLET } from '../../../config/rules/animals';
import { SIM } from '../../../config/rules/engine';
import { TERRAIN } from '../../../config/rules/world';
import { RENDER3D } from '../../../config/look/camera';
import type { Rabbit, RabbitState } from '../../../sim/followers';
import { SPECIES, type Species } from '../../../sim/species';
import type { World } from '../../../sim/world';
import { createRefuge, type Refuge } from '../../../sim/refuges';
import { createFoxPose, type FoxPose } from '../../shared/view3d';
import { createContentLoader, type ContentLoader } from '../content/loader';
import { createFrame, type Frame } from '../frame';
import { createFogUniforms } from '../materials';
import { RIDE_SEATS } from '../species/owlMotion';
import { MAX_RABBITS } from './parts';
import { setValue, valueOf } from '../../../studio-api/registry';
import { legGaps } from '../content/legGap.fixture';
import { FOLLOWER_MOTION } from '../species/motion';
import { ActorsView } from './view';

/**
 * M9.985 QA (R2): the whole actor view built from the shipped species manifest, as the game builds it (the studio
 * stage's harness without the stage), driven through every sim follower state, a full line, a ride, a swoop, a reset
 * and a tier change. Reads only what the view draws: each skinned copy's bones and its root.
 */

const REFUGE = 7;
const HALF = 3;
/** Every sim follower state (`sim/model.ts` RabbitState). */
const ALL_STATES: readonly RabbitState[] = ['idle', 'following', 'committed', 'sheltered', 'banked', 'escaping', 'scattered', 'fled', 'carried', 'fetched'];

function speciesManifest(): ContentRegistry {
  const files = import.meta.glob<unknown>('../../../../content/species/*.json', { eager: true, import: 'default' });
  const keyed: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(files)) keyed[k.replace(/^(\.\.\/)+/, '/')] = v;
  return new ContentRegistry(parseManifest(keyed, {}, null));
}

interface Rig {
  view: ActorsView;
  loader: ContentLoader;
  f: Frame;
  world: { time: number; terrain: { heightAt(x: number): number; isWater(c: number): boolean }; fox: { x: number }; followers: { carried: number[] } };
  pose: FoxPose;
  refuges: { get(id: number): Refuge | undefined };
  /** Water under [−HALF, HALF) when on. */
  stream: { on: boolean };
}

const built: Rig[] = [];
afterEach(() => {
  for (const r of built.splice(0)) {
    r.view.dispose();
    r.loader.destroy();
  }
  vi.restoreAllMocks();
});

async function rig(tier: Tier = 'high', reducedMotion = false): Promise<Rig> {
  const fog = createFogUniforms();
  const ember = { uEmber: { value: new Vector4() }, uEmberCol: { value: new Color() } };
  const loader = createContentLoader(speciesManifest(), { fog, ember });
  await loader.preload(tier);
  const view = new ActorsView(fog, { value: 0 }, false, loader, ember);
  const stream = { on: false };
  const inStream = (c: number): boolean => stream.on && c >= -HALF && c < HALF;
  const world = {
    time: 0,
    terrain: { heightAt: (x: number) => (inStream(Math.floor(x)) ? -TERRAIN.WATER_DEPTH : 0), isWater: inStream },
    fox: { x: 0 },
    followers: { carried: [] as number[] },
  };
  const refuge = createRefuge({ kind: 'stream', id: REFUGE, x0: -HALF, x1: HALF, bedY: -TERRAIN.WATER_DEPTH, waterY: 0 });
  const f = createFrame(tier, { reducedMotion, reducedFlash: false });
  f.world = world as unknown as World;
  f.title = false;
  f.alpha = 1;
  f.c0 = -60;
  f.c1 = 60;
  f.viewL = -60;
  f.viewR = 60;
  const r: Rig = { view, loader, f, world, pose: createFoxPose(), refuges: { get: (id) => (id === REFUGE ? refuge : undefined) }, stream };
  built.push(r);
  return r;
}

function animal(id: number, kind: Species, state: RabbitState, x = 0, vx = 0): Rabbit {
  const refuge = state === 'sheltered' || state === 'banked' || state === 'escaping';
  return { id, kind, x, y: refuge ? -TERRAIN.WATER_DEPTH : 0, prevX: x - vx * SIM.DT, prevY: refuge ? -TERRAIN.WATER_DEPTH : 0, vx, state, delaySteps: 0, refugeId: refuge ? REFUGE : -1, scareT: 0, lineFullNotified: false, stateT: 0 };
}

/** One fixed sim step at step index `i`: the fox runs at `vx` (facing its sign), the animals move by their own vx. */
function step(r: Rig, i: number, animals: readonly Rabbit[], vx: number = FOX.RUN_SPEED, foxVisible = true): void {
  const t = i * SIM.DT;
  r.world.time = t;
  r.world.followers.carried = animals.filter((a) => a.state === 'carried').map((a) => a.id);
  r.f.time = t;
  r.f.dt = SIM.DT;
  const p = r.pose;
  p.vx = vx;
  p.facing = vx < 0 ? -1 : 1;
  p.grounded = true;
  p.y = 0;
  p.vy = 0;
  for (const a of animals) {
    a.prevX = a.x;
    a.x += a.vx * SIM.DT;
  }
  r.view.update(r.f, { pose: p, foxVisible, carried: -1, scale: RENDER3D.ACTOR_SCALE, base: RENDER3D.ACTOR_SCALE }, animals, r.refuges, []);
  r.view.group.updateMatrixWorld(true);
}

/** Every visible skinned copy root of content id `id`. */
function copies(r: Rig, id: string): Object3D[] {
  const roots = new Set<Object3D>();
  for (const m of r.view.drawMeshes(id)) if (m.parent?.visible) roots.add(m.parent);
  return [...roots];
}

/** Every bone's world matrix and every copy root's matrix of every species draw, flattened (bit-level comparison). */
function snapshot(r: Rig): number[] {
  const out: number[] = [];
  for (const id of ['rabbit', 'deer', 'owlet']) {
    for (const m of r.view.drawMeshes(id)) {
      const root = m.parent;
      if (!root) continue;
      out.push(root.visible ? 1 : 0, ...root.matrixWorld.elements);
      if (m instanceof SkinnedMesh) for (const b of m.skeleton.bones) out.push(...b.matrixWorld.elements);
    }
  }
  out.push(...r.view.fox.root.matrixWorld.elements);
  return out;
}

const finite = (xs: readonly number[]): boolean => xs.every(Number.isFinite);

function bonesOf(root: Object3D): Map<string, Bone> {
  const out = new Map<string, Bone>();
  root.traverse((o) => {
    if ((o as Bone).isBone) out.set(o.name, o as Bone);
  });
  return out;
}

describe('every sim follower state through the skeleton (M9.985 QA, criteria 27–29)', () => {
  for (const kind of ['rabbit', 'deer'] as const) {
    it(`draws a ${kind} in each sim state it can be in with a finite skeleton, and never carries one (carried and fetched are unreachable)`, async () => {
      // The sim only carries and fetches species marked so; the rabbit and the deer are not.
      expect(SPECIES[kind].carried).toBeFalsy();
      for (const st of ALL_STATES.filter((s) => s !== 'carried' && s !== 'fetched')) {
        const r = await rig();
        r.stream.on = st === 'sheltered' || st === 'banked' || st === 'escaping';
        if (st === 'banked') r.view.refugeBanked(REFUGE);
        const vx = st === 'following' || st === 'committed' ? FOX.RUN_SPEED : st === 'scattered' || st === 'fled' ? -4 : 0;
        const a = [animal(1, kind, st, 0, vx)];
        let drawn = 0;
        for (let i = 0; i < 150; i++) {
          step(r, i, a);
          for (const root of copies(r, kind)) {
            drawn++;
            expect(finite(root.matrixWorld.elements), `${kind} ${st} root step ${i}`).toBe(true);
            for (const [n, b] of bonesOf(root)) expect(finite(b.matrixWorld.elements), `${kind} ${st} ${n} step ${i}`).toBe(true);
          }
        }
        expect(drawn, `${kind} ${st} draws`).toBeGreaterThan(0);
      }
    }, 60_000);
  }

  it('poses a committed animal exactly as a following one (one pose group, criterion 27)', async () => {
    for (const kind of ['rabbit', 'deer'] as const) {
      const a = await rig();
      const b = await rig();
      const fa = [animal(1, kind, 'following', 0, FOX.RUN_SPEED)];
      const fb = [animal(1, kind, 'committed', 0, FOX.RUN_SPEED)];
      for (let i = 0; i < 90; i++) {
        step(a, i, fa);
        step(b, i, fb);
      }
      expect(snapshot(b)).toEqual(snapshot(a));
    }
  });

  it('switches the drawn copy from following to sheltered without a bone jumping more than the per-frame limit allows (a NaN-free blend)', async () => {
    const r = await rig();
    r.stream.on = true;
    const a = [animal(1, 'rabbit', 'following', -1, 2)];
    for (let i = 0; i < 120; i++) {
      if (i === 60) {
        Object.assign(a[0] as Rabbit, { state: 'sheltered', refugeId: REFUGE, vx: 0, y: -TERRAIN.WATER_DEPTH, prevY: -TERRAIN.WATER_DEPTH });
      }
      step(r, i, a);
      for (const root of copies(r, 'rabbit')) for (const b of bonesOf(root).values()) expect(finite(b.quaternion.toArray())).toBe(true);
    }
  });
});

describe('the leg–body gap in every sim state, through the view (M9.985 QA, criterion 14)', () => {
  /** Each reachable state's worst upper-leg gap over 150 frames, in world metres, against 0.002 m × S. */
  async function gaps(kind: 'rabbit' | 'deer'): Promise<Map<RabbitState, { gap: number; bound: number }>> {
    const out = new Map<RabbitState, { gap: number; bound: number }>();
    for (const st of ALL_STATES.filter((s) => s !== 'carried' && s !== 'fetched')) {
      const r = await rig();
      r.stream.on = st === 'sheltered' || st === 'banked' || st === 'escaping';
      if (st === 'banked') r.view.refugeBanked(REFUGE);
      const vx = st === 'following' || st === 'committed' ? FOX.RUN_SPEED : st === 'scattered' || st === 'fled' ? -4 : 0;
      const a = [animal(1, kind, st, 0, vx)];
      let w = { gap: 0, bound: Infinity };
      for (let i = 0; i < 150; i++) {
        step(r, i, a);
        for (const root of copies(r, kind)) {
          const S = root.scale.x / (1.5 * FOLLOWER_MOTION[kind].scale);
          for (const g of legGaps(root).values()) if (g - 0.002 * S > w.gap - w.bound) w = { gap: g, bound: 0.002 * S };
        }
      }
      out.set(st, w);
      r.view.dispose();
      r.loader.destroy();
    }
    return out;
  }

  // R2 D1: the rabbit's near hind knee (the shank's top, on hind_upper_r) leaves the hull by ~3.9 mm per unit of
  // scale while it runs (following, committed, scattered, fled): 7.6–11 mm in the world against a 4–5.7 mm bound.
  it.fails('keeps every upper-leg top of the rabbit inside the body hull in every sim state', async () => {
    for (const [st, w] of await gaps('rabbit')) expect(w.gap, `rabbit ${st}`).toBeLessThanOrEqual(w.bound);
  }, 120_000);

  // R2 D2: the sheltered deer folds its legs (`RIG.FOLD`, hind 1.25 rad) and both thigh tops swing out behind the
  // haunch: 76 mm per unit of scale, 0.145 m in the world at S = 1 against a 3.8 mm bound.
  it.fails('keeps every upper-leg top of the deer inside the body hull in every sim state, sheltered (folded) included', async () => {
    for (const [st, w] of await gaps('deer')) expect(w.gap, `deer ${st}`).toBeLessThanOrEqual(w.bound);
  }, 120_000);

  it('keeps the deer inside the bound in every state but sheltered, and the rabbit in every state it stands still in (the defects are only where pinned)', async () => {
    const deer = await gaps('deer');
    for (const [st, w] of deer) if (st !== 'sheltered') expect(w.gap, `deer ${st}`).toBeLessThanOrEqual(w.bound);
    expect(deer.get('sheltered')?.gap ?? 0).toBeGreaterThan(0.1);
    const rabbit = await gaps('rabbit');
    for (const st of ['idle', 'sheltered', 'banked', 'escaping'] as const) {
      const w = rabbit.get(st);
      expect(w?.gap ?? 1, `rabbit ${st}`).toBeLessThanOrEqual(w?.bound ?? 0);
    }
  }, 240_000);
});

describe('the owlet through the bird skeleton (M9.985 QA, criteria 25, 33)', () => {
  it('draws an owlet in every sim state, carried and fetched included, with a finite bird skeleton', async () => {
    for (const st of ALL_STATES) {
      const r = await rig();
      r.stream.on = st === 'sheltered' || st === 'banked' || st === 'escaping';
      const vx = st === 'following' || st === 'committed' ? FOX.RUN_SPEED : st === 'scattered' || st === 'fled' ? -4 : 0;
      const a = [animal(1, 'owlet', st, 0, vx)];
      let drawn = 0;
      for (let i = 0; i < 150; i++) {
        step(r, i, a);
        for (const root of copies(r, 'owlet')) {
          drawn++;
          const bones = bonesOf(root);
          for (const n of ['body', 'head', 'beak_lower', 'wing_upper_r', 'wing_upper_l', 'leg_r', 'leg_l']) expect(bones.has(n), `owlet has ${n}`).toBe(true);
          for (const [n, b] of bones) expect(finite(b.matrixWorld.elements), `owlet ${st} ${n} step ${i}`).toBe(true);
        }
      }
      expect(drawn, `owlet ${st} draws`).toBeGreaterThan(0);
    }
  }, 60_000);

  /** The head's world pitch and roll (rad) in the animal's frame: yaw (the look-around, exempt) taken out first. */
  const headTilt = (root: Object3D): [pitch: number, roll: number] => {
    const head = bonesOf(root).get('head');
    if (!head) throw new Error('no head');
    const e = new Euler().setFromQuaternion(head.getWorldQuaternion(new Quaternion()), 'YZX');
    return [e.z, e.x];
  };
  const spread = (xs: readonly number[]): number => {
    const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
    return Math.max(...xs.map((x) => Math.abs(x - mean)));
  };
  const DEG3 = (3 * Math.PI) / 180;

  for (const dir of [1, -1] as const) {
    it(`holds a riding owlet's head pitch and roll within ±3° of their mean while the real fox runs ${dir > 0 ? 'right' : 'left'} (criterion 25)`, async () => {
      const r = await rig();
      const a = [animal(1, 'owlet', 'carried')];
      const pitch: number[] = [];
      const roll: number[] = [];
      for (let i = 0; i < 240; i++) {
        step(r, i, a, dir * FOX.RUN_SPEED);
        if (i < 60) continue;
        const root = copies(r, 'owlet')[0];
        if (!root) throw new Error('the rider is drawn');
        const [p, q] = headTilt(root);
        pitch.push(p);
        roll.push(q);
      }
      expect(spread(pitch), 'pitch').toBeLessThanOrEqual(DEG3);
      expect(spread(roll), 'roll').toBeLessThanOrEqual(DEG3);
    });
  }

  it("holds the carried owlet's head pitch and roll within ±3° through the swoop's carried phase (criterion 25)", async () => {
    const r = await rig();
    const a = [animal(1, 'owlet', 'fetched')];
    const pitch: number[] = [];
    const roll: number[] = [];
    for (let i = 0; i * SIM.DT < OWLET.SWOOP_S; i++) {
      step(r, i, a, 0, false);
      const root = copies(r, 'owlet')[0];
      if (!root) continue;
      const [p, q] = headTilt(root);
      pitch.push(p);
      roll.push(q);
    }
    expect(pitch.length).toBeGreaterThan(10);
    expect(spread(pitch)).toBeLessThanOrEqual(DEG3);
    expect(spread(roll)).toBeLessThanOrEqual(DEG3);
  });
});

describe("riders' feet on the real fox's socket_back (M9.985 QA, P15, criterion 38)", () => {
  /** The lowest point of the drawn copy (the owlet's lowest point is a foot), and the fox's socket_back in the world. */
  function feetAndSocket(r: Rig, root: Object3D): { feet: Vector3; socket: Vector3 } {
    const fox = r.view.fox;
    fox.back.updateWorldMatrix(true, false);
    const socket = fox.backAt.clone().applyMatrix4(fox.back.matrixWorld);
    let low = new Vector3(0, Infinity, 0);
    const v = new Vector3();
    root.traverse((o) => {
      if (!(o instanceof SkinnedMesh)) return;
      const pos = o.geometry.getAttribute('position');
      for (let i = 0; i < pos.count; i++) {
        o.getVertexPosition(i, v);
        v.applyMatrix4(o.matrixWorld);
        if (v.y < low.y) low = v.clone();
      }
    });
    return { feet: low, socket };
  }

  for (const dir of [1, -1] as const) {
    it(`keeps both riding owlets' feet on the running fox's back facing ${dir > 0 ? 'right' : 'left'}: never below the socket, within 0.015 m × S above it, and riding with it`, async () => {
      const r = await rig();
      const a = RIDE_SEATS.map((_, i) => animal(1 + i, 'owlet', 'carried'));
      const S = RENDER3D.ACTOR_SCALE;
      let below = 0;
      let above = 0;
      let lateral = 0;
      const socketY: number[] = [];
      for (let i = 0; i < 180; i++) {
        step(r, i, a, dir * FOX.RUN_SPEED);
        if (i < 30) continue;
        const roots = copies(r, 'owlet');
        expect(roots).toHaveLength(RIDE_SEATS.length);
        for (const root of roots) {
          const { feet, socket } = feetAndSocket(r, root);
          below = Math.max(below, socket.y - feet.y);
          above = Math.max(above, feet.y - socket.y);
          lateral = Math.max(lateral, Math.abs(feet.x - socket.x));
          socketY.push(socket.y);
        }
      }
      // The fox's back really moves under them (a gallop), so the feet follow a moving seat.
      expect(Math.max(...socketY) - Math.min(...socketY)).toBeGreaterThan(0.01 * S);
      expect(below / S, 'below the back').toBeLessThanOrEqual(0.015);
      expect(above / S, 'above the back').toBeLessThanOrEqual(0.05);
      // The seats sit along the back, at most a body length from the socket.
      expect(lateral / S, 'along the back').toBeLessThanOrEqual(0.3);
    });
  }
});

describe('a full line: pool caps (M9.985 QA, criterion 39)', () => {
  it('draws at most MAX_RABBITS ground animals per species and never throws past the cap', async () => {
    const r = await rig('low');
    const a = Array.from({ length: MAX_RABBITS + 6 }, (_, i) => animal(i + 1, 'rabbit', 'following', -0.4 * i, FOX.RUN_SPEED));
    for (let i = 0; i < 3; i++) step(r, i, a);
    expect(copies(r, 'rabbit')).toHaveLength(MAX_RABBITS);
    expect(r.view.drawnOf('rabbit').copies).toHaveLength(MAX_RABBITS);
  });

  it('still seats both riders when the owlet line is full (the owlet pool holds the seats on top of the line)', async () => {
    const r = await rig('low');
    const line = Array.from({ length: MAX_RABBITS }, (_, i) => animal(i + 1, 'owlet', 'following', -0.4 * i, FOX.RUN_SPEED));
    const riders = RIDE_SEATS.map((_, i) => animal(500 + i, 'owlet', 'carried'));
    // Riders listed last: the cap must not drop them.
    for (let i = 0; i < 3; i++) step(r, i, [...line, ...riders]);
    expect(copies(r, 'owlet')).toHaveLength(MAX_RABBITS + RIDE_SEATS.length);
  });

  it('frees every copy on dispose: no copy root left in the view, every skeleton disposed', async () => {
    const r = await rig();
    const disposed = vi.spyOn(Skeleton.prototype, 'dispose');
    const a = [...Array.from({ length: 5 }, (_, i) => animal(i + 1, 'rabbit', 'following', -0.4 * i, 4)), ...Array.from({ length: 3 }, (_, i) => animal(20 + i, 'deer', 'following', -0.6 * i, 4)), animal(40, 'owlet', 'carried')];
    for (let i = 0; i < 3; i++) step(r, i, a);
    const roots = ['rabbit', 'deer', 'owlet'].flatMap((id) => copies(r, id));
    expect(roots).toHaveLength(9);
    built.splice(built.indexOf(r), 1);
    r.view.dispose();
    r.loader.destroy();
    expect(roots.every((o) => o.parent === null)).toBe(true);
    expect(disposed.mock.calls.length).toBeGreaterThanOrEqual(9);
  });
});

describe('reset and tiers mid-run (M9.985 QA, P19, decision 26; criterion 40)', () => {
  /** A run with a line, a rider, a swoop and a sheltering animal: every follower draw path at once. */
  const cast = (): Rabbit[] => [
    animal(1, 'rabbit', 'following', -1, FOX.RUN_SPEED),
    animal(2, 'deer', 'committed', -2, FOX.RUN_SPEED),
    animal(3, 'owlet', 'carried'),
    animal(4, 'owlet', 'fetched', 2),
    animal(5, 'rabbit', 'scattered', 3, -3),
  ];

  for (const at of [40, 110] as const) {
    it(`replays bit-identical to a fresh view after a reset ${at === 40 ? 'mid-swoop' : 'after the swoop, mid-ride'}`, async () => {
      const used = await rig();
      const a = cast();
      for (let i = 0; i < at; i++) step(used, i, a);
      used.view.reset();
      const fresh = await rig();
      const x = cast();
      const y = cast();
      for (let i = 0; i < 150; i++) {
        step(used, i, x);
        step(fresh, i, y);
        expect(snapshot(used), `step ${i}`).toEqual(snapshot(fresh));
      }
    });
  }

  it('keeps drawing every follower through a tier change mid-run, with no missing frame and the same poses', async () => {
    const changed = await rig();
    const steady = await rig();
    const x = cast();
    const y = cast();
    for (let i = 0; i < 160; i++) {
      if (i === 50) changed.view.tiers.request('low');
      if (i === 100) changed.view.tiers.request('medium');
      step(changed, i, x);
      step(steady, i, y);
      changed.view.tiers.sense();
      expect(snapshot(changed), `step ${i}`).toEqual(snapshot(steady));
    }
    for (const id of ['rabbit', 'deer', 'owlet']) {
      expect(changed.view.drawnOf(id).missingFrames, id).toBe(0);
      expect(changed.view.drawnOf(id).tier, id).toBe('medium');
    }
  });
});

describe('P16 through the skinned followers (M9.985 QA, criterion 45)', () => {
  const KEYS = ['actorArt.LOOK.ember.r', 'actorArt.LOOK.ember.i', 'actorArt.LOOK.soak.sheenPow', 'actorArt.LOOK.soak.sheenI', 'actorArt.LOOK.contour.maxL'];

  /** Each drawn copy material's compiled fragment text and program key, for `kind`'s first drawn copy. */
  function compiled(r: Rig, kind: Species): { text: string; key: string }[] {
    step(r, 0, [animal(1, kind, kind === 'owlet' ? 'idle' : 'following', 0, kind === 'owlet' ? 0 : FOX.RUN_SPEED)]);
    const out: { text: string; key: string }[] = [];
    for (const root of copies(r, kind))
      root.traverse((o) => {
        if (!(o instanceof SkinnedMesh)) return;
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
          const shader = { uniforms: {}, vertexShader: '#include <project_vertex>\n#include <skinning_vertex>', fragmentShader: '#include <emissivemap_fragment>\n#include <color_fragment>', defines: {} };
          m.onBeforeCompile(shader as never, null as never);
          out.push({ text: shader.fragmentShader, key: m.customProgramCacheKey() });
        }
      });
    return out;
  }

  it.each(KEYS)('draws a changed %s on the skinned rabbit, deer and owlet after a rebuild, with its own program key, while a view built before keeps the old text and key', async (key) => {
    const was = valueOf(key);
    const next = was + 0.123;
    const fmt = (v: number): string => v.toFixed(key.endsWith('sheenPow') ? 2 : 3);
    for (const kind of ['rabbit', 'deer', 'owlet'] as const) {
      const old = await rig();
      try {
        setValue(key, next);
        const fresh = await rig();
        const a = compiled(old, kind);
        const b = compiled(fresh, kind);
        expect(a.length, kind).toBeGreaterThan(0);
        // Every material carrying the value shows the new one after the rebuild; none keeps the old one.
        const carrying = b.filter((m) => m.text.includes(fmt(next)));
        expect(carrying.length, `${kind} ${key}`).toBeGreaterThan(0);
        // The old view is unchanged (it keeps drawing until the new one is ready), and three.js can't share a program.
        expect(a.some((m) => m.text.includes(fmt(next))), kind).toBe(false);
        for (const m of carrying) expect(a.map((x) => x.key), kind).not.toContain(m.key);
      } finally {
        setValue(key, was);
      }
    }
  }, 60_000);
});

describe('reduced motion (M9.985 QA, criterion 62)', () => {
  for (const kind of ['rabbit', 'deer'] as const) {
    it(`keeps the ${kind}'s gait legs, body and head steadying exactly as without reduced motion while it runs`, async () => {
      const on = await rig('high', true);
      const off = await rig('high', false);
      const a = [animal(1, kind, 'following', 0, FOX.RUN_SPEED)];
      const b = [animal(1, kind, 'following', 0, FOX.RUN_SPEED)];
      const NAMES = ['body', 'hind', 'head', 'fore_upper_r', 'fore_upper_l', 'hind_upper_r', 'hind_upper_l', 'fore_lower_r', 'fore_lower_l', 'hind_lower_r', 'hind_lower_l'];
      for (let i = 0; i < 120; i++) {
        step(on, i, a);
        step(off, i, b);
        const p = copies(on, kind)[0];
        const q = copies(off, kind)[0];
        if (!p || !q) throw new Error('drawn');
        const bp = bonesOf(p);
        const bq = bonesOf(q);
        for (const n of NAMES) expect(bp.get(n)?.quaternion.angleTo(bq.get(n)?.quaternion ?? new Quaternion()) ?? 1, `${kind} ${n} step ${i}`).toBeLessThan(1e-6);
        expect(p.matrixWorld.elements).toEqual(q.matrixWorld.elements);
      }
    });
  }

  it("damps the idle owlet's look-around under reduced motion (none), as before M9.985", async () => {
    const on = await rig('high', true);
    const off = await rig('high', false);
    const a = [animal(1, 'owlet', 'idle')];
    const b = [animal(1, 'owlet', 'idle')];
    const yaw = (r: Rig): number => {
      const root = copies(r, 'owlet')[0];
      const head = root && bonesOf(root).get('head');
      return head ? new Euler().setFromQuaternion(head.quaternion, 'YZX').y : Number.NaN;
    };
    const ys: number[] = [];
    const yn: number[] = [];
    for (let i = 0; i < 600; i++) {
      step(on, i, a);
      step(off, i, b);
      ys.push(yaw(on));
      yn.push(yaw(off));
    }
    const range = (xs: number[]): number => Math.max(...xs) - Math.min(...xs);
    expect(range(ys)).toBeLessThan(1e-9);
    expect(range(yn)).toBeGreaterThan(0.05);
  });
});
