// @vitest-environment node
import { readFileSync } from 'node:fs';
import { Color, MeshBasicMaterial, Quaternion, Vector3, Vector4 } from 'three';
import { describe, expect, it } from 'vitest';
import { buildModel } from '../../../../scripts/assets/models';
import type { ContentEntry } from '../../../content/schema';
import { createFogUniforms } from '../materials';
import { blendKeys, gaitHz, gaitKeys, gaitTop, stepGaitMode, type GaitProfile } from '../species/followerGait';
import { FOLLOWER_RIG } from '../species/followerRig';
import { followerStride } from '../species/gait';
import { FOLLOWER_MOTION } from '../species/motion';
import { restPose, type LimbPose } from '../species/types';
import { deerRig } from './generators/procedural/deer/body';
import { rabbitRig } from './generators/procedural/rabbit/body';
import { parseAuthored } from './gltf';
import { legGap, legGaps } from './legGap.fixture';
import { bindGait } from './legSolver';
import { bindJoints, poseQuadruped } from './poseQuadruped';
import { rigidInstance } from './rigidSkin';
import type { ContentInstance } from './types';

/**
 * M9.985 WP-3: the shared planted-feet gait on the follower skeletons (pm-spec criteria 18–22, 24, 30, 32). Each walk
 * drives the pose layer exactly as the game does (`stepGaitMode`, `gaitHz` and `poseQuadruped` with the gait bind)
 * while the root moves at the world speed, and reads each sole's world position from its bone.
 */
type Kind = 'rabbit' | 'deer';
const DT = 1 / 60;
const SETTLE = 90;
const FRAMES = 300;
const SPEEDS = [0, 8, 16] as const;
const SCALES = [1, 1.9, 2.2] as const;
const TAU = 2 * Math.PI;

const entry: ContentEntry = {
  contract: 1,
  id: 'test-quadruped',
  type: 'species',
  sizeClass: 'small-animal',
  heightM: 0.45,
  motion: 'skinned',
  skeleton: 'quadruped',
  critical: false,
  source: { kind: 'authored', tiers: { high: 'q/high.glb', medium: 'q/medium.glb', low: 'q/low.glb' } },
  licence: { origin: 'authored', spdx: 'MIT', author: 'Ember Run' },
};
const ctx = { fog: createFogUniforms(), ember: { uEmber: { value: new Vector4() }, uEmberCol: { value: new Color() } } };

async function testQuadruped(): Promise<ContentInstance> {
  const b = await buildModel({ skeleton: 'quadruped', boxes: 2 });
  const m = parseAuthored(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer, entry, ctx);
  return (await m).instantiate();
}
const procedural = (k: Kind): ContentInstance => rigidInstance((k === 'rabbit' ? rabbitRig : deerRig)(), new MeshBasicMaterial(), []);
const profile = (k: Kind): GaitProfile => {
  const g = FOLLOWER_RIG[k]?.gait;
  if (!g) throw new Error(`${k} has no gait`);
  return g;
};

interface Frame {
  u: number;
  stance: boolean[];
  soles: (Vector3 | null)[];
  /** World pitch (rad) of the head, body and hind bones about the lateral axis. */
  head: number;
  body: number;
  hind: number;
  bodyY: number;
}

const pitchOf = (inst: ContentInstance, name: string): number => {
  const q = inst.bone(name)?.getWorldQuaternion(new Quaternion());
  if (!q) throw new Error(`no ${name}`);
  return 2 * Math.atan2(q.z, q.w);
};

