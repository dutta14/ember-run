/**
 * M7 visual blend with a test-only biome (architecture §7, PM criterion 37). Drives the real `ThreeRenderer` against a
 * minimal fake `WebGLRenderer` (the `renderParity.test.ts` approach; that pinned file is untouched) with the biome
 * injected as a registry row. No render or audio file knows it exists.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Color, HemisphereLight, Material, Object3D, Scene } from 'three';
import { BIOME_PRESENTATION, mixPresentation, type BiomePresentation } from '../../biomes/presentation';
import { PINE_PRESENTATION } from '../../biomes/pine/presentation';
import { BiomeSampler } from '../../biomes/sampler';
import { PINE_ONLY, pickSide, type BiomeSchedule } from '../../biomes/schedule';
import { TEST_PRESENTATION, TEST_SCHEDULE } from '../../biomes/testBiome.fixture';
import { createScene, updateScene, type SceneInput } from '../../audio/scene';
import { atmosphere } from '../shared/palette';
import { World } from '../../sim/world';
import type { Frame } from './frame';

const gl = vi.hoisted(() => ({ exposure: 1 }));
/** Set while `TreesView.update` / `Backdrop.update` run, and the shares of the latest species pick. */
const pick = vi.hoisted(() => ({ row: '', id: 0, shares: null as unknown, sp: '' }));

vi.mock('three', async (importOriginal) => {
  const t = await importOriginal<typeof import('three')>();
  class FakeWebGLRenderer {
    constructor() {
      let pr = 1;
      let w = 1;
      let h = 1;
      const clear = new t.Color();
      let target: unknown = null;
      const data: Record<string, unknown> = {
        domElement: document.createElement('canvas'),
        info: { autoReset: true, reset: () => {}, render: { calls: 0, triangles: 0, frame: 0 }, memory: { geometries: 0, textures: 0 }, programs: [] },
        shadowMap: { enabled: false, type: 0, autoUpdate: true, needsUpdate: false },
        autoClear: true,
        toneMappingExposure: 1,
      };
      const impl: Record<string, (...a: never[]) => unknown> = {
        setPixelRatio: (v: number) => void (pr = v),
        getPixelRatio: () => pr,
        setSize: (a: number, b: number) => {
          w = a;
          h = b;
        },
        getSize: (v: InstanceType<typeof t.Vector2>) => v.set(w, h),
        getDrawingBufferSize: (v: InstanceType<typeof t.Vector2>) => v.set(w * pr, h * pr).floor(),
        getRenderTarget: () => target,
        setRenderTarget: (rt: unknown) => void (target = rt),
        getClearColor: (c: InstanceType<typeof t.Color>) => c.copy(clear),
        setClearColor: (c: number | InstanceType<typeof t.Color>) => void clear.set(c),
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
        set(o, p, v) {
          if (p === 'toneMappingExposure') gl.exposure = v as number;
          if (typeof p === 'string') o[p] = v;
          return true;
        },
      });
    }
  }
  return { ...t, WebGLRenderer: FakeWebGLRenderer };
});

vi.mock('../../biomes/gameplay', async (orig) => {
  const m = await orig<typeof import('../../biomes/gameplay')>();
  const { TEST_GAMEPLAY } = await import('../../biomes/testBiome.fixture');
  return { ...m, BIOME_GAMEPLAY: { ...m.BIOME_GAMEPLAY, test: TEST_GAMEPLAY, mid: TEST_GAMEPLAY } };
});
vi.mock('../../biomes/presentation', async (orig) => {
  const m = await orig<typeof import('../../biomes/presentation')>();
  const { TEST_PRESENTATION } = await import('../../biomes/testBiome.fixture');
  const { PINE_PRESENTATION } = await import('../../biomes/pine/presentation');
  // `mid`: the t = 0.5 mix as a pure biome, the reference for the blend at x = 920.
  const mid = structuredClone(TEST_PRESENTATION) as typeof TEST_PRESENTATION;
  m.mixPresentation(PINE_PRESENTATION, TEST_PRESENTATION, 0.5, mid);
  return { ...m, BIOME_PRESENTATION: { ...m.BIOME_PRESENTATION, test: TEST_PRESENTATION, mid } };
});
vi.mock('./treeSpecies', async (orig) => {
  const m = await orig<typeof import('./treeSpecies')>();
  return {
    ...m,
    pickSpecies: (id: number, shares: readonly number[]) => {
      pick.id = id;
      pick.shares = shares;
      const sp = m.pickSpecies(id, shares);
      pick.sp = sp;
      return sp;
    },
  };
});

