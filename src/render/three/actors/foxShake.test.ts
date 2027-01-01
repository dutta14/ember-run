import { Vector3 } from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { SHAKE_3D } from '../../../config/look/actors/shake';
import { FOX } from '../../../config/rules/fox';
import { SIM } from '../../../config/rules/engine';
import { RENDER3D } from '../../../config/look/camera';
import type { FoxPose } from '../../shared/view3d';
import { FOX_BONE, FOX_LIMB } from '../species/foxSkeleton';
import { DEG } from '../species/kit';
import { disposeRigs, rig, type Rig } from './view.fixture';
import source from './foxShake.ts?raw';

/**
 * M9.99 WP-3 (design-spec §3, pm-spec 44–48, 50): the fox's standing shake and running shiver, through the whole actor
 * view. Each test drives the drawn fox pose frame by frame: wading, then out of the water with the sim's soak clock
 * running down.
 */

afterEach(disposeRigs);

const S = RENDER3D.ACTOR_SCALE;
const F = SHAKE_3D.fox;
const IN = 10;

type Move = Partial<Pick<FoxPose, 'vx' | 'grounded' | 'inWater'>>;

interface Sample {
  t: number;
  kind: string | null;
  body: number;
  head: number;
  tail: number;
  legs: number[];
  soles: Vector3[];
}

/** Wades `IN` frames, then plays `move(t)` (t s since leaving the water) for `n` frames; samples every frame out. */
function play(r: Rig, n: number, move: (t: number) => Move, vxIn = 0): Sample[] {
  const out: Sample[] = [];
  const p = r.pose;
  let exitT = Number.NaN;
  for (let i = 0; i < IN + n; i++) {
    const t = (i - IN) * SIM.DT;
    const m: Move = i < IN ? { vx: vxIn, inWater: true } : move(t);
    p.inWater = m.inWater ?? false;
    if (!p.inWater && Number.isNaN(exitT)) exitT = t;
    p.soakT = p.inWater ? FOX.SOAK_TIME : Math.max(0, FOX.SOAK_TIME - (t - exitT));
    p.vx = m.vx ?? 0;
    p.facing = 1;
    p.grounded = m.grounded ?? true;
    p.y = p.grounded ? 0 : 1;
    r.world.time = r.f.time = i * SIM.DT;
    r.f.dt = SIM.DT;
    r.view.update(r.f, { pose: p, foxVisible: true, carried: -1, scale: S, base: S }, [], r.refuges, []);
    r.view.group.updateMatrixWorld(true);
    if (i < IN) continue;
    const b = r.view.fox.bones;
    const at = (i: number): number => b[i]?.rotation.x ?? 0;
    out.push({
      t,
      kind: r.view.fox.shake.playing?.kind ?? null,
      body: at(FOX_BONE.body),
      head: at(FOX_BONE.head),
      tail: b[FOX_BONE.tail]?.rotation.y ?? 0,
      legs: [0, 1, 2, 3].flatMap((j) => [FOX_BONE.leg + j, FOX_BONE.shin + j].flatMap((k) => b[k]?.quaternion.toArray() ?? [])),
      soles: [0, 1, 2, 3].map((j) => new Vector3(0, -(j < 2 ? FOX_LIMB.fore.l2 : FOX_LIMB.hind.l2), 0).applyMatrix4(b[FOX_BONE.shin + j]?.matrixWorld ?? r.view.group.matrixWorld)),
    });
  }
  return out;
}

const still = (): Move => ({ vx: 0 });
const running = (): Move => ({ vx: FOX.RUN_SPEED });
const span = (s: Sample[], kind: string): Sample[] => s.filter((x) => x.kind === kind);
const peak = (s: Sample[], k: 'body' | 'head' | 'tail'): number => Math.max(...s.map((x) => Math.abs(x[k])));