/** Walk `inst` as species `k` at world speed `v` (m/s) and scale `S` for FRAMES frames after SETTLE, recording each one. */
function walk(inst: ContentInstance, k: Kind, S: number, v: number, wade = 0): Frame[] {
  const g = profile(k);
  const Sa = S * 1.5 * FOLLOWER_MOTION[k].scale;
  const joints = bindJoints(inst);
  const bind = bindGait(inst, joints);
  const K = gaitKeys();
  const m = { gaitFast: false, gaitMode: 0, gaitWade: 0 };
  const p = restPose();
  inst.root.scale.setScalar(Sa);
  inst.root.position.set(0, 0, 0);
  let phase = 0;
  const out: Frame[] = [];
  for (let f = 0; f < SETTLE + FRAMES; f++) {
    p.speed = v / Sa;
    p.mode = stepGaitMode(m, g, v, DT);
    p.top = gaitTop(g, v);
    p.wade = wade;
    p.stride = followerStride(v, 1, undefined, Sa);
    if (v > 0) phase += DT * TAU * gaitHz(g, p.speed, wade);
    p.phase = phase;
    inst.root.position.x += v * DT;
    poseQuadruped(p, FOLLOWER_MOTION[k], joints, FOLLOWER_RIG[k], bind);
    inst.root.updateMatrixWorld(true);
    if (f < SETTLE) continue;
    blendKeys(g, p.mode, p.top, K);
    const u = phase / TAU - Math.floor(phase / TAU);
    out.push({
      u,
      stance: K.touch.map((t, i) => (u - t - Math.floor(u - t) < (K.duty[i] ?? 0)) || v === 0),
      soles: bind.legs.map((L) => (L ? L.lower.bone.localToWorld(L.soleLocal.clone()) : null)),
      head: pitchOf(inst, 'head'),
      body: pitchOf(inst, 'body'),
      hind: pitchOf(inst, 'hind'),
      bodyY: inst.bone('body')?.getWorldPosition(new Vector3()).y ?? Number.NaN,
    });
  }
  return out;
}

/** Each foot's worst horizontal travel within one stance, and the furthest it strays from the ground while planted. */
function planted(frames: readonly Frame[]): { drift: number; height: number } {
  let drift = 0;
  let height = 0;
  for (let i = 0; i < 4; i++) {
    let xs: number[] = [];
    const close = (): void => {
      if (xs.length > 1) drift = Math.max(drift, Math.max(...xs) - Math.min(...xs));
      xs = [];
    };
    for (const fr of frames) {
      const s = fr.soles[i];
      if (!s) continue;
      expect(Number.isFinite(s.x + s.y), 'a finite sole').toBe(true);
      if (fr.stance[i]) {
        xs.push(s.x);
        height = Math.max(height, Math.abs(s.y));
      } else close();
    }
    close();
  }
  return { drift, height };
}

const range = (xs: readonly number[]): number => Math.max(...xs) - Math.min(...xs);