const SEED = 20261225;
const only = (id: string): BiomeSchedule => ({ cycle: [id], lengthM: 800, transitionM: 240 });
const TEST_ONLY = only('test');
const MID_ONLY = only('mid');

interface Look {
  fog: number[];
  skyTop: number[];
  hemiSky: number[];
  exposure: number[];
  litter: number[];
}
type Uniforms = Record<string, { value: unknown } | undefined>;

type Renderer = Awaited<ReturnType<typeof import('./ThreeRenderer').ThreeRenderer.create>>;
let r: Renderer;
const restores: (() => void)[] = [];
/** Recorded tree instances: row, x, drawn species, the share pick before row rules, its biome side and id. */
interface TreeRec {
  row: string;
  x: number;
  sp: string;
  picked: string;
  side: number;
  id: number;
}
const trees: TreeRec[] = [];

beforeAll(async () => {
  const host = document.createElement('div');
  document.body.appendChild(host);
  Object.defineProperty(host, 'clientWidth', { value: 960, configurable: true });
  Object.defineProperty(host, 'clientHeight', { value: 540, configurable: true });
  const sideOf = (sh: unknown): number => (PINE_PRESENTATION.vegetation.shares.some((s) => s === sh) ? 0 : TEST_PRESENTATION.vegetation.shares.some((s) => s === sh) ? 1 : -1);
  const wrap = (proto: Record<string, unknown>, name: string, fn: (orig: (...a: unknown[]) => unknown) => (this: unknown, ...a: unknown[]) => unknown): void => {
    const orig = proto[name] as (...a: unknown[]) => unknown;
    proto[name] = fn(orig);
    restores.push(() => (proto[name] = orig));
  };
  const asProto = (c: { prototype: object }): Record<string, unknown> => c.prototype as Record<string, unknown>;
  const inRow = (row: string) => (orig: (...a: unknown[]) => unknown) =>
    function (this: unknown, ...a: unknown[]) {
      pick.row = row;
      try {
        return orig.apply(this, a);
      } finally {
        pick.row = '';
      }
    };
  wrap(asProto((await import('./trees')).TreesView), 'update', inRow('gameplay'));
  wrap(asProto((await import('./backdrop')).Backdrop), 'update', inRow('backdrop'));
  wrap(asProto((await import('./forest')).Forest), 'add', (orig) =>
    function (this: unknown, ...a: unknown[]) {
      if (pick.row) trees.push({ row: pick.row, x: (this as { tmp: { x: number } }).tmp.x, sp: String(a[0]), picked: pick.sp, side: sideOf(pick.shares), id: pick.id });
      return orig.apply(this, a);
    },
  );
  const { ThreeRenderer } = await import('./ThreeRenderer');
  r = await ThreeRenderer.create(host, { quality: 'high', flags: { reducedMotion: false, reducedFlash: false }, autoFallback: true, callbacks: { onFallbackRequest: () => {}, onContextLost: () => {}, onContextRestored: () => {}, onTierChange: () => {} } });
});

afterAll(() => {
  r.destroy();
  for (const f of restores) f();
});

function materialsOf(o: Object3D): Material[] {
  const m = (o as Object3D & { material?: Material | Material[] }).material;
  return m ? (Array.isArray(m) ? m : [m]) : [];
}

/** The uniform objects of every material: its own (`ShaderMaterial`) and those its `onBeforeCompile` hook adds. */
function uniformsOf(scene: Scene): Uniforms[] {
  const out: Uniforms[] = [];
  scene.traverse((o) => {
    for (const m of materialsOf(o)) {
      const own = (m as Material & { uniforms?: Uniforms }).uniforms;
      if (own) out.push(own);
      const shader = { uniforms: {} as Uniforms, vertexShader: '', fragmentShader: '', defines: {} };
      m.onBeforeCompile(shader as never, null as never);
      out.push(shader.uniforms);
    }
  });
  return out;
}

