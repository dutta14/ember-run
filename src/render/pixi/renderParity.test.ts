/**
 * M9.96 render parity proof (architecture §2): drives the real 2D `Renderer` over seeded runs with no GPU and pins, per
 * scene, a hash of (1) every call into its parts with the arguments, (2) the whole Pixi display tree after each
 * `render()` (order, transforms, tints, blend modes, textures, filters, every `Graphics`' recorded instructions), and
 * (3) what the canvas-built textures were painted with. How often `Math.random` is drawn is pinned too, so moved code
 * can't reorder the particle stream.
 *
 * Stubs, and only these (M9.96 decision 6): `Application` (real stage and screen, `render()` draws nothing), the 2D canvas
 * context jsdom doesn't have (it records what it is asked to paint; text measures by character count), `Math.random`.
 *
 * Written before any M9.96 move. The pinned values are never edited in M9.96: a change is a defect in the code.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Container, Filter, Graphics, Sprite, Text, Texture } from 'pixi.js';
import { SIM } from '../../config/rules/engine';
import { EMBER } from '../../config/rules/fox';
import { Autopilot } from '../../game/autopilot';
import { Feel } from '../../game/feel';
import { addAnimal } from '../../sim/followers';
import { NO_INPUT, type GameEvent, type Input } from '../../sim/types';
import { World } from '../../sim/world';
import type { RenderMode } from '../types';

const rec = vi.hoisted(() => {
  const real = Math.random;
  const r = {
    on: false,
    log: [] as unknown[],
    draws: 0,
    seed: 0x2f6e2b1,
    stage: null as unknown,
    screen: null as unknown as { width: number; height: number },
    textures: [] as unknown[],
    push(...s: unknown[]): void {
      if (r.on) r.log.push(...s);
    },
    restoreRandom(): void {
      Math.random = real;
    },
  };
  // Installed before the renderer's modules load: the fire keeps its own reference to `Math.random`.
  Math.random = () => {
    if (!r.on) return real();
    r.draws++;
    r.seed = (r.seed + 0x6d2b79f5) | 0;
    let t = Math.imul(r.seed ^ (r.seed >>> 15), 1 | r.seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return r;
});

vi.mock('pixi.js', async (importOriginal) => {
  const p = await importOriginal<typeof import('pixi.js')>();
  class FakeApplication {
    readonly stage = new p.Container();
    readonly screen = new p.Rectangle(0, 0, 960, 540);
    readonly canvas = document.createElement('canvas');
    readonly ticker = { stop: () => rec.push('ticker.stop') };
    constructor() {
      rec.stage = this.stage;
      rec.screen = this.screen;
    }
    init(o: Record<string, unknown>): Promise<void> {
      const { resizeTo, ...rest } = o;
      rec.push('app.init', (resizeTo as HTMLElement).id, JSON.stringify(rest));
      return Promise.resolve();
    }
    render(): void {
      rec.push('app.render');
    }
    destroy(...a: unknown[]): void {
      rec.push('app.destroy', JSON.stringify(a));
      this.canvas.remove();
      this.stage.destroy(a[1] as { children: boolean });
    }
  }
  const from = p.Texture.from.bind(p.Texture);
  p.Texture.from = ((...a: Parameters<typeof from>) => {
    const t = from(...a);
    rec.textures.push(t);
    return t;
  }) as typeof p.Texture.from;
  return { ...p, Application: FakeApplication };
});

/** Every part method that `Renderer` and the inset call, traced with its arguments. */
const TRACED: Record<string, readonly string[]> = {
  Camera: ['resize', 'setFraming', 'setView', 'snap', 'follow', 'addTrauma', 'updateShake'],
  Parallax: ['setSeed', 'update', 'destroy'],
  TerrainView: ['draw'],
  SmokeVeil: ['draw'],
  FireView: ['reset', 'spotArc', 'update'],
  ActorsView: ['reset', 'beginFrame', 'drawRefuges', 'drawRabbits', 'drawDrifts', 'drawFox', 'drawFx', 'landDust', 'emberFlash', 'recruitRing', 'dropRing', 'refugeBanked', 'refugeFailed'],
  RefugeInset: ['reset', 'onResolved', 'update', 'destroy'],
};