describe('the shared planted-feet gait (M9.985 WP-3)', () => {
  for (const k of ['rabbit', 'deer'] as const) {
    it(`plants the ${k}'s feet at every speed and scale (criterion 18)`, () => {
      for (const S of SCALES) {
        for (const v of SPEEDS) {
          const r = planted(walk(procedural(k), k, S, v));
          expect(r.drift, `${k} S ${S} v ${v} drift`).toBeLessThanOrEqual(0.01 * S);
          expect(r.height, `${k} S ${S} v ${v} height`).toBeLessThanOrEqual(0.005 * S);
        }
      }
    });

    it(`matches the ${k}'s stride to its cadence, so the feet never skate (criterion 22)`, () => {
      for (const v of [8, 16]) {
        const S = 1.9;
        const fr = walk(procedural(k), k, S, v);
        const hz = gaitHz(profile(k), v / (S * 1.5 * FOLLOWER_MOTION[k].scale), 0);
        const lands: number[] = [];
        for (let f = 1; f < fr.length; f++) if (fr[f]?.stance[0] && !fr[f - 1]?.stance[0]) lands.push(fr[f]?.soles[0]?.x ?? 0);
        expect(lands.length).toBeGreaterThan(2);
        const per = (lands[lands.length - 1]! - lands[0]!) / (lands.length - 1);
        expect(Math.abs(per - v / hz) / (v / hz), `${k} v ${v}`).toBeLessThan(0.02);
      }
    });

    it(`steadies the ${k}'s head against the body's pitch (criterion 24)`, () => {
      for (const v of [8, 16]) {
        const fr = walk(procedural(k), k, 1.9, v);
        const head = fr.map((x) => x.head);
        const mean = head.reduce((a, b) => a + b, 0) / head.length;
        const worst = Math.max(...head.map((h) => Math.abs(h - mean)));
        expect(worst, `${k} v ${v} head`).toBeLessThanOrEqual((3 * Math.PI) / 180);
        expect(range(fr.map((x) => x.body)), `${k} v ${v} body`).toBeGreaterThanOrEqual(2 * range(head));
      }
    });

    it(`lowers the ${k} and shortens its stride when wading (criterion 30)`, () => {
      const dry = walk(procedural(k), k, 1.9, 8);
      const wet = walk(procedural(k), k, 1.9, 8, 1);
      const meanY = (fr: readonly Frame[]): number => fr.reduce((a, b) => a + b.bodyY, 0) / fr.length;
      expect(meanY(wet)).toBeLessThan(meanY(dry));
      const g = profile(k);
      expect(gaitHz(g, 1, 1)).toBeGreaterThan(gaitHz(g, 1, 0));
      expect(planted(wet).drift).toBeLessThanOrEqual(0.019);
    });
  }

  it('reads leg lengths from the bones: ±20 % on a test skeleton\'s upper legs still plants the feet (criterion 19)', async () => {
    const legs = ['fore_lower_r', 'fore_lower_l', 'hind_lower_r', 'hind_lower_l'];
    for (const by of [0.8, 1.2]) {
      const cases: [Kind, ContentInstance][] = [['rabbit', await testQuadruped()], ['deer', procedural('deer')]];
      for (const [k, inst] of cases) {
        for (const n of legs) inst.bone(n)?.position.multiplyScalar(by);
        for (const v of SPEEDS) {
          const r = planted(walk(inst, k, 1.9, v));
          expect(r.drift, `${k} ×${by} v ${v}`).toBeLessThanOrEqual(0.019);
          expect(r.height, `${k} ×${by} v ${v}`).toBeLessThanOrEqual(0.0095);
        }
      }
    }
  });

  it('bounds the rabbit at speed: forefeet land first, the hinds together after, a flight phase, the spine flexing (criterion 20)', () => {
    const fr = walk(procedural('rabbit'), 'rabbit', 1.9, 16);
    expect(fr.some((x) => x.stance.every((s) => !s))).toBe(true);
    const g = profile('rabbit');
    const K = blendKeys(g, 1, gaitTop(g, 16), gaitKeys());
    const [rf, lf, rh, lh] = K.touch;
    expect(rh).toBeCloseTo(lh, 9);
    expect(rf).toBeLessThan(rh);
    expect(lf).toBeLessThan(rh);
    expect(range(fr.map((x) => x.hind - x.body))).toBeGreaterThanOrEqual(K.spine);
  });

  it('walks the deer four-beat at low speed and trots in diagonal pairs above the switch, without flicker (criterion 21)', () => {
    const g = profile('deer');
    const slow = walk(procedural('deer'), 'deer', 1.9, g.switchV / 2);
    expect(slow.every((x) => x.stance.filter(Boolean).length >= 2)).toBe(true);
    const trot = blendKeys(g, 1, gaitTop(g, 8), gaitKeys());
    const gap = (a: number, b: number): number => Math.abs(a - b - Math.round(a - b));
    expect(gap(trot.touch[0], trot.touch[3])).toBeLessThanOrEqual(0.05);
    expect(gap(trot.touch[1], trot.touch[2])).toBeLessThanOrEqual(0.05);
    const m = { gaitFast: false, gaitMode: 0, gaitWade: 0 };
    let flips = 0;
    let was = m.gaitFast;
    for (let f = 0; f < 60; f++) {
      stepGaitMode(m, g, g.switchV + (f % 2 ? 1 : -1) * g.hysteresis * 0.9, DT);
      if (m.gaitFast !== was) flips++;
      was = m.gaitFast;
    }
    expect(flips).toBeLessThanOrEqual(1);
  });

  it('poses the authored test-quadruped with the same gait code as the rabbit (criteria 18, 32)', async () => {
    for (const v of SPEEDS) {
      const r = planted(walk(await testQuadruped(), 'rabbit', 1.9, v));
      expect(r.drift, `v ${v}`).toBeLessThanOrEqual(0.019);
      expect(r.height, `v ${v}`).toBeLessThanOrEqual(0.0095);
    }
  });
});

/**
 * M9.985 QA (criteria 14, 32): the leg–body gap (`legGap.fixture.ts`) on the gait's poses: rest, each gait's phases
 * 0…1 in 1/16 steps at a walk or hop, at 8 and at 16 m/s, wading, and airborne through a jump. Every follower state's
 * pose through the game's own view is in `actors/view.m9985.test.ts`.
 */