const rgb = (c: Color): number[] => [c.r, c.g, c.b];
function colorUniform(all: Uniforms[], name: string): number[] {
  const u = all.find((x) => x[name] !== undefined)?.[name];
  if (!u) throw new Error(`no uniform ${name}`);
  return rgb(u.value as Color);
}

/** A fresh run on `schedule` with the fox placed at `x`, rendered for a few frames. */
function show(schedule: BiomeSchedule | undefined, x: number, frames = 3): World {
  const w = new World({ seed: SEED, completedObjectives: [], feel: true, biomes: schedule });
  place(w, x);
  r.resetRun(w);
  for (let i = 0; i < frames; i++) r.render(w, 'play', 1, 1 / 60, 16);
  return w;
}

function place(w: World, x: number): void {
  w.terrain.ensure(x + 400);
  const f = w.fox;
  f.x = f.prevX = x;
  f.y = f.prevY = w.terrain.heightAt(x);
  r.snapCamera(w);
}

function look(): Look {
  const all = uniformsOf(r.scene);
  let hemi: HemisphereLight | null = null;
  r.scene.traverse((o) => {
    if ((o as HemisphereLight).isHemisphereLight) hemi = o as HemisphereLight;
  });
  if (!hemi) throw new Error('no hemisphere light');
  return { fog: colorUniform(all, 'uFogColor'), skyTop: colorUniform(all, 'uTop'), hemiSky: rgb((hemi as HemisphereLight).color), exposure: [gl.exposure], litter: colorUniform(all, 'uGdLitter') };
}

const frameLook = (): BiomePresentation => (r as unknown as { frame: Frame }).frame.look;
const KEYS = ['fog', 'skyTop', 'hemiSky', 'exposure', 'litter'] as const;