/** Every (mutable) amplitude of the fox's shake set to `k` × itself for `fn`, then restored. */
async function scaled<T>(k: number, fn: () => Promise<T>): Promise<T> {
  const keys = ['HEAD', 'BODY', 'HIND', 'TAIL', 'HEAD_DOWN', 'EARS_BACK', 'EAR', 'FLAG'] as const;
  const runKeys = ['BODY', 'TAIL', 'EAR'] as const;
  const was = keys.map((x) => F[x]);
  const wasRun = runKeys.map((x) => F.run[x]);
  for (const x of keys) F[x] *= k;
  for (const x of runKeys) F.run[x] *= k;
  try {
    return await fn();
  } finally {
    keys.forEach((x, i) => (F[x] = was[i] ?? F[x]));
    runKeys.forEach((x, i) => (F.run[x] = wasRun[i] ?? F.run[x]));
  }
}

describe("the fox's standing shake (M9.99 WP-3)", () => {
  it('starts once the wet fox has stood STAND_HOLD on the bank, and plays once for 0.8–1.2 s', async () => {
    const s = play(await rig(), Math.round(3 / SIM.DT), still);
    const stand = span(s, 'stand');
    const t0 = stand[0]?.t ?? Number.NaN;
    expect(t0).toBeGreaterThanOrEqual(F.STAND_HOLD - 1e-9);
    expect(t0).toBeLessThanOrEqual(F.STAND_HOLD + 2 * SIM.DT);
    const len = (stand.at(-1)?.t ?? 0) - t0 + SIM.DT;
    expect(len).toBeGreaterThanOrEqual(0.8);
    expect(len).toBeLessThanOrEqual(1.2);
    // One per exit: nothing after it, however long it stands wet.
    expect(s.filter((x) => x.t > t0 && x.kind === 'stand').every((x, i, a) => i === 0 || Math.abs(x.t - (a[i - 1]?.t ?? 0) - SIM.DT) < 1e-9)).toBe(true);
  });

  it('rolls the spine root 15–30° at 4–6 Hz, the wave travelling head to tail (tail ≥ 0.05 s after the neck)', async () => {
    const stand = span(play(await rig(), Math.round(2 / SIM.DT), still), 'stand');
    expect(peak(stand, 'body') / DEG).toBeGreaterThanOrEqual(15);
    expect(peak(stand, 'body') / DEG).toBeLessThanOrEqual(30);
    const cross = stand.filter((x, i) => i > 0 && Math.sign(x.body) !== Math.sign(stand[i - 1]?.body ?? 0) && x.body !== 0).map((x) => x.t);
    const hz = (cross.length - 1) / (2 * ((cross.at(-1) ?? 0) - (cross[0] ?? 0)));
    expect(hz).toBeGreaterThanOrEqual(4);
    expect(hz).toBeLessThanOrEqual(6);
    const wakes = (k: 'head' | 'tail'): number => stand.find((x) => Math.abs(x[k]) > 0.2 * peak(stand, k))?.t ?? Number.NaN;
    expect(wakes('tail') - wakes('head')).toBeGreaterThanOrEqual(0.05);
  });

  it('keeps every paw planted through the shake (≤ 0.010 m × S horizontally)', async () => {
    const stand = span(play(await rig(), Math.round(2 / SIM.DT), still), 'stand');
    const first = stand[0]?.soles ?? [];
    let worst = 0;
    for (const x of stand) x.soles.forEach((v, j) => (worst = Math.max(worst, Math.hypot(v.x - (first[j]?.x ?? 0), v.z - (first[j]?.z ?? 0)))));
    expect(worst).toBeLessThanOrEqual(0.01 * S);
  });

  it('fades out within 0.1 s (6 frames) when the fox moves or jumps mid-shake', async () => {
    for (const go of [{ vx: FOX.RUN_SPEED }, { vx: 0, grounded: false }] as Move[]) {
      const at = F.STAND_HOLD + 0.3;
      const s = play(await rig(), Math.round(2 / SIM.DT), (t) => (t >= at ? go : still()));
      const after = s.filter((x) => x.t >= at);
      expect(after[0]?.kind, 'playing when it moves').toBe('stand');
      const rest = after.slice(6);
      expect(rest.every((x) => x.kind === null && x.body === 0 && x.head === 0)).toBe(true);
    }
  });

  it('cancels when the fox wades in again, and re-arms for the next exit', async () => {
    const back = F.STAND_HOLD + 0.3;
    const out = back + 0.5;
    const s = play(await rig(), Math.round(3 / SIM.DT), (t) => (t >= back && t < out ? { vx: 0, inWater: true } : still()));
    const wet = s.filter((x) => x.t >= back && x.t < out);
    expect(wet.slice(6).every((x) => x.kind === null && x.body === 0)).toBe(true);
    expect(s.some((x) => x.t > out && x.kind === 'stand'), 'shakes again after the second exit').toBe(true);
  });
});