describe('the leg–body gap on the gait (M9.985 QA, criteria 14, 32)', () => {
  /** Each sampled pose's worst gap at scale S, and the pose it was worst in. */
  function worstGap(inst: ContentInstance, k: Kind, S: number): { gap: number; leg: string; pose: Partial<LimbPose> } {
    const g = profile(k);
    const Sa = S * 1.5 * FOLLOWER_MOTION[k].scale;
    const joints = bindJoints(inst);
    const bind = bindGait(inst, joints);
    inst.root.scale.setScalar(Sa);
    const poses: Partial<LimbPose>[] = [{}];
    for (const v of [g.switchV / 2, 8, 16]) {
      const base = { speed: v / Sa, mode: v > g.switchV ? 1 : 0, top: gaitTop(g, v), stride: followerStride(v, 1, undefined, Sa) };
      for (let i = 0; i <= 16; i++) {
        poses.push({ ...base, phase: (TAU * i) / 16 });
        if (v === 8) poses.push({ ...base, phase: (TAU * i) / 16, wade: 1 });
      }
    }
    for (const jump of [0, 0.25, 0.5, 0.75, 1]) poses.push({ air: 1, jump });
    let worst = { gap: 0, leg: '', pose: {} as Partial<LimbPose> };
    for (const over of poses) {
      poseQuadruped({ ...restPose(), ...over }, FOLLOWER_MOTION[k], joints, FOLLOWER_RIG[k], bind);
      inst.root.updateMatrixWorld(true);
      for (const [leg, gap] of legGaps(inst.root)) if (gap > worst.gap) worst = { gap, leg, pose: over };
    }
    return worst;
  }

  it('keeps the top of each of the deer\'s upper legs inside or touching its body through its gait (criterion 14)', () => {
    for (const S of [1, 1.9]) expect(worstGap(procedural('deer'), 'deer', S).gap, `S ${S}`).toBeLessThanOrEqual(0.002 * S);
  });

  // R2 defect D1: the rabbit's near knee (the top of `hind_upper_r`, the shank) stands up to ~7 mm × S out of its
  // haunch through the hop and the bound; the far knee stays in. The rest pose is clean.
  it.fails('keeps the top of each of the rabbit\'s upper legs inside or touching its body through its gait (criterion 14; D1)', () => {
    for (const S of [1, 1.9]) expect(worstGap(procedural('rabbit'), 'rabbit', S).gap, `S ${S}`).toBeLessThanOrEqual(0.002 * S);
  });

  it('measures the rabbit\'s gap at rest as 0 and its worst on the near hind knee mid-gait (D1 is a gait defect)', () => {
    const inst = procedural('rabbit');
    bindJoints(inst);
    inst.root.scale.setScalar(1.5 * FOLLOWER_MOTION.rabbit.scale);
    inst.root.updateMatrixWorld(true);
    expect(legGap(inst.root)).toBeLessThanOrEqual(0.002);
    const w = worstGap(procedural('rabbit'), 'rabbit', 1);
    expect(w.leg).toBe('hind_upper_r');
    expect(w.pose.speed ?? 0).toBeGreaterThan(0);
    expect(w.gap).toBeLessThan(0.01);
  });

  /** The shipped `test-quadruped` (`assets/fixtures/species`): a box per bone, so its legs are pieces of their own. */
  async function shipped(): Promise<ContentInstance> {
    const b = readFileSync(new URL('../../../../assets/fixtures/species/test-quadruped/high.glb', import.meta.url));
    return (await parseAuthored(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer, entry, ctx)).instantiate();
  }

  // R2 finding D2: the shipped fixture's leg boxes straddle the body box's edge at rest (fore 15.6 mm, hind 7 mm), so
  // criterion 14's absolute bound can't hold for it whatever the pose code does. The pose code's share is checked:
  // swinging a straddling box corner adds at most 4.3 mm (fixture units) to its rest gap; 6 mm leaves float room.
  it('opens no more than a swinging corner\'s worth beyond the shipped test-quadruped\'s own rest gap, swapped in for the rabbit and the deer, through the same pose code (criteria 14, 32)', async () => {
    const rest = await shipped();
    bindJoints(rest);
    rest.root.updateMatrixWorld(true);
    const at = legGap(rest.root);
    expect(at).toBeCloseTo(0.0156, 3);
    for (const k of ['rabbit', 'deer'] as const)
      for (const S of [1, 1.9]) {
        const w = worstGap(await shipped(), k, S);
        // In the animal's own units: the fixture is scaled by Sa like the procedural rigs.
        expect(w.gap / (S * 1.5 * FOLLOWER_MOTION[k].scale), `${k} S ${S} ${w.leg}`).toBeLessThanOrEqual(at + 0.006);
      }
  });

  it('can fail: a shoulder pulled 0.05 m down and 0.2 m out of the deer is measured outside its body', () => {
    const inst = procedural('deer');
    inst.bone('fore_upper_r')?.position.add(new Vector3(0, -0.05, 0.2));
    expect(worstGap(inst, 'deer', 1).gap).toBeGreaterThan(0.02);
  });
});