describe('test biome: visual blend (PM 37)', () => {
  it('reads pine itself at x = 500 and matches a pine-only run (a)', () => {
    show(PINE_ONLY, 500);
    const pine = look();
    show(TEST_SCHEDULE, 500);
    expect(frameLook()).toBe(PINE_PRESENTATION);
    expect(look()).toEqual(pine);
  });

  it('lies strictly between pine and test at x = 920 and equals the t = 0.5 mix (b)', () => {
    show(PINE_ONLY, 920);
    const pine = look();
    show(TEST_ONLY, 920);
    const test = look();
    show(MID_ONLY, 920);
    const mid = look();
    show(TEST_SCHEDULE, 920);
    const at = look();
    expect(at).toEqual(mid);
    for (const k of KEYS) {
      at[k].forEach((v, i) => {
        const a = pine[k][i] ?? NaN;
        const b = test[k][i] ?? NaN;
        expect(v, `${k}[${i}]`).toBeGreaterThan(Math.min(a, b));
        expect(v, `${k}[${i}]`).toBeLessThan(Math.max(a, b));
      });
    }
  });

  it('equals a test-only run at x = 1300 (c)', () => {
    show(TEST_ONLY, 1300);
    const test = look();
    show(TEST_SCHEDULE, 1300);
    expect(frameLook()).toBe(BIOME_PRESENTATION.test);
    expect(look()).toEqual(test);
    expect(look().fog).not.toEqual((show(PINE_ONLY, 1300), look().fog));
  });

  it('picks each tree from its own biome: aspen in the test stretch, pine before, sides by pickSide (d)', { timeout: 20_000 }, () => {
    const run = (schedule: BiomeSchedule, xs: number[]): TreeRec[] => {
      trees.length = 0;
      const w = show(schedule, xs[0] ?? 0, 1);
      for (const x of xs) {
        place(w, x);
        r.render(w, 'play', 1, 1 / 60, 16);
      }
      return trees.slice();
    };
    const span = (a: number, b: number, step: number): number[] => Array.from({ length: Math.floor((b - a) / step) + 1 }, (_, k) => a + k * step);
    const xs = span(260, 1640, 20);
    const got = run(TEST_SCHEDULE, xs);
    const pine = run(PINE_ONLY, xs);
    const s = new BiomeSampler(TEST_SCHEDULE, BIOME_PRESENTATION, mixPresentation);
    const before = (t: TreeRec[]): string[] => t.filter((e) => e.x < 800).map((e) => `${e.row}:${e.x}:${e.sp}`);

    const pure = got.filter((e) => e.x >= 1040 && e.x < 1600);
    expect(pure.filter((e) => e.row === 'gameplay').length).toBeGreaterThan(20);
    expect(pure.filter((e) => e.row === 'backdrop').length).toBeGreaterThan(100);
    for (const e of pure) expect(e.picked, `${e.row} tree at ${e.x}`).toBe('aspen');
    // Backdrop rows keep their floating-crown rule (an aspen above 1.1 × the row's hMax becomes pine/fir, decision 19).
    for (const e of pure) if (e.row === 'gameplay') expect(e.sp, `gameplay tree at ${e.x}`).toBe('aspen');
    const backdrop = pure.filter((e) => e.row === 'backdrop');
    expect(backdrop.filter((e) => e.sp === 'aspen').length).toBeGreaterThan(backdrop.length * 0.6);
    expect(before(got)).toEqual(before(pine));

    const blend = got.filter((e) => e.x >= 800 && e.x < 1040);
    for (const e of blend) expect(e.side, `${e.row} tree at ${e.x}`).toBe(pickSide(s.blendAt(e.x), e.id));
    const share = [800, 880, 960].map((x0) => {
      const bin = blend.filter((e) => e.x >= x0 && e.x < x0 + 80);
      return bin.filter((e) => e.sp === 'aspen').length / bin.length;
    });
    expect(share[1]).toBeGreaterThanOrEqual(share[0] ?? Infinity);
    expect(share[2]).toBeGreaterThanOrEqual(share[1] ?? Infinity);
  });

  it('gives the 2D atmosphere from the sampler between pine and test at x = 920 and pine at 500 (e)', () => {
    const s = new BiomeSampler(TEST_SCHEDULE, BIOME_PRESENTATION, mixPresentation);
    expect(atmosphere(0.4, s.at(500).ATMOS)).toEqual(atmosphere(0.4, PINE_PRESENTATION.ATMOS));
    const chans = (c: number): number[] => [(c >> 16) & 255, (c >> 8) & 255, c & 255];
    for (const n of [0, 1]) {
      const at = atmosphere(n, s.at(920).ATMOS);
      const a = atmosphere(n, PINE_PRESENTATION.ATMOS);
      const b = atmosphere(n, TEST_PRESENTATION.ATMOS);
      for (const k of ['skyTop', 'skyMid', 'skyHorizon', 'haze', 'groundBody', 'groundTop', 'grass', 'water'] as const) {
        chans(at[k]).forEach((v, i) => {
          const lo = Math.min(chans(a[k])[i] ?? NaN, chans(b[k])[i] ?? NaN);
          const hi = Math.max(chans(a[k])[i] ?? NaN, chans(b[k])[i] ?? NaN);
          expect(v, `n ${n} ${k}[${i}]`).toBeGreaterThan(lo);
          expect(v, `n ${n} ${k}[${i}]`).toBeLessThan(hi);
        });
      }
    }
  });

  it('sets the wind bed from the biome at the fox: −30 dB / 480 Hz, −35 / 400 mid-blend, −40 / 320 in pine (f)', () => {
    const s = new BiomeSampler(TEST_SCHEDULE, BIOME_PRESENTATION, mixPresentation);
    const calm: Omit<SceneInput, 'windDb' | 'windHz'> = { foxX: 0, foxVx: 0, grounded: true, inWater: false, surface: 'grass', fireGap: 120, exposure: 0, wind: 0, windSwell: 0, waterX: null, carrying: false, emberLife: 0, heatHigh: false, heat: 0, speed: 0 };
    const bed = (x: number): [number, number] => {
      const sc = updateScene({ ...calm, foxX: x, ...s.at(x).ambience }, createScene());
      return [20 * Math.log10(sc.wind), sc.windCenter];
    };
    for (const [x, db, hz] of [[1300, -30, 480], [920, -35, 400], [500, -40, 320]] as const) {
      const [gotDb, gotHz] = bed(x);
      expect(gotDb).toBeCloseTo(db, 9);
      expect(gotHz).toBe(hz);
    }
  });
});

