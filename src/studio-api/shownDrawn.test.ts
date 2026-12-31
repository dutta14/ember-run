/**
 * Shown means drawn (S1.1 decision 3): every value the Characters workspace lists under an animal changes what at least
 * one of that animal's states draws. Each value is set to a clearly different in-range value, the stage rebuilds, and
 * a signature of what is drawn (`testHelpers.ts`: matrices, geometry, colours, shader text and the uniforms it declares,
 * a rim's colour only while it is lit) is compared with the animal's baseline at every second sim step of each state,
 * in every light. No pixels: the stage renders on a recording fake `WebGLRenderer`, as `stage.test.ts` does.
 */
import { describe, expect, it, vi } from 'vitest';
import type { Scene } from 'three';

const rec = vi.hoisted(() => ({ scene: null as Scene | null }));

vi.mock('three', async (importOriginal) => {
  const t = await importOriginal<typeof import('three')>();
  class FakeWebGLRenderer {
    constructor() {
      const data: Record<string, unknown> = { domElement: document.createElement('canvas'), toneMappingExposure: 1, info: { programs: [] }, shadowMap: { enabled: false } };
      const impl: Record<string, (...a: never[]) => unknown> = {
        render: (scene: Scene) => {
          rec.scene = scene;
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

const { SIM } = await import('../config/rules/engine');
const { ANIMALS, LIGHT_IDS, states, tunables, createStage, disposeStage, valueOf } = await import('./index');
// The raw write: the sweep rebuilds the stage itself, once per probe.
const { setValue } = await import('./registry');
const { sceneSignature } = await import('./testHelpers');
type Animal = (typeof ANIMALS)[number];
type Tunable = ReturnType<typeof tunables>[number];
type Stage = Awaited<ReturnType<typeof createStage>>;

interface Allowed {
  why: string;
  /** In-range values of other sliders under which it does draw; the check proves it there instead. */
  given: Readonly<Record<string, number>>;
}

/**
 * Values that change no frame at the saved settings, each with its reason, decision row, and the setting that makes
 * them draw. The swoop's climb-out beat is due 1.21 s into a 1.2 s swoop, but draws once the pickup moves earlier
 * within its slider, so it stays listed (S1.1 decision 12).
 */
const CLIMB: Allowed = { why: 'the climb-out beat, due after the swoop ends at the saved timing (S1.1 decision 12)', given: { 'owlMotion.PICK_S': 0.3 } };
/** The gait switch margin shows only near the switch speed: with the switch just under Walk's speed (M9.985 decision 19). */
const MARGIN = (a: 'rabbit' | 'deer'): Allowed => ({ why: 'the gait switch margin, seen only near the switch speed (M9.985 decision 19)', given: { [`followerGait.${a}.switchV`]: 1.2 } });
const ALLOWED: Readonly<Record<string, Allowed>> = {
  'followerGait.rabbit.hysteresis': MARGIN('rabbit'),
  'followerGait.deer.hysteresis': MARGIN('deer'),
  'followerGait.rabbit.head.nodU': { why: 'when the rabbit\'s head nods; its nod is zero at the saved settings (M9.985 decision 19)', given: { 'followerGait.rabbit.head.nod': -0.05 } },
  'owletIdle.swoopFlap.ret5': CLIMB,
  'owletIdle.swoopFlap.ret6': CLIMB,
  'owletIdle.swoopFlap.cosX': CLIMB,
};

/** Signatures are taken every this many sim steps through each state (every other frame at 60 Hz). */
const EVERY = 2;

/**
 * What a state's frames are compared on. The swoop draws both owls, so each owl is judged on its own meshes there:
 * the parent owl's values must change the parent, the owlet's Picked up must change the owlet (S1.1 R2 row 20).
 * Elsewhere the whole scene counts (the fox's load values change the fox only while the owlet rides: decision 6).
 */
function signatureOf(stage: Stage, animal: Animal, state: string): number {
  if (!rec.scene) throw new Error('nothing rendered');
  const own = animal === 'parentOwl' || state === 'pickedUp';
  return sceneSignature(rec.scene, own ? stage.meshesOf(animal) : undefined);
}

/**
 * The animal's signatures at every second step of every state it has, in every light; with `base`, stops at the first
 * that differs. Each state replays on a fresh view, so the same time always draws the same frame (decision 13).
 */
async function sweep(stage: Stage, animal: Animal, base?: readonly number[]): Promise<number[]> {
  await stage.rebuild();
  const out: number[] = [];
  for (const light of LIGHT_IDS) {
    stage.applyLight(light);
    for (const s of states(animal).filter((x) => x.available)) {
      stage.setState(s.id);
      const steps = Math.floor(s.duration / SIM.DT);
      for (let i = EVERY; i <= steps; i += EVERY) {
        stage.setTime(i * SIM.DT);
        stage.render();
        const sig = signatureOf(stage, animal, s.id);
        out.push(sig);
        if (base && base[out.length - 1] !== sig) return out;
      }
    }
  }
  return out;
}

/**
 * Clearly different values inside the slider's range: three quarters of the way to each end, the far end first (a
 * cap or clamp only shows from one side); colours inverted.
 */
function probeValues(t: Pick<Tunable, 'kind' | 'value' | 'range'>): number[] {
  if (t.kind === 'color') return [t.value ^ 0xa0a0a0];
  const span = Math.max(1, Math.abs(t.value));
  const [lo, hi] = t.range ?? [t.value - span, t.value + span];
  const ends = Math.abs(hi - t.value) >= Math.abs(t.value - lo) ? [hi, lo] : [lo, hi];
  const out: number[] = [];
  for (const end of ends) {
    const v = t.value + 0.75 * (end - t.value);
    const p = t.kind !== 'int' ? v : Math.round(v) === t.value ? end : Math.round(v);
    if (Math.abs(p - t.value) > 1e-9 && !out.includes(p)) out.push(p);
  }
  return out;
}

/** Whether some probe value of `t` changes a frame of the animal's states (the live value is put back after). */
async function changes(stage: Stage, animal: Animal, base: readonly number[], t: Tunable): Promise<boolean> {
  const was = valueOf(t.key);
  try {
    for (const v of probeValues(t)) {
      setValue(t.key, v);
      const got = await sweep(stage, animal, base);
      if (got.length !== base.length || got.some((x, i) => x !== base[i])) return true;
    }
    return false;
  } finally {
    setValue(t.key, was);
  }
}

/** Runs `fn` with `given` set, then puts those values back. */
async function withGiven<T>(given: Readonly<Record<string, number>>, fn: () => Promise<T>): Promise<T> {
  const was = Object.keys(given).map((k) => [k, valueOf(k)] as const);
  try {
    for (const [k, v] of Object.entries(given)) setValue(k, v);
    return await fn();
  } finally {
    for (const [k, v] of was) setValue(k, v);
  }
}

/** Every value listed under `animal` that leaves all of its states drawn the same (an allowed one: under its setting). */
async function undrawn(stage: Stage, animal: Animal): Promise<string[]> {
  stage.setAnimal(animal);
  const base = await sweep(stage, animal);
  expect(new Set(base).size, `${animal}'s states and times draw distinct frames`).toBeGreaterThan(1);
  const missed: string[] = [];
  const allowed: Tunable[] = [];
  for (const t of tunables(animal)) {
    if (ALLOWED[t.key]) allowed.push(t);
    else if (!(await changes(stage, animal, base, t))) missed.push(t.key);
  }
  for (const t of allowed) {
    const a = ALLOWED[t.key];
    if (!a) continue;
    const drawn = await withGiven(a.given, async () => changes(stage, animal, await sweep(stage, animal), t));
    if (!drawn) missed.push(`${t.key} (even with ${JSON.stringify(a.given)})`);
  }
  expect(await sweep(stage, animal), `${animal} draws its baseline again once every value is back`).toEqual(base);
  return missed;
}

describe('shown means drawn (S1.1 decision 3)', () => {
  for (const animal of ANIMALS) {
    it(`every value listed under the ${animal} changes a frame one of its states draws`, async () => {
      const stage = await createStage(document.createElement('canvas'), { animal });
      try {
        expect(await undrawn(stage, animal)).toEqual([]);
      } finally {
        disposeStage(stage);
      }
    }, 120_000);
  }

  it('allowlists only values the workspace lists, each with an in-range setting under which it draws', () => {
    const all = new Map(ANIMALS.flatMap((a) => tunables(a)).map((t) => [t.key, t]));
    for (const [k, a] of Object.entries(ALLOWED)) {
      expect(all.has(k), k).toBe(true);
      for (const [g, v] of Object.entries(a.given)) {
        const [lo, hi] = all.get(g)?.range ?? [Number.NaN, Number.NaN];
        expect(v >= lo && v <= hi, `${k}: ${g} = ${v} in [${lo}, ${hi}]`).toBe(true);
      }
    }
  });
});
