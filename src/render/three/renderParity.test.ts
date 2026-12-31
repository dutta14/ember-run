/**
 * M6 render-side parity proof (architecture §4.3, PM criteria 2, 16, 34): drives the real `ThreeRenderer` over a seeded
 * run against a recording fake `WebGLRenderer` and pins, per phase, a hash of (1) every call into the scene parts in
 * order, (2) every call and property write on the GL renderer (draw order, targets, clear colour, exposure), and
 * (3) a digest of the scene graph (construction order via relative Object3D / Material ids, transforms, renderOrder,
 * shadow flags, uniforms, geometry buffers), the overlay DOM, `debugInfo` and `diagnostics()`.
 *
 * Written before any M6 move; the pinned values are never edited during M6. A refactor that reorders construction,
 * `scene.add`, a per-frame update, a uniform write or a dispose changes a hash.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { BufferAttribute, Camera, Material, Object3D, Scene, Texture } from 'three';
import { Autopilot } from '../../game/autopilot';
import { Feel } from '../../game/feel';
import { SIM } from '../../config/rules/engine';
import { NO_INPUT, type GameEvent, type Input } from '../../sim/types';
import { World } from '../../sim/world';
import type { QualityTier } from '../types';

const rec = vi.hoisted(() => ({
  on: false,
  scene: null as unknown as Scene,
  camera: null as unknown as Camera,
  log: [] as string[],
  push(s: string): void {
    if (this.on) this.log.push(s);
  },
}));

vi.mock('three', async (importOriginal) => {
  const t = await importOriginal<typeof import('three')>();
  const summ = (a: unknown): string => {
    if (a === null || a === undefined) return String(a);
    if (typeof a === 'number' || typeof a === 'boolean' || typeof a === 'string') return String(a);
    if (a instanceof t.Color) return `#${a.getHexString()}`;
    if (a instanceof t.Vector2) return `v2(${a.x},${a.y})`;
    if (a instanceof t.Camera) {
      const c = a as Camera & { fov?: number; aspect?: number };
      return `${c.type}(${c.position.toArray().join()}|${c.quaternion.toArray().join()}|${c.fov}|${c.aspect}|${c.projectionMatrix.elements.join()})`;
    }
    if (a instanceof t.Object3D) return `${a.type}:${a.name}`;
    if (a instanceof t.WebGLRenderTarget) return `RT(${a.width}x${a.height},${a.samples})`;
    return (a as object).constructor?.name ?? 'obj';
  };
  class FakeWebGLRenderer {
    constructor() {
      const canvas = document.createElement('canvas');
      let pr = 1;
      let w = 1;
      let h = 1;
      const clear = new t.Color();
      let target: unknown = null;
      const data: Record<string, unknown> = {
        domElement: canvas,
        info: { autoReset: true, reset: () => rec.push('info.reset'), render: { calls: 0, triangles: 0, frame: 0 }, memory: { geometries: 0, textures: 0 }, programs: [] },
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
        compileAsync: (scene: Scene, camera: Camera) => {
          rec.scene = scene;
          rec.camera = camera;
          return Promise.resolve();
        },
      };
      return new Proxy(data, {
        get(o, p) {
          if (typeof p === 'symbol') return undefined;
          const f = impl[p];
          if (f || !(p in o)) {
            return (...args: never[]) => {
              rec.push(`gl.${p}(${args.map(summ).join(',')})`);
              return f?.(...args);
            };
          }
          return o[p];
        },
        set(o, p, v) {
          if (typeof p === 'string') {
            rec.push(`gl.${p}=${summ(v)}`);
            o[p] = v;
          }
          return true;
        },
      });
    }
  }
  return { ...t, WebGLRenderer: FakeWebGLRenderer };
});

// Every part method that existed when this test was pinned (M6 WP-0). A call into any of them is traced by name.
const TRACED: Record<string, readonly string[]> = {
  CameraRig: ['projectToScreen', 'resize', 'snap', 'kick', 'widen', 'addTrauma', 'follow', 'place', 'title', 'update', 'apply'],
  SkyQuads: ['setCloudX', 'setOverlay', 'dispose'],
  Ridges: ['setSeed', 'update', 'farCrest', 'build', 'antiComb', 'smoothNormals', 'dispose'],
  SkyAnchor: ['apply'],
  TreeBlobs: ['begin', 'push', 'end', 'dispose'],
  SunShadow: ['fit'],
  InsetView: ['aim', 'renderScene', 'composite', 'dispose'],
  Forest: ['begin', 'add', 'green', 'end', 'setShadows', 'setAlphaToCoverage', 'dispose'],
  Backdrop: ['update', 'fgFloating', 'fgMinInnerNdc', 'updatePines', 'updateFg', 'dispose'],
  TerrainView: ['update', 'dispose'],
  TreesView: ['reset', 'update', 'dispose'],
  FireView: ['reset', 'preheatCell', 'gutter', 'gutterK', 'jumpArc', 'spotArc', 'score', 'update', 'backWall', 'updateArcs', 'updateLights', 'dispose'],
  SmokeView: ['reset', 'recordWind', 'windAgo', 'drift', 'update', 'dispose'],
  PropsView: ['chunk', 'update', 'reset', 'dispose'],
  ActorsView: ['reset', 'bone', 'recruitRing', 'dropRing', 'refugeBanked', 'update', 'probeTargets', 'pushBackdrops', 'updateFox', 'memFor', 'updateRabbits', 'drawRider', 'drawSwoop', 'callPose', 'dispose'],
  RefugeLayer: ['reset', 'banked', 'failed', 'entered', 'bankAge', 'failAge', 'dangerOf', 'update', 'dispose'],
  JuiceView: ['reset', 'rand', 'emit', 'land', 'dash', 'speedLines', 'emberFlash', 'backburnLit', 'followerPop', 'bankedBurst', 'gutter', 'update', 'dispose'],
  Overlay: ['marker', 'endMarkers', 'setInset', 'firebreak', 'meadowLabel', 'dispose'],
  Post: ['setTier', 'setSize', 'setShimmer', 'setGrade', 'setRays', 'setRayHorizon', 'render', 'dispose'],
  TierManager: ['setSetting', 'resettle', 'sample'],
  ContrastSensor: ['tick', 'collect', 'reset', 'dispose'],
};

// M9 WP-2 split actors.ts into actors/ (architecture §3.5): these logical labels now live on the new classes. Each is
// traced on its new home under the same label, so the call trace (and every digest) reads as before the split.
const MOVED: Readonly<Record<string, readonly [cls: string, method: string]>> = {
  'ActorsView.bone': ['FoxActor', 'bone'],
  'ActorsView.updateFox': ['FoxActor', 'update'],
  'ActorsView.memFor': ['FollowerMotion', 'memFor'],
  'ActorsView.updateRabbits': ['FollowerMotion', 'update'],
  'ActorsView.drawRider': ['Riders', 'drawRider'],
  'ActorsView.drawSwoop': ['Riders', 'drawSwoop'],
  'ActorsView.callPose': ['Riders', 'callPose'],
};

// arm64 and x64 can disagree in the last bit of a float64 result, and an expression that cancels to 0 on one can leave
// ~1e-17 on the other (seen in instance matrices). Every hashed float is therefore taken at float32 precision (what the
// GPU receives), with |x| < 1e-9 flushed to 0. Integers are hashed unchanged.
const flush0 = (x: number): number => (Math.abs(x) < 1e-9 ? 0 : Math.fround(x));
const DECIMAL = /-?\d+\.\d+(?:e[-+]?\d+)?|-?\d+e-\d+/g;
const f32 = (s: string): string => s.replace(DECIMAL, (m) => String(flush0(Number(m))));

/** cyrb53-style 2×32-bit running hash over strings. */
class Hasher {
  private h1 = 0xdeadbeef;
  private h2 = 0x41c6ce57;
  add(raw: string): void {
    const s = f32(raw);
    let { h1, h2 } = this;
    for (let i = 0; i < s.length; i++) {
      const c = s.charCodeAt(i);
      h1 = Math.imul(h1 ^ c, 2654435761);
      h2 = Math.imul(h2 ^ c, 1597334677);
    }
    h1 = Math.imul(h1 ^ 0x2c, 2654435761);
    this.h1 = h1;
    this.h2 = h2;
  }
  digest(): string {
    let h1 = Math.imul(this.h1 ^ (this.h1 >>> 16), 2246822507) ^ Math.imul(this.h2 ^ (this.h2 >>> 13), 3266489909);
    const h2 = Math.imul(this.h2 ^ (this.h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    h1 >>>= 0;
    return (h2 >>> 0).toString(16).padStart(8, '0') + h1.toString(16).padStart(8, '0');
  }
}

function hashArray(a: ArrayLike<number> & { buffer?: ArrayBufferLike; byteOffset?: number; byteLength?: number }): string {
  const h = new Hasher();
  if (a instanceof Float32Array || a instanceof Float64Array) {
    const q = Float32Array.from(a, flush0);
    const u = new Uint32Array(q.buffer);
    for (let i = 0; i < u.length; i += 4096) h.add(Array.prototype.join.call(u.subarray(i, i + 4096)));
  } else if (a.buffer && a.byteLength !== undefined && a.byteLength % 4 === 0) {
    const u = new Uint32Array(a.buffer, a.byteOffset, a.byteLength / 4);
    for (let i = 0; i < u.length; i += 4096) h.add(Array.prototype.join.call(u.subarray(i, i + 4096)));
  } else h.add(Array.prototype.join.call(a));
  return h.digest();
}

/**
 * M9.985 decision 7: whole-scene pins the followers' rebuild moves, held at their old values (not re-pinned) until the
 * owner signs off the preview. The fox and world digests below still guard everything else. After sign-off: empty this
 * set and re-pin with `-u` in one commit (the README lists the pending values).
 */
const PENDING_REPIN: ReadonlySet<'phases' | 'leak' | 'foxReset'> = new Set(['phases', 'leak', 'foxReset']);
const pinned = (key: 'phases' | 'leak'): typeof it | typeof it.skip => (PENDING_REPIN.has(key) ? it.skip : it);

/**
 * M9.985 decision 26 (P19): a reset now clears the fox's gait phase, as a fresh view has it, and the game resets the
 * actors as a run starts, so the fox's phases from the first reset on move. Its build, title and destroy phases still
 * hold. Held at the old values with the followers' (decision 7); the README lists the pending values.
 */
const FOX_RESET_PHASES: ReadonlySet<string> = new Set(['over', 'play', 'reduced', 'restart', 'tiers']);

describe('ThreeRenderer render parity (M6 WP-0, pinned before any move)', () => {
  const phases: Record<string, string> = {};
  const foxPhases: Record<string, string> = {};
  const worldPhases: Record<string, string> = {};
  let sceneNames: string[] = [];
  let leakReport = '';
  const restores: (() => void)[] = [];

  beforeAll(async () => {
    const T = await import('three');
    const parts: Record<string, { prototype: Record<string, unknown> }> = {
      CameraRig: (await import('./rig')).CameraRig,
      SkyQuads: (await import('./sky')).SkyQuads,
      Ridges: (await import('./ridges')).Ridges,
      SkyAnchor: (await import('./skyAnchor')).SkyAnchor,
      TreeBlobs: (await import('./shadows')).TreeBlobs,
      SunShadow: (await import('./shadows')).SunShadow,
      InsetView: (await import('./inset')).InsetView,
      Forest: (await import('./forest')).Forest,
      Backdrop: (await import('./backdrop')).Backdrop,
      TerrainView: (await import('./terrain')).TerrainView,
      TreesView: (await import('./trees')).TreesView,
      FireView: (await import('./fire')).FireView,
      SmokeView: (await import('./smoke')).SmokeView,
      PropsView: (await import('./props')).PropsView,
      ActorsView: (await import('./actors/view')).ActorsView,
      FoxActor: (await import('./actors/fox')).FoxActor,
      FollowerMotion: (await import('./actors/followers')).FollowerMotion,
      Riders: (await import('./actors/riders')).Riders,
      RefugeLayer: (await import('./refuge')).RefugeLayer,
      JuiceView: (await import('./juice')).JuiceView,
      Overlay: (await import('./overlay')).Overlay,
      Post: (await import('./post')).Post,
      TierManager: (await import('../shared/tierManager')).TierManager,
      ContrastSensor: (await import('./look')).ContrastSensor,
    } as unknown as Record<string, { prototype: Record<string, unknown> }>;
    for (const [cls, methods] of Object.entries(TRACED)) {
      for (const m of methods) {
        const [owner, name] = MOVED[`${cls}.${m}`] ?? [cls, m];
        const proto = parts[owner]?.prototype;
        if (!proto) throw new Error(`missing part ${owner}`);
        const orig = proto[name] as (...a: unknown[]) => unknown;
        if (typeof orig !== 'function') throw new Error(`missing ${owner}.${name}`);
        proto[name] = function (this: unknown, ...a: unknown[]) {
          rec.push(`${cls}.${m}`);
          return orig.apply(this, a);
        };
        restores.push(() => {
          proto[name] = orig;
        });
      }
    }

    // ── harness ──
    const tierEvents: string[] = [];
    const host = document.createElement('div');
    document.body.appendChild(host);
    const size = (w: number, h: number) => {
      Object.defineProperty(host, 'clientWidth', { value: w, configurable: true });
      Object.defineProperty(host, 'clientHeight', { value: h, configurable: true });
    };
    size(960, 540);
    const callbacks = {
      onTooSlow: () => tierEvents.push('fallback'),
      onContextLost: () => tierEvents.push('lost'),
      onContextRestored: () => tierEvents.push('restored'),
      onTierChange: (t: QualityTier) => tierEvents.push(`tier:${t}`),
    };
    const { ThreeRenderer } = await import('./ThreeRenderer');
    let h = new Hasher();
    let hFox = new Hasher();
    let hWorld = new Hasher();
    const flush = (): void => {
      for (const s of rec.log) {
        h.add(s);
        hWorld.add(s);
      }
      rec.log.length = 0;
    };
    const end = (phase: string): void => {
      flush();
      h.add(tierEvents.join());
      hWorld.add(tierEvents.join());
      tierEvents.length = 0;
      phases[phase] = h.digest();
      foxPhases[phase] = hFox.digest();
      worldPhases[phase] = hWorld.digest();
      h = new Hasher();
      hFox = new Hasher();
      hWorld = new Hasher();
    };

    // Uniform sets injected by onBeforeCompile (fog, tree, halo) aren't reachable from the material otherwise.
    const hooked = new Map<Material, Record<string, unknown>>();
    const materialsOf = (o: Object3D): Material[] => {
      const m = (o as Object3D & { material?: Material | Material[] }).material;
      return m ? (Array.isArray(m) ? m : [m]) : [];
    };
    const collectHooks = (scene: Scene): void => {
      scene.traverse((o) => {
        for (const m of materialsOf(o)) {
          if (hooked.has(m) || m.onBeforeCompile === T.Material.prototype.onBeforeCompile) continue;
          const shader = { uniforms: {} as Record<string, unknown>, vertexShader: '', fragmentShader: '', defines: {} };
          m.onBeforeCompile(shader as never, null as never);
          hooked.set(m, shader.uniforms);
        }
        const dm = (o as Object3D & { customDepthMaterial?: Material }).customDepthMaterial;
        if (dm && !hooked.has(dm) && dm.onBeforeCompile !== T.Material.prototype.onBeforeCompile) {
          const shader = { uniforms: {} as Record<string, unknown>, vertexShader: '', fragmentShader: '', defines: {} };
          dm.onBeforeCompile(shader as never, null as never);
          hooked.set(dm, shader.uniforms);
        }
      });
    };

    const val = (v: unknown, depth = 0): string => {
      if (v === null || v === undefined || typeof v !== 'object') return String(v);
      if (depth > 3) return '…';
      if (v instanceof T.Color) return `#${v.getHexString()}`;
      if (v instanceof T.Texture) return `tex(${(v as Texture).name})`;
      if ('elements' in v) return `m(${(v as { elements: number[] }).elements.join()})`;
      if (v instanceof T.Vector2 || v instanceof T.Vector3 || v instanceof T.Vector4 || v instanceof T.Quaternion) return `v(${v.toArray().join()})`;
      if (ArrayBuffer.isView(v)) return hashArray(v as unknown as Float32Array);
      if (Array.isArray(v)) return `[${v.map((x) => val(x, depth + 1)).join()}]`;
      if ('value' in v) return val((v as { value: unknown }).value, depth + 1);
      return `{${Object.keys(v)
        .sort()
        .map((k) => `${k}:${val((v as Record<string, unknown>)[k], depth + 1)}`)
        .join()}}`;
    };

    const matIdBase = { v: -1 };
    const objIdBase = { v: -1 };
    const lineOf = (o: Object3D, full: boolean, oid: number, mid: (m: Material) => number): string => {
      const pos = o.position.toArray().join();
      const parts = [oid, o.type, o.name, o.visible, o.renderOrder, o.castShadow, o.receiveShadow, o.frustumCulled, o.layers.mask, pos, o.quaternion.toArray().join(), o.scale.toArray().join()];
      const L = o as Object3D & { isLight?: boolean; color?: unknown; intensity?: number; groundColor?: unknown; distance?: number; target?: Object3D };
      if (L.isLight) parts.push(val(L.color), L.intensity ?? '', val(L.groundColor), L.distance ?? '', L.target ? L.target.position.toArray().join() : '');
      const I = o as Object3D & { count?: number; instanceMatrix?: BufferAttribute; instanceColor?: BufferAttribute | null; geometry?: { attributes: Record<string, BufferAttribute>; drawRange: { start: number; count: number }; instanceCount?: number; index?: BufferAttribute | null } };
      if (I.count !== undefined) parts.push(`count=${I.count}`);
      if (full && I.instanceMatrix) parts.push(hashArray(I.instanceMatrix.array));
      if (full && I.instanceColor) parts.push(hashArray(I.instanceColor.array));
      if (I.geometry) {
        const g = I.geometry;
        parts.push(`dr=${g.drawRange.start},${g.drawRange.count},${g.instanceCount ?? ''}`);
        if (full) {
          for (const k of Object.keys(g.attributes).sort()) {
            const a = g.attributes[k];
            if (a) parts.push(`${k}:${hashArray(a.array)}`);
          }
          if (g.index) parts.push(`idx:${hashArray(g.index.array)}`);
        }
      }
      for (const m of materialsOf(o)) {
        const mm = m as Material & { color?: unknown; emissive?: unknown; uniforms?: Record<string, unknown>; alphaToCoverage?: boolean };
        parts.push(`mat${mid(m)}:${m.type}:${m.visible}:${m.transparent}:${m.opacity}:${m.depthWrite}:${m.depthTest}:${m.side}:${m.blending}:${mm.alphaToCoverage}:${val(mm.color)}:${val(mm.emissive)}`);
        if (mm.uniforms) parts.push(val(mm.uniforms));
        const hu = hooked.get(m);
        if (hu) parts.push(val(hu));
      }
      return parts.join('|');
    };
    /**
     * M9.985 decision 13: two digests that must hold while the followers' phases are pending a re-pin. `fox` is the fox
     * root's subtree; `world` is the scene minus the actors group (every follower, rider, shadow and backdrop) plus
     * the call and GL trace. Ids are numbered in traversal order, so followers built with more objects can't shift them.
     */
    const subDigest = (roots: readonly Object3D[], skip: Object3D | null, full: boolean): string => {
      const mats = new Map<Material, number>();
      const mid = (m: Material): number => mats.get(m) ?? (mats.set(m, mats.size), mats.size - 1);
      const out: string[] = [];
      const walk = (o: Object3D): void => {
        if (o === skip) return;
        out.push(lineOf(o, full, out.length, mid));
        for (const c of o.children) walk(c);
      };
      for (const r0 of roots) walk(r0);
      return out.join('\n');
    };
    const digestScene = (r: Awaited<ReturnType<typeof ThreeRenderer.create>>, full: boolean): void => {
      const scene = rec.scene;
      const out: string[] = [];
      scene.traverse((o) => out.push(lineOf(o, full, o.id - objIdBase.v, (m) => m.id - matIdBase.v)));
      h.add(out.join('\n'));
      // The renderer's own actors view (a private part; read here only to split the digest).
      const view = (r as unknown as { p: { actors: { readonly foxRoot: Object3D; readonly group: Object3D } } }).p.actors;
      hFox.add(subDigest([view.foxRoot], null, full));
      hWorld.add(subDigest([scene], view.group, full));
      const cam = rec.camera as Camera & { fov: number; aspect: number; zoom: number };
      h.add(`${cam.position.toArray().join()}|${cam.quaternion.toArray().join()}|${cam.fov}|${cam.aspect}|${cam.zoom}|${cam.projectionMatrix.elements.join()}`);
      h.add(host.innerHTML);
      h.add(JSON.stringify(r.debugInfo));
      if (full) h.add(JSON.stringify(r.diagnostics()));
    };

    // ── construction ──
    rec.on = true;
    const r = await ThreeRenderer.create(host, { quality: 'high', flags: { reducedMotion: false, reducedFlash: false }, autoFallback: true, callbacks, debug: true });
    const scene = rec.scene;
    let minMat = Infinity;
    scene.traverse((o) => {
      for (const m of materialsOf(o)) minMat = Math.min(minMat, m.id);
    });
    matIdBase.v = minMat;
    objIdBase.v = scene.id;
    sceneNames = scene.children.map((c) => `${c.type}:${c.name}`);
    collectHooks(scene);
    digestScene(r, true);
    end('build');

    // ── title ──
    const seed = 20261225;
    let world = new World({ seed, completedObjectives: [], feel: true });
    for (let i = 0; i < 30; i++) {
      r.render(world, 'title', 1, 1 / 60, 16);
      flush();
    }
    digestScene(r, true);
    end('title');

    // ── play: autopilot run with events, feel cues and checkpoints ──
    const feel = new Feel();
    const play = (frames: number, pilot: { next(w: World): Input } | null, opts: { mode?: 'play' | 'paused'; frameMs?: number; every?: number; steps?: number; until?: () => boolean } = {}): void => {
      const events: GameEvent[] = [];
      const steps = opts.steps ?? 3;
      for (let f = 0; f < frames && !opts.until?.(); f++) {
        events.length = 0;
        if (opts.mode !== 'paused') {
          for (let s = 0; s < steps; s++) {
            world.step(pilot ? pilot.next(world) : NO_INPUT);
            for (const e of world.drainEvents()) {
              events.push(e);
              r.onEvent(e, world);
            }
          }
          const ff = feel.update(world, events, steps * SIM.DT);
          r.feelLevels(ff.speed);
          for (const c of ff.cues) r.cue(c);
        }
        r.render(world, opts.mode ?? (world.over ? 'over' : 'play'), 0.5, steps * SIM.DT, opts.frameMs ?? 16);
        flush();
        if (opts.every && f % opts.every === opts.every - 1) digestScene(r, false);
      }
    };
    r.resetRun(world);
    feel.reset(world.fox);
    r.setTouchLayout(false);
    const stay = new Autopilot({ refuge: 1, backburnOffset: 12, mode: 'stay', holdS: 1 });
    play(150, stay, { steps: 6, every: 30 });
    // Story beats this seed doesn't reach on its own, injected through the public API so their labels, holds and arcs run.
    const fx = world.fox.x;
    const ref = world.refuges.all().find((q) => q.def.x0 > fx) ?? world.refuges.all()[0];
    r.onEvent({ type: 'emberDropped', x: fx - 3 }, world);
    if (ref) r.onEvent({ type: 'meadowQualified', refugeId: ref.def.id, x0: ref.def.x0, x1: ref.def.x1 }, world);
    r.cue({ type: 'emberDropped', x: fx - 3 });
    r.cue({ type: 'firebreak', x0: fx - 12, x1: fx - 8 });
    r.cue({ type: 'nearMiss', strength: 0.8 });
    r.cue({ type: 'fireStopped', x0: fx - 12, x1: fx - 8, firebreak: true, first: true, saved: false });
    r.cue({ type: 'sparksJumped', fromX: fx - 12, toX: fx - 2, first: true });
    r.cue({ type: 'emberPicked', source: 'fire' });
    play(210, stay, { steps: 6, every: 30 });
    digestScene(r, true);
    end('play');

    r.setFlags({ reducedMotion: true, reducedFlash: true });
    r.setTouchLayout(true);
    size(390, 844);
    play(60, new Autopilot({ refuge: 2, backburnOffset: null, mode: 'runOn', holdS: 1 }), { every: 10 });
    play(20, null, { mode: 'paused', every: 10 });
    digestScene(r, true);
    end('reduced');

    r.setFlags({ reducedMotion: false, reducedFlash: false });
    r.setTouchLayout(false);
    size(1280, 720);
    r.setQuality('auto');
    play(300, null, { frameMs: 45, every: 50, until: () => r.debugInfo.tier === 'low' });
    r.setQuality('medium');
    play(30, null, { every: 10 });
    r.setQuality('low');
    play(30, null, { every: 10 });
    r.setQuality('auto');
    play(300, null, { frameMs: 70, every: 50 });
    digestScene(r, true);
    end('tiers');

    const canvas = host.querySelector('canvas');
    canvas?.dispatchEvent(new Event('webglcontextlost', { cancelable: true }));
    play(5, null);
    canvas?.dispatchEvent(new Event('webglcontextrestored'));
    r.setQuality('high');
    world = new World({ seed: seed + 2, completedObjectives: [], feel: true });
    r.resetRun(world);
    feel.reset(world.fox);
    // Steer into the fire until the heat ends the run (e2e `walkIntoFire`), then watch the leave arc.
    const into: Input = { ...NO_INPUT };
    let hop = 0;
    const walkIntoFire = {
      next(w: World): Input {
        const f = w.fox;
        into.left = Number.isFinite(w.fire.frontX) && w.fire.frontX < f.x;
        into.right = !into.left;
        into.jumpPressed = f.grounded && (f.inWater || Math.abs(f.vx) < 0.5) && ++hop % 20 === 0;
        return into;
      },
    };
    play(500, walkIntoFire, { steps: 6, every: 50, until: () => world.over !== null });
    play(40, null, { every: 10 });
    digestScene(r, true);
    end('over');

    // ── restart: same seed (ridges keep), then a new seed ──
    world = new World({ seed, completedObjectives: [], feel: true });
    r.resetRun(world);
    feel.reset(world.fox);
    play(60, new Autopilot({ refuge: 1, backburnOffset: 12, mode: 'runOn', holdS: 2.5 }), { every: 20 });
    world = new World({ seed: seed + 1, completedObjectives: [], feel: true });
    r.resetRun(world);
    feel.reset(world.fox);
    play(60, new Autopilot({ refuge: 1, backburnOffset: 12, mode: 'runOn', holdS: 2.5 }), { every: 20 });
    r.snapCamera(world);
    h.add(JSON.stringify(r.projectToScreen([[world.fox.x, 1, 0], [world.fox.x + 10, 4, -20]])));
    digestScene(r, true);
    end('restart');

    // ── destroy: dispose order and what gets released ──
    const disposed = new Set<object>();
    const resources = new Set<{ addEventListener(t: string, f: () => void): void }>();
    scene.traverse((o) => {
      const g = (o as Object3D & { geometry?: { addEventListener(t: string, f: () => void): void } }).geometry;
      if (g) resources.add(g);
      for (const m of materialsOf(o)) {
        resources.add(m);
        for (const v of Object.values(m)) if (v instanceof T.Texture) resources.add(v);
        const u = (m as Material & { uniforms?: Record<string, { value: unknown }> }).uniforms;
        if (u) for (const x of Object.values(u)) if (x?.value instanceof T.Texture) resources.add(x.value);
      }
    });
    for (const res of resources) res.addEventListener('dispose', () => disposed.add(res));
    r.destroy();
    r.destroy();
    flush();
    const kept: string[] = [];
    for (const res of resources) if (!disposed.has(res)) kept.push((res as { type?: string; constructor: { name: string } }).type ?? res.constructor.name);
    leakReport = `${resources.size} reachable, ${disposed.size} disposed, kept: ${kept.sort().join(',')}; host children ${host.childElementCount}`;
    h.add(leakReport);
    end('destroy');
    rec.on = false;
  }, 240_000);

  afterAll(() => {
    for (const f of restores) f();
  });

  it('builds the scene children in the pinned order', () => {
    expect(sceneNames).toMatchInlineSnapshot(`
      [
        "HemisphereLight:",
        "DirectionalLight:",
        "Object3D:",
        "PointLight:",
        "PointLight:",
        "PointLight:",
        "PointLight:",
        "PointLight:",
        "PointLight:",
        "Mesh:",
        "Mesh:",
        "Mesh:ridge-0",
        "Mesh:ridge-1",
        "Mesh:ridge-2",
        "Mesh:ridge-3",
        "Mesh:tree-pine-0",
        "Mesh:tree-pine-1",
        "Mesh:tree-pine-2",
        "Mesh:tree-fir-0",
        "Mesh:tree-fir-1",
        "Mesh:tree-fir-2",
        "Mesh:tree-aspen-0",
        "Mesh:tree-aspen-1",
        "Mesh:tree-aspen-2",
        "Mesh:tree-contact",
        "Mesh:",
        "Mesh:",
        "Mesh:",
        "Mesh:",
        "Mesh:",
        "Mesh:",
        "Mesh:",
        "Mesh:",
        "Mesh:",
        "Mesh:props",
        "Mesh:",
        "Mesh:",
        "Mesh:",
        "Group:",
        "Group:",
        "Mesh:tree-blobs",
      ]
    `);
  });

  pinned('phases')('keeps every phase hash (calls into parts, GL calls, scene state) unchanged', () => {
    expect(phases).toMatchInlineSnapshot(`
      {
        "build": "c630cf371806f60c",
        "destroy": "3d1ffb20e9a75469",
        "over": "adddbf3b0a5a6460",
        "play": "79addb293e977e26",
        "reduced": "dc642d44f7afb429",
        "restart": "b5083e83a7f24c50",
        "tiers": "5e764bd917c12441",
        "title": "93be9d9ba5506bdc",
      }
    `);
  });

  it('keeps the fox subtree digest of every phase unchanged (M9.985 decision 13)', () => {
    const pins: Record<string, string> = {
      build: '0910fcf061b0b980',
      destroy: '488bdcb81aee8d83',
      over: '9eb93c59e72fef8c',
      play: 'ade0b9c3794ea082',
      reduced: 'a253cd89fb01dfbe',
      restart: '90593b0572b983cb',
      tiers: '38e8a2b74d3206e8',
      title: 'c5f0533814152f91',
    };
    const held = Object.keys(pins).filter((k) => !(PENDING_REPIN.has('foxReset') && FOX_RESET_PHASES.has(k)));
    expect(Object.fromEntries(held.map((k) => [k, foxPhases[k]]))).toEqual(Object.fromEntries(held.map((k) => [k, pins[k]])));
    expect(Object.keys(foxPhases).sort()).toEqual(Object.keys(pins).sort());
  });

  it('keeps the world digest (scene minus the actors group, plus the call and GL trace) of every phase unchanged', () => {
    expect(worldPhases).toMatchInlineSnapshot(`
      {
        "build": "b45a58be00fea9e5",
        "destroy": "65f5a89b9dad534c",
        "over": "be010777ff4e750c",
        "play": "e697428a8e30fe97",
        "reduced": "ba232e1965a1fea5",
        "restart": "eb0cc6cbbb24ca13",
        "tiers": "0f448ba9b037c211",
        "title": "20a932b2e21ec8ae",
      }
    `);
  });

  pinned('leak')('releases what it held on destroy', () => {
    expect(leakReport).toMatchInlineSnapshot(`"101 reachable, 101 disposed, kept: ; host children 0"`);
  });
});