describe('test biome: samplers follow the run (decisions 17 and 20)', () => {
  /** Every colour uniform in the scene, by name and order: the whole biome-tinted look, not just the five probes. */
  const colours = (): [string, number[]][] =>
    uniformsOf(r.scene).flatMap((u) => Object.entries(u).flatMap(([k, v]) => ((v?.value as Color | undefined)?.isColor ? [[k, rgb(v?.value as Color)] as [string, number[]]] : [])));

  it('keeps the 3D sampler for a new run on the same schedule object and rebuilds it once for a new one', () => {
    const sampler = (): unknown => (r as unknown as { frame: Frame }).frame.biomes;
    show(TEST_SCHEDULE, 500);
    const first = sampler();
    show(TEST_SCHEDULE, 920);
    expect(sampler()).toBe(first);
    show({ ...TEST_SCHEDULE }, 920);
    const rebuilt = sampler();
    expect(rebuilt).not.toBe(first);
    r.render(new World({ seed: SEED, completedObjectives: [], feel: true, biomes: (rebuilt as BiomeSampler<BiomePresentation>).schedule }), 'play', 1, 1 / 60, 16);
    expect(sampler()).toBe(rebuilt);
  });

  it('shows the test look on the very first frame of a test run that follows a pine run (values seeded as pine)', () => {
    show(TEST_ONLY, 1300, 4);
    const settled = colours();
    show(PINE_ONLY, 1300, 4);
    expect(colours()).not.toEqual(settled);
    show(TEST_ONLY, 1300, 1);
    expect(colours()).toEqual(settled);
  });

  it('shows the pine look on the first frame of a pine run that follows a test run', () => {
    show(PINE_ONLY, 500, 4);
    const settled = colours();
    show(TEST_ONLY, 500, 4);
    show(PINE_ONLY, 500, 1);
    expect(colours()).toEqual(settled);
  });

  it('feeds GameAudio the wind bed of the biome at the fox and rebuilds its sampler for a new schedule', async () => {
    const { AudioEngine } = await import('../../audio/AudioEngine');
    const { GameAudio } = await import('../../game/gameAudio');
    const { SettingsSession } = await import('../../game/settings');
    const { SafeStorage } = await import('../../game/storage');
    const { createAppStore } = await import('../../ui/store');
    const scenes: { windCenter: number; wind: number }[] = [];
    const spy = vi.spyOn(AudioEngine.prototype, 'update').mockImplementation((scene) => void (scene && scenes.push({ windCenter: scene.windCenter, wind: scene.wind })));
    try {
      const store = createAppStore();
      store[1]('screen', 'playing');
      const data = new Map<string, string>();
      const session = new SettingsSession(new SafeStorage({ getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) }), store);
      const audio = new GameAudio(store, session, null as never, true);
      const centreAt = (schedule: BiomeSchedule, x: number): number => {
        const w = new World({ seed: SEED, completedObjectives: [], feel: true, biomes: schedule });
        w.terrain.ensure(x + 400);
        w.fox.x = w.fox.prevX = x;
        w.fox.y = w.fox.prevY = w.terrain.heightAt(x);
        audio.update(w, 0, false, 1 / 60, 1 / 60);
        return scenes.at(-1)?.windCenter ?? NaN;
      };
      expect(centreAt(TEST_SCHEDULE, 1300)).toBe(480);
      expect(centreAt(TEST_SCHEDULE, 920)).toBe(400);
      expect(centreAt(TEST_SCHEDULE, 500)).toBe(320);
      expect(centreAt(PINE_ONLY, 1300)).toBe(320);
      expect(centreAt(TEST_ONLY, 500)).toBe(480);
      audio.dispose();
    } finally {
      spy.mockRestore();
    }
  });
});