describe("the fox's running shiver (M9.99 WP-3)", () => {
  it('starts within 0.3 s of a running exit, lasts 0.25–0.45 s, peaks ≤ 40 % of the standing shake', async () => {
    const s = play(await rig(), Math.round(1.5 / SIM.DT), running, FOX.RUN_SPEED * FOX.WATER_SPEED_MULT);
    const run = span(s, 'run');
    expect(run[0]?.t).toBeLessThanOrEqual(0.3);
    const len = (run.at(-1)?.t ?? 0) - (run[0]?.t ?? 0) + SIM.DT;
    expect(len).toBeGreaterThanOrEqual(0.25);
    expect(len).toBeLessThanOrEqual(0.45);
    expect(peak(run, 'body')).toBeGreaterThan(0);
    expect(peak(run, 'body')).toBeLessThanOrEqual(0.4 * F.BODY * DEG);
    expect(span(s, 'stand'), 'no standing shake while it runs').toEqual([]);
  });

  it('leaves the leg bones bit-identical to the same frames without it (the gait untouched)', async () => {
    const vx = FOX.RUN_SPEED * FOX.WATER_SPEED_MULT;
    const on = play(await rig(), Math.round(1 / SIM.DT), running, vx);
    const off = await scaled(0, async () => play(await rig(), Math.round(1 / SIM.DT), running, vx));
    expect(span(on, 'run').length).toBeGreaterThan(0);
    on.forEach((x, i) => expect(x.legs, `frame ${i}`).toEqual(off[i]?.legs));
    expect(on.some((x, i) => x.body !== off[i]?.body), 'the shiver drew something').toBe(true);
  });
});

describe("the fox's shake under reduced motion (M9.99 WP-3, criterion 50)", () => {
  it('plays neither shake: the overlay is exactly 0 on every frame', async () => {
    const r = await rig('high', true);
    const s = [...play(r, Math.round(2 / SIM.DT), still), ...play(r, Math.round(1 / SIM.DT), running)];
    expect(s.every((x) => x.kind === null && x.body === 0 && x.head === 0)).toBe(true);
    expect(r.view.fox.shake.dry).toBe(0);
  });

  it('eases a shake already playing out over BLEND_S when reduced motion turns on mid-shake, never a snap (decision 19)', async () => {
    const r = await rig();
    const at = F.STAND_HOLD + 0.3;
    const s = play(r, Math.round(2 / SIM.DT), (t) => {
      if (t >= at) r.f.flags.reducedMotion = true;
      return still();
    });
    const from = s.findIndex((x) => x.t >= at);
    expect(s[from]?.kind, 'still easing out on the first reduced frame').toBe('stand');
    for (let i = Math.max(1, from); i < s.length; i++) {
      for (const k of ['body', 'head'] as const) expect(Math.abs((s[i]?.[k] ?? 0) - (s[i - 1]?.[k] ?? 0)) / DEG, `${k}, frame ${i}`).toBeLessThanOrEqual(30);
    }
    const rest = s.slice(from + Math.ceil(SHAKE_3D.BLEND_S / SIM.DT) + 1);
    expect(rest.every((x) => x.kind === null && x.body === 0 && x.head === 0)).toBe(true);
    expect(r.view.fox.shake.dry).toBe(0);
  });
});

describe('the fox shake module (criterion 48)', () => {
  it('imports nothing from src/sim but types', () => {
    const lines = source.split('\n').filter((l) => /from '.*\/sim\//.test(l));
    for (const l of lines) expect(l.startsWith('import type'), l).toBe(true);
  });
});