/**
 * cyrb53-style 2×32-bit running hash. Numbers go in as float32 bits with |x| < 1e-9 flushed to 0: arm64 and x64 can
 * disagree in the last bit of a float64 result, and float32 is what the GPU receives.
 */
class Hasher {
  private h1 = 0xdeadbeef;
  private h2 = 0x41c6ce57;
  private readonly f = new Float32Array(1);
  private readonly u = new Uint32Array(this.f.buffer);
  private mix(c: number): void {
    this.h1 = Math.imul(this.h1 ^ c, 2654435761);
    this.h1 ^= this.h1 >>> 15;
    this.h2 = Math.imul(this.h2 ^ c, 1597334677);
    this.h2 ^= this.h2 >>> 13;
  }
  num(x: number): void {
    this.f[0] = Math.abs(x) < 1e-9 ? 0 : x;
    this.mix(this.u[0] ?? 0);
  }
  str(s: string): void {
    for (let i = 0; i < s.length; i++) this.mix(s.charCodeAt(i));
    this.mix(0x2c);
  }
  /** Any plain value: numbers, strings, arrays, typed arrays, and objects by their sorted keys. */
  val(v: unknown, depth = 0): void {
    if (typeof v === 'number') this.num(v);
    else if (v === null || typeof v !== 'object') this.str(String(v));
    else if (Array.isArray(v) || ArrayBuffer.isView(v)) {
      const a = v as unknown as ArrayLike<unknown>;
      this.str(`[${a.length}`);
      for (let i = 0; i < a.length; i++) this.val(a[i], depth + 1);
    } else if (depth > 6) this.str('…');
    else {
      for (const k of Object.keys(v).sort()) {
        this.str(k);
        this.val((v as Record<string, unknown>)[k], depth + 1);
      }
    }
  }
  digest(): string {
    let h1 = Math.imul(this.h1 ^ (this.h1 >>> 16), 2246822507) ^ Math.imul(this.h2 ^ (this.h2 >>> 13), 3266489909);
    const h2 = Math.imul(this.h2 ^ (this.h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    h1 >>>= 0;
    return (h2 >>> 0).toString(16).padStart(8, '0') + h1.toString(16).padStart(8, '0');
  }
}

/** The 2D context jsdom lacks: records what is painted, per canvas; text is 0.6 em per character. */
function fakeContext(canvas: HTMLCanvasElement, id: number): unknown {
  let fill: unknown = '';
  const paint = (op: string, ...a: unknown[]): void => rec.push(`canvas${id}.${op}`, canvas.width, canvas.height, ...a);
  const gradient = (kind: string, a: number[]) => {
    const stops: unknown[] = [];
    return { kind, a, stops, addColorStop: (at: number, c: string) => stops.push([at, c]) };
  };
  return {
    canvas,
    font: '10px sans-serif',
    letterSpacing: '0px',
    set fillStyle(v: unknown) {
      fill = v;
    },
    createImageData: (w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: (img: { data: Uint8ClampedArray }, x: number, y: number) => paint('putImageData', img.data, x, y),
    createRadialGradient: (...a: number[]) => gradient('radial', a),
    createLinearGradient: (...a: number[]) => gradient('linear', a),
    fillRect: (...a: number[]) => paint('fillRect', { ...(fill as object), addColorStop: null }, a),
    measureText(this: { font: string }, s: string) {
      const px = Number(/([\d.]+)px/.exec(this.font)?.[1] ?? 10);
      const width = s.length * px * 0.6;
      return { width, actualBoundingBoxLeft: 0, actualBoundingBoxRight: width, actualBoundingBoxAscent: px * 0.75, actualBoundingBoxDescent: px * 0.25, fontBoundingBoxAscent: px * 0.75, fontBoundingBoxDescent: px * 0.25 };
    },
  };
}

/** A traced argument: numbers and plain data by value, class instances by what identifies them. */
function arg(v: unknown): unknown {
  if (v === null || typeof v !== 'object') return typeof v === 'function' ? 'fn' : v;
  if (Array.isArray(v)) return v.every((x) => typeof x === 'number') ? v : `[${v.length}]`;
  const name = v.constructor?.name ?? 'Object';
  if (name === 'Camera') {
    const c = v as Record<string, number>;
    return ['Camera', c.x, c.y, c.ppm, c.basePpm, c.anchorPx, c.baselinePx, c.actorScale, c.uiScale, c.shakeX, c.shakeY, c.trauma, c.w, c.h];
  }
  if (name !== 'Object') return name;
  return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, x !== null && typeof x === 'object' && !Array.isArray(x) ? 'obj' : x]));
}

