import { Color, Euler, MeshBasicMaterial } from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { CONFIG_MODULES, locate } from '../../../config/registry';
import type { Rabbit } from '../../../sim/followers';
import type { Frame } from '../frame';
import { sunDir } from '../lighting';
import { C_BED } from '../fire';
import { DEG } from '../species/kit';
import { FOLLOWER_MOTION } from '../species/motion';
import { rabbitRig } from '../content/generators/procedural/rabbit/body';
import { rigidInstance } from '../content/rigidSkin';
import { FOLLOWER_RIG } from '../species/followerRig';
import { bindJoints, poseQuadruped } from '../content/poseQuadruped';
import { restPose } from '../species/types';
import { FollowerStates } from './followerStates';
import type { ActorParts, FollowerMem, Placement, StateCtx } from './parts';
import type { Riders } from './riders';

/**
 * M9.97 decision 28, the S1 contract: a tunable changed at runtime (what S1's slider does) shows once what reads it is
 * rebuilt through its normal constructor, or at once where it is read per frame. Each case sets a registry key, rebuilds,
 * and sees the change in the pose or the drawn data; `afterEach` restores every value.
 */
const saved: (() => void)[] = [];
function set(key: string, value: number): void {
  const l = locate(key);
  const mod = CONFIG_MODULES.find((m) => m.module === l.module);
  let holder = mod?.tables[l.table] as Record<string, unknown>;
  const path = l.path.split('.');
  const leaf = path.pop() ?? '';
  for (const p of path) holder = holder[p] as Record<string, unknown>;
  const was = holder[leaf];
  holder[leaf] = value;
  saved.push(() => (holder[leaf] = was));
}
const get = (key: string): number => {
  const l = locate(key);
  let v: unknown = CONFIG_MODULES.find((m) => m.module === l.module)?.tables[l.table];
  for (const p of l.path.split('.')) v = (v as Record<string, unknown>)[p];
  return v as number;
};
afterEach(() => {
  while (saved.length) saved.pop()?.();
});

/** The rabbit's ear bone (`ear_r` near, `ear_l` far) on a freshly built rig, posed at rest (`stride` 0) or at a run (`stride` 1). */
function earZ(i: 0 | 1, stride: number): number {
  const inst = rigidInstance(rabbitRig(), new MeshBasicMaterial(), []);
  poseQuadruped({ ...restPose(), stride }, FOLLOWER_MOTION.rabbit, bindJoints(inst), FOLLOWER_RIG.rabbit);
  const ear = inst.bone(i === 0 ? 'ear_r' : 'ear_l');
  if (!ear) throw new Error('rabbit has no ear bone');
  return new Euler().setFromQuaternion(ear.quaternion).z;
}

/** A rabbit scattering, placed by `FollowerStates`: its gait cycle after `tt` s of fleeing (M9.985 WP-3: the bound). */
function scatterPhase(tt: number): number {
  const states = new FollowerStates({} as ActorParts, {} as Riders, { rabbit: 0, deer: 0, owlet: 0 });
  const f = { world: { time: tt, terrain: { heightAt: () => 0 } } } as unknown as Frame;
  const r = { kind: 'rabbit', id: 0, stateT: 0 } as unknown as Rabbit;
  const m = { lastX: 0, lastZ: 0, lastY: 0, phase: 0, gaitFast: false, gaitMode: 0, gaitWade: 0 } as unknown as FollowerMem;
  const c: StateCtx = { f, r, m, b: FOLLOWER_MOTION.rabbit, Sr: 1, Sa: 1, calm: 1, dt: 1 / 60 };
  const o = { hop: 0 } as Placement;
  states.scatter(c, o);
  return m.phase;
}

describe('S1 contract: a runtime tuning change shows after a rebuild (decision 28)', () => {
  it('turns the rabbit\'s near and far ears by the rest angles', () => {
    const near = earZ(0, 0);
    const far = earZ(1, 0);
    set('rabbitPose.ears.restNearDeg', get('rabbitPose.ears.restNearDeg') + 10);
    set('rabbitPose.ears.restFarDeg', get('rabbitPose.ears.restFarDeg') - 4);
    expect(earZ(0, 0)).toBeCloseTo(near - 10 * DEG, 9);
    expect(earZ(1, 0)).toBeCloseTo(far + 4 * DEG, 9);
  });

  it('lays the ears back further at a run with the run lay-back', () => {
    const run = earZ(0, 1);
    set('rabbitPose.ears.runLayBackDeg', get('rabbitPose.ears.runLayBackDeg') + 12);
    expect(earZ(0, 1)).toBeCloseTo(run - 12 * DEG, 9);
  });

  it('quickens the rabbit\'s fleeing bound with its base cadence', () => {
    const ph = scatterPhase(0.4);
    expect(ph).toBeGreaterThan(0);
    set('followerGait.rabbit.hz0', get('followerGait.rabbit.hz0') + 1);
    expect(scatterPhase(0.4)).toBeGreaterThan(ph);
  });

  it('recolours the rabbit\'s coat when its body is rebuilt', () => {
    const colours = (): number[] => Array.from(rabbitRig().geo.getAttribute('color').array);
    const before = colours();
    set('rabbitColors.back', 0x00ff00);
    expect(colours()).not.toEqual(before);
  });

  it('re-sets a live per-frame colour and the sun direction in place', () => {
    const bed = C_BED();
    const sun = sunDir();
    const sunBefore = sun.clone();
    set('fireLook.C_BED', 0x123456);
    set('skyArt.SUN.dir.0', get('skyArt.SUN.dir.0') + 0.5);
    expect(C_BED()).toBe(bed);
    expect(C_BED().equals(new Color(0x123456))).toBe(true);
    expect(sunDir()).toBe(sun);
    expect(sun.equals(sunBefore)).toBe(false);
    expect(sun.length()).toBeCloseTo(1, 12);
  });
});
