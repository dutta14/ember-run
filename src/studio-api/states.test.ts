import { describe, expect, it } from 'vitest';
import { FOX } from '../config/rules/fox';
import { TERRAIN } from '../config/rules/world';
import { createFoxPose } from '../render/shared/view3d';
import { ANIMALS } from './registry';
import { STATE_IDS, groundAt, isAvailable, sceneAt, states } from './states';

describe('states', () => {
  it('lists the seven row states for every animal, in order', () => {
    for (const a of ANIMALS) expect(states(a).map((s) => s.id)).toEqual([...STATE_IDS]);
  });

  it('lists the fox states the game never plays as unavailable, never faked', () => {
    expect(states('fox').filter((s) => !s.available).map((s) => s.id)).toEqual(['huddle', 'fear', 'climbOut', 'cheer']);
    expect(isAvailable('fox', 'huddle')).toBe(false);
    for (const a of ['rabbit', 'deer', 'owlet'] as const) expect(states(a).every((s) => s.available)).toBe(true);
  });

  it('loops run, wade and huddle and gives every state a positive length', () => {
    for (const a of ANIMALS)
      for (const s of states(a)) {
        expect(s.duration).toBeGreaterThan(0);
        expect(s.loop).toBe(['run', 'wade', 'huddle'].includes(s.id));
      }
  });

  it('maps each follower state to the game sim state that plays it', () => {
    const pose = createFoxPose();
    const at = (a: 'rabbit' | 'owlet', s: (typeof STATE_IDS)[number]): string | undefined => sceneAt(a, s, 0.1, pose).followers[0]?.state;
    expect(STATE_IDS.map((s) => at('rabbit', s))).toEqual(['following', 'following', 'following', 'sheltered', 'scattered', 'escaping', 'banked']);
    expect(STATE_IDS.map((s) => at('owlet', s))).toEqual(['carried', 'carried', 'carried', 'sheltered', 'scattered', 'escaping', 'banked']);
  });

  it('shows the fox only when it is the animal or carries the owlet', () => {
    const pose = createFoxPose();
    expect(sceneAt('fox', 'run', 0, pose).foxVisible).toBe(true);
    expect(sceneAt('owlet', 'jump', 0, pose)).toMatchObject({ foxVisible: true, carried: [7] });
    expect(sceneAt('deer', 'run', 0, pose).foxVisible).toBe(false);
  });

  it('jumps on the game arc and lands back on the ground', () => {
    const pose = createFoxPose();
    const top = FOX.JUMP_VY / FOX.GRAVITY;
    expect(sceneAt('fox', 'jump', top, pose).pose.y).toBeCloseTo((FOX.JUMP_VY * FOX.JUMP_VY) / (2 * FOX.GRAVITY), 6);
    expect(sceneAt('fox', 'jump', top * 2 + 0.01, pose).pose).toMatchObject({ y: 0, grounded: true });
  });

  it('wades in the stream bed and runs on flat ground', () => {
    const pose = createFoxPose();
    expect(sceneAt('fox', 'wade', 0, pose)).toMatchObject({ stream: true, pose: { inWater: true, y: -TERRAIN.WATER_DEPTH } });
    expect(sceneAt('fox', 'run', 0, pose)).toMatchObject({ stream: false, pose: { inWater: false, y: 0 } });
    expect(groundAt(true, 10)).toBe(0);
  });
});