const SEED_STREAM = 20261225;
const SEED_ROCK = 20261226;

describe('2D Renderer render parity (M9.96, pinned before any move)', () => {
  const scenes: Record<string, string> = {};
  const reached: Record<string, string[]> = {};
  /** Scenes QA added after the split, pinned from the untouched code (`4ec9bd3`); kept apart so the first pins stay as written. */
  const addedScenes: Record<string, string> = {};
  const addedReached: Record<string, string[]> = {};
  let pins = { scenes, reached };
  let stageOrder: string[] = [];
  let released = '';
  const restores: (() => void)[] = [rec.restoreRandom];

  beforeAll(async () => {
    const contexts = new WeakMap<HTMLCanvasElement, unknown>();
    let canvases = 0;
    const getContext = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement, kind: string) {
      if (kind !== '2d') return null;
      let c = contexts.get(this);
      if (!c) contexts.set(this, (c = fakeContext(this, canvases++)));
      return c as never;
    } as never);
    vi.stubGlobal('CanvasRenderingContext2D', class {});
    restores.push(() => getContext.mockRestore(), () => vi.unstubAllGlobals());

    const parts: Record<string, { prototype: object }> = {
      Camera: (await import('./camera')).Camera,
      Parallax: (await import('./parallax')).Parallax,
      TerrainView: (await import('./terrainView')).TerrainView,
      SmokeVeil: (await import('./smokeVeil')).SmokeVeil,
      FireView: (await import('./fire/view')).FireView,
      ActorsView: (await import('./actors/view')).ActorsView,
      RefugeInset: (await import('./inset')).RefugeInset,
    };
    for (const [cls, methods] of Object.entries(TRACED)) {
      const proto = parts[cls]?.prototype as Record<string, unknown>;
      for (const m of methods) {
        const orig = proto[m];
        if (typeof orig !== 'function') throw new Error(`missing ${cls}.${m}`);
        proto[m] = function (this: unknown, ...a: unknown[]): unknown {
          if (rec.on) rec.push(`${cls}.${m}`, ...a.map(arg));
          return (orig as (...x: unknown[]) => unknown).apply(this, a);
        };
        restores.push(() => void (proto[m] = orig));
      }
    }

    let h = new Hasher();
    let facts = new Set<string>();
    const flush = (): void => {
      for (const s of rec.log) h.val(s);
      rec.log.length = 0;
    };
    const end = (scene: string): void => {
      flush();
      h.num(rec.draws);
      pins.scenes[scene] = h.digest();
      pins.reached[scene] = [...facts].sort();
      h = new Hasher();
      facts = new Set();
    };

    // ── the display tree ──
    const texId = (t: Texture): string => {
      const i = rec.textures.indexOf(t);
      return i >= 0 ? `tex${i}` : `tex:${t.label ?? ''}`;
    };
    const texture = (t: Texture | null | undefined): void => {
      if (!t) return h.str('no-tex');
      h.str(texId(t));
      h.val([t.frame.x, t.frame.y, t.frame.width, t.frame.height, t.orig.width, t.orig.height, t.source.width, t.source.height, t.source.addressMode, t.source.scaleMode]);
    };
    const graphics = (g: Graphics): void => {
      const c = g.context as unknown as { instructions: { action: string; data: { style?: Record<string, unknown>; path?: { instructions: { action: string; data: unknown[] }[] } } }[]; _activePath: { instructions: unknown[] } };
      h.num(c.instructions.length);
      h.num(c._activePath.instructions.length);
      for (const i of c.instructions) {
        h.str(i.action);
        const s = i.data.style;
        if (s) {
          h.val([s.color, s.alpha, s.width, s.alignment, s.miterLimit, s.cap, s.join, s.pixelLine, s.matrix ?? null, s.fill ? 'fill' : '']);
          texture(s.texture as Texture);
        }
        for (const p of i.data.path?.instructions ?? []) {
          h.str(p.action);
          h.val(p.data);
        }
      }
    };
    const walk = (): void => {
      const index = new Map<Container, number>();
      const number = (n: Container): void => {
        index.set(n, index.size);
        for (const c of n.children) number(c);
      };
      number(rec.stage as Container);
      for (const [n] of index) {
        h.str(n.constructor.name);
        h.str(n.blendMode);
        h.val([n.children.length, n.visible, n.renderable, n.x, n.y, n.scale.x, n.scale.y, n.pivot.x, n.pivot.y, n.skew.x, n.skew.y, n.rotation, n.alpha, n.tint, n.zIndex, n.sortableChildren, n.cullable]);
        if (n.mask) h.num(index.get(n.mask as Container) ?? -1);
        if (n.filterArea) h.val([n.filterArea.x, n.filterArea.y, n.filterArea.width, n.filterArea.height]);
        for (const f of (n.filters ?? []) as readonly Filter[]) {
          h.str(f.constructor.name);
          h.val([f.enabled, f.padding, f.blendMode, f.resolution, f.antialias]);
          for (const [k, r] of Object.entries(f.resources as Record<string, { uniforms?: object; addressMode?: string; pixelWidth?: number }>)) {
            h.str(k);
            h.val(r.uniforms ?? [r.addressMode, r.pixelWidth]);
          }
        }
        const s = n as Sprite & Text & Graphics;
        if (s.context) graphics(s);
        else if (typeof s.text === 'string') h.val([s.text, s.anchor.x, s.anchor.y, s.style.fontFamily, s.style.fontSize, s.style.fontWeight, s.style.fill, s.width, s.height]);
        else if (s.texture) {
          texture(s.texture);
          h.val([s.anchor.x, s.anchor.y]);
        }
      }
    };

    // ── driving ──
    const host = document.createElement('div');
    host.id = 'host';
    document.body.appendChild(host);
    const { Renderer } = await import('./Renderer');
    vi.stubGlobal('devicePixelRatio', 3);
    rec.on = true;
    await Renderer.create(host);
    host.replaceChildren();
    rec.textures.length = 0;
    vi.stubGlobal('devicePixelRatio', 1);
    let r = await Renderer.create(host);
    h.str(host.innerHTML);
    const stage = rec.stage as Container;
    let playfield = stage.children[8] as Container;
    let flameLayer = playfield.children[4] as Container;
    stageOrder = stage.children.map((c) => `${c.constructor.name}(${c.children.length}) ${c.blendMode}`);
    for (const t of rec.textures as Texture[]) t.source.on('update', () => rec.push(`${texId(t)}.update`));
    walk();
    end('build');

    const size = (w: number, hh: number): void => {
      rec.screen.width = w;
      rec.screen.height = hh;
    };
    const feel = new Feel();
    let world = new World({ seed: SEED_STREAM, completedObjectives: [], feel: true });
    const start = (seed: number): void => {
      world = new World({ seed, completedObjectives: [], feel: true });
      r.resetRun(world);
      feel.reset(world.fox);
    };
    const look = (mode: RenderMode): void => {
      const x = world.fox.x;
      const [left, right] = [x - 12, x + 25];
      if (mode !== 'play') facts.add(mode);
      for (const q of world.refuges) if (q.state !== 'idle' && q.def.x1 > left && q.def.x0 < right) facts.add(`${q.def.kind} ${q.state}`);
      const shown = world.refuges.get(r.debugInfo.inset);
      if (shown) facts.add(`inset ${shown.def.kind} ${shown.state}`);
      for (const a of world.followers.rabbits) if ((a.state !== 'idle' || a.kind === 'owlet') && a.x > left && a.x < right) facts.add(`${a.kind} ${a.state}`);
      const gap = x - world.fire.frontX;
      if (mode !== 'title' && world.fire.burningCount > 0 && gap > 0 && gap < 10) facts.add('fire close behind');
      if (mode !== 'title' && (world.fire.burningCount === 0 || gap > 25)) facts.add('calm');
      if (flameLayer.children.slice(-12).some((c) => c.visible)) facts.add('spot fire in flight');
      if (playfield.filters?.length) facts.add('heat shimmer');
      if (world.embers.carried) facts.add(world.embers.carried.life <= EMBER.FADING_AT ? 'ember fading' : 'ember carried');
      if (world.fox.dashT > 0) facts.add('dash');
      if (world.embers.drifts.some((d) => d.x > left && d.x < right)) facts.add('drift');
      if (world.fox.soakT > 0) facts.add('soaked');
    };
    const ALPHAS = [0.5, 0.25, 0.9, 1];
    const STEPS = [3, 2, 4, 1, 3];
    type Pilot = { next(w: World): Input } | null;
    let frame = 0;
    /** Sim on for `s` seconds; every frame is rendered, traced and walked unless `skip`. */
    const play = (s: number, pilot: Pilot, o: { skip?: boolean; mode?: RenderMode; until?: () => boolean } = {}): void => {
      const events: GameEvent[] = [];
      for (let t = 0; t < s && !o.until?.(); frame++) {
        const steps = STEPS[frame % STEPS.length] ?? 1;
        const dt = steps * SIM.DT;
        t += dt;
        events.length = 0;
        if (o.mode !== 'paused' && o.mode !== 'title') {
          for (let i = 0; i < steps; i++) {
            world.step(pilot ? pilot.next(world) : NO_INPUT);
            for (const e of world.drainEvents()) {
              events.push(e);
              r.onEvent(e, world);
            }
          }
          for (const c of feel.update(world, events, dt).cues) r.cue(c);
        }
        if (o.skip) continue;
        const mode = o.mode ?? (world.over ? 'over' : 'play');
        r.render(world, mode, ALPHAS[frame % ALPHAS.length] ?? 1, dt);
        look(mode);
        flush();
        walk();
        h.val([r.nearness, r.debugInfo]);
      }
    };
    const until = (t: number): number => Math.max(0, t - world.time);
    const pilot = (refuge: number, backburnOffset: number | null, mode: 'stay' | 'runOn', holdS = 1): Autopilot => new Autopilot({ refuge, backburnOffset, mode, holdS });

    // ── title, at each layout the camera distinguishes ──
    for (const [w, hh] of [[960, 540], [390, 844], [844, 390], [1280, 720]] as const) {
      size(w, hh);
      r.render(world, 'title', 1, 1 / 60);
      play(0.4, null, { mode: 'title' });
    }
    end('title');

    // ── a stream refuge: calm run, a spot fire thrown, sheltering in the water, banked, the animals leaving ──
    size(960, 540);
    r.setTouchLayout(false);
    start(SEED_STREAM);
    let p = pilot(0, 12, 'stay');
    play(until(6), p);
    end('calm');
    play(until(12), p, { skip: true });
    play(until(14), p);
    end('spotFire');
    play(until(24), p);
    end('streamSheltering');
    play(until(28), p);
    play(1, null, { mode: 'paused' });
    end('streamBanked');

    // ── the same refuge, waited out: past 6 s the banked marker shrinks and dims ──
    start(SEED_STREAM);
    p = pilot(0, 12, 'stay', 12);
    play(until(24), p, { skip: true });
    play(until(34), p);
    end('streamLongBanked');

    // ── owlets, placed as the scheduler places them: one calling then fetched by its parent; one carried on the back ──
    const owletAt = (x: number) => addAnimal(world.followers, 'owlet', x, world.terrain.heightAt(x), world.time);
    start(SEED_STREAM);
    p = pilot(0, null, 'runOn');
    play(until(4), p, { skip: true });
    const waiting = owletAt(world.fox.x + 9);
    play(3, null);
    waiting.state = 'fetched';
    waiting.stateT = world.time;
    play(1.5, null);
    end('owletFetched');
    owletAt(world.fox.x + 4);
    // The stopped fire's 4 s framing hold, ahead of the fox where it moves the camera.
    r.cue({ type: 'fireStopped', x0: world.fox.x + 28, x1: world.fox.x + 32, firebreak: true, first: true, saved: false });
    play(3, p);
    end('owletCarried');

    // ── two dashes with an ember about to go out ──
    const dashing: Input = { ...NO_INPUT };
    const dash = (): void => {
      start(SEED_STREAM);
      play(until(4), pilot(0, null, 'runOn'), { skip: true });
      world.embers.carried = { life: EMBER.FADING_AT + 0.5, fadingAnnounced: false };
      play(2, {
        next(w: World): Input {
          dashing.right = true;
          dashing.dashPressed = w.fox.dashT <= 0 && frame % 20 === 0;
          return dashing;
        },
      });
    };
    dash();
    end('dash');

    // ── a rock refuge, on a wide screen ──
    size(1280, 720);
    start(SEED_ROCK);
    p = pilot(2, 12, 'stay');
    play(until(78), p, { skip: true });
    play(until(88), p);
    end('rock');

    // ── the inset: run on from a stream that fails (touch layout), then from one that banks (tall phone) ──
    size(1280, 720);
    r.setTouchLayout(true);
    start(SEED_STREAM);
    p = pilot(0, null, 'runOn');
    play(until(15.5), p, { skip: true });
    play(12, p);
    end('insetFailed');
    size(844, 390);
    start(SEED_ROCK);
    p = pilot(0, 12, 'runOn');
    play(until(15.5), p, { skip: true });
    play(12, p);
    end('insetBanked');

    // ── caught: wait for the front, take every feel cue the renderer draws, walk into it, leap out ──
    size(390, 844);
    r.setTouchLayout(false);
    start(SEED_STREAM);
    play(30, null, { skip: true, until: () => world.fire.burningCount > 0 && world.fox.x - world.fire.frontX < 12 });
    play(1, null);
    const fx = world.fox.x;
    r.cue({ type: 'land', impact: 6, i: 0.6, tier: 'hard', surface: 'ash', slope: 0, slopeBoost: false } as never);
    r.cue({ type: 'land', impact: 6, i: 0.6, tier: 'hard', surface: 'grass', slope: 0, slopeBoost: false } as never);
    r.cue({ type: 'emberPicked', source: 'fire' });
    r.cue({ type: 'nearMiss', strength: 0.8 });
    r.onEvent({ type: 'emberDropped', x: fx - 1 }, world);
    r.onEvent({ type: 'spotFire', fromX: fx - 9, toX: fx + 5 } as never, world);
    play(1, null);
    r.cue({ type: 'fireStopped', x0: fx + 14, x1: fx + 18, firebreak: true, first: true, saved: false });
    r.cue({ type: 'sparksJumped', fromX: fx - 12, toX: fx - 2, first: true });
    play(1, null);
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
    play(30, walkIntoFire, { until: () => world.over !== null });
    play(1, null);
    end('caught');

    // ── reduced motion alone, reduced flash alone, both ──
    for (const [scene, reducedMotion, reducedFlash] of [['reducedMotion', true, false], ['reducedFlash', false, true], ['reducedBoth', true, true]] as const) {
      size(960, 540);
      r.setFlags({ reducedMotion, reducedFlash });
      r.render(world, 'title', 1, 1 / 60);
      start(SEED_STREAM);
      p = pilot(0, 12, 'stay');
      play(until(11.5), p, { skip: true });
      play(until(14), p);
      r.cue({ type: 'nearMiss', strength: 1 });
      play(until(26.5), p);
      play(until(33), p, { skip: true });
      play(until(35), p);
      start(SEED_ROCK);
      p = pilot(0, 12, 'runOn');
      play(until(21), p, { skip: true });
      play(4, p);
      dash();
      end(scene);
    }

    // ── destroy: what is released, in order ──
    const nodes: Container[] = [];
    const gather = (n: Container): void => {
      nodes.push(n);
      for (const c of n.children) gather(c);
    };
    gather(stage);
    r.destroy();
    released = `${nodes.length} nodes, ${nodes.filter((n) => !n.destroyed).length} kept; ${rec.textures.length} textures, ${(rec.textures as Texture[]).filter((t) => !t.destroyed).length} kept; host children ${host.childElementCount}`;
    end('destroy');

    // ── added by QA: what resetRun must forget, on a second renderer so the scenes above keep their pins ──
    pins = { scenes: addedScenes, reached: addedReached };
    r = await Renderer.create(host);
    playfield = (rec.stage as Container).children[8] as Container;
    flameLayer = playfield.children[4] as Container;
    size(960, 540);
    r.setFlags({ reducedMotion: false, reducedFlash: false });
    // A near miss, then a restart while its vignette pulse would still be running.
    start(SEED_STREAM);
    p = pilot(0, 12, 'stay');
    play(until(4), p, { skip: true });
    play(0.5, p);
    r.cue({ type: 'nearMiss', strength: 1 });
    play(0.1, p);
    start(SEED_STREAM);
    play(0.7, pilot(0, 12, 'stay'));
    end('nearMissRestart');
    // Caught, then a new run caught somewhere else: the second leap-out starts where the second fox is caught.
    for (const seed of [SEED_STREAM, SEED_ROCK]) {
      start(seed);
      hop = 0;
      play(60, null, { skip: true, until: () => world.fire.burningCount > 0 && world.fox.x - world.fire.frontX < 12 });
      play(60, walkIntoFire, { skip: true, until: () => world.over !== null });
      play(0.8, null);
      if (world.over) facts.add(`caught at x ${Math.round(world.fox.x)}`);
    }
    end('caughtTwice');
    r.destroy();
    rec.on = false;
  }, 240_000);

  afterAll(() => {
    for (const f of restores) f();
  });

  it('builds the stage in the pinned order', () => {
    expect(stageOrder).toMatchInlineSnapshot(`
      [
        "Sprite(0) inherit",
        "Container(0) inherit",
        "Container(0) inherit",
        "Container(0) inherit",
        "Container(0) inherit",
        "Container(19) inherit",
        "Graphics(0) inherit",
        "Container(240) add",
        "Container(5) inherit",
        "Container(170) inherit",
        "Container(4) add",
        "Container(2) inherit",
        "Sprite(0) inherit",
        "Container(5) inherit",
      ]
    `);
  });

  it('really reaches every scene it claims to pin', () => {
    expect(reached).toMatchInlineSnapshot(`
      {
        "build": [],
        "calm": [
          "calm",
          "heat shimmer",
          "rabbit following",
        ],
        "caught": [
          "drift",
          "ember carried",
          "fire close behind",
          "heat shimmer",
          "over",
          "rabbit following",
          "spot fire in flight",
        ],
        "dash": [
          "calm",
          "dash",
          "ember carried",
          "ember fading",
          "heat shimmer",
          "rabbit following",
        ],
        "destroy": [],
        "insetBanked": [
          "calm",
          "drift",
          "ember carried",
          "fire close behind",
          "heat shimmer",
          "inset stream banked",
          "inset stream sheltering",
          "rabbit committed",
          "rabbit following",
          "rabbit sheltered",
          "soaked",
          "spot fire in flight",
          "stream sheltering",
        ],
        "insetFailed": [
          "calm",
          "drift",
          "ember carried",
          "heat shimmer",
          "inset stream failed",
          "inset stream sheltering",
          "rabbit committed",
          "rabbit following",
          "rabbit sheltered",
          "soaked",
          "spot fire in flight",
          "stream sheltering",
        ],
        "owletCarried": [
          "drift",
          "heat shimmer",
          "owlet carried",
          "owlet idle",
          "rabbit following",
        ],
        "owletFetched": [
          "calm",
          "heat shimmer",
          "owlet carried",
          "owlet fetched",
          "owlet idle",
          "rabbit following",
        ],
        "reducedBoth": [
          "calm",
          "dash",
          "drift",
          "ember carried",
          "ember fading",
          "fire close behind",
          "inset stream banked",
          "inset stream sheltering",
          "rabbit banked",
          "rabbit committed",
          "rabbit escaping",
          "rabbit following",
          "rabbit sheltered",
          "soaked",
          "spot fire in flight",
          "stream banked",
          "stream sheltering",
        ],
        "reducedFlash": [
          "calm",
          "dash",
          "drift",
          "ember carried",
          "ember fading",
          "fire close behind",
          "heat shimmer",
          "inset stream banked",
          "inset stream sheltering",
          "rabbit banked",
          "rabbit committed",
          "rabbit escaping",
          "rabbit following",
          "rabbit sheltered",
          "soaked",
          "spot fire in flight",
          "stream banked",
          "stream sheltering",
        ],
        "reducedMotion": [
          "calm",
          "dash",
          "drift",
          "ember carried",
          "ember fading",
          "fire close behind",
          "inset stream banked",
          "inset stream sheltering",
          "rabbit banked",
          "rabbit committed",
          "rabbit escaping",
          "rabbit following",
          "rabbit sheltered",
          "soaked",
          "spot fire in flight",
          "stream banked",
          "stream sheltering",
        ],
        "rock": [
          "calm",
          "deer banked",
          "deer committed",
          "deer escaping",
          "deer following",
          "deer sheltered",
          "drift",
          "ember carried",
          "fire close behind",
          "heat shimmer",
          "owlet idle",
          "rabbit banked",
          "rabbit committed",
          "rabbit escaping",
          "rabbit following",
          "rabbit sheltered",
          "rock banked",
          "rock sheltering",
          "spot fire in flight",
        ],
        "spotFire": [
          "calm",
          "drift",
          "ember carried",
          "heat shimmer",
          "rabbit following",
          "spot fire in flight",
        ],
        "streamBanked": [
          "calm",
          "drift",
          "heat shimmer",
          "paused",
          "rabbit banked",
          "rabbit escaping",
          "rabbit following",
          "rabbit sheltered",
          "soaked",
          "stream banked",
          "stream sheltering",
        ],
        "streamLongBanked": [
          "calm",
          "drift",
          "ember carried",
          "heat shimmer",
          "inset stream banked",
          "inset stream sheltering",
          "rabbit banked",
          "rabbit escaping",
          "rabbit following",
          "rabbit sheltered",
          "soaked",
          "spot fire in flight",
          "stream banked",
          "stream sheltering",
        ],
        "streamSheltering": [
          "calm",
          "ember carried",
          "fire close behind",
          "heat shimmer",
          "rabbit committed",
          "rabbit following",
          "rabbit sheltered",
          "soaked",
          "stream sheltering",
        ],
        "title": [
          "title",
        ],
      }
    `);
  });

  it('keeps every scene hash (calls into parts, the display tree, what the textures were painted with) unchanged', () => {
    expect(scenes).toMatchInlineSnapshot(`
      {
        "build": "cd4944480fec2fee",
        "calm": "9ac5b9f324c87d19",
        "caught": "d703c9911a6bc700",
        "dash": "59f739f4f0652364",
        "destroy": "97e7689567ea0c4d",
        "insetBanked": "b2d6988c9bfffe5f",
        "insetFailed": "7c05e44f12ab24c7",
        "owletCarried": "edbdbc5c67aed686",
        "owletFetched": "dc97f79469d9e4d7",
        "reducedBoth": "e718f89b73318cbc",
        "reducedFlash": "2b17bdeaf7fda900",
        "reducedMotion": "93fa60e7778d8ee5",
        "rock": "e029999066e6b840",
        "spotFire": "c8900cf25811cac6",
        "streamBanked": "541bf5f987655d51",
        "streamLongBanked": "b1e35c402ac36786",
        "streamSheltering": "08cd80f6430d4266",
        "title": "9a39e072600700f1",
      }
    `);
  });

  it('really reaches the scenes QA added', () => {
    expect(addedReached).toMatchInlineSnapshot(`
      {
        "caughtTwice": [
          "caught at x 450",
          "caught at x 87",
          "deer following",
          "drift",
          "ember carried",
          "over",
          "rabbit following",
          "rabbit scattered",
          "spot fire in flight",
        ],
        "nearMissRestart": [
          "calm",
          "heat shimmer",
        ],
      }
    `);
  });

  it('keeps the hashes of the scenes QA added (resetRun forgetting the last run) unchanged', () => {
    expect(addedScenes).toMatchInlineSnapshot(`
      {
        "caughtTwice": "66b8baedcdaebba9",
        "nearMissRestart": "ab07c49fd96a827b",
      }
    `);
  });

  it('releases what it held on destroy', () => {
    expect(released).toMatchInlineSnapshot(`"1923 nodes, 0 kept; 9 textures, 0 kept; host children 0"`);
  });
});
