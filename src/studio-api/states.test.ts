import { describe, expect, it } from 'vitest';
import { FOX } from '../config/rules/fox';
import { TERRAIN } from '../config/rules/world';
import { createFoxPose } from '../render/shared/view3d';
import { ANIMALS } from './registry';
import { OWLET } from '../config/rules/animals';
import { SIM } from '../config/rules/engine';
import { STATE_IDS, firstState, groundAt, isAvailable, sceneAt, states } from './states';
import { FOLLOWER_GAIT_3D } from '../config/look/actors/rig';
import { STUDIO_STAGE } from './settings';

describe('states', () => {
  it('lists the row states for every animal, in order', () => {
    for (const a of ANIMALS) expect(states(a).map((s) => s.id)).toEqual([...STATE_IDS]);
  });

  it('lists the fox states the game never plays as unavailable, never faked', () => {
    expect(states('fox').filter((s) => !s.available).map((s) => s.id)).toEqual(['huddle', 'fear', 'climbOut', 'cheer', 'pickedUp', 'swoop', 'walk', 'shakeDry', 'walkOff', 'shakeRun']);
    expect(isAvailable('fox', 'huddle')).toBe(false);
    const seven = STATE_IDS.slice(0, 7);
    for (const a of ['rabbit', 'deer'] as const) expect(states(a).filter((s) => s.available).map((s) => s.id)).toEqual([...seven, 'walk', 'shakeDry', 'walkOff']);
    expect(states('owlet').filter((s) => s.available).map((s) => s.id)).toEqual([...seven, 'pickedUp', 'walkOff']);
    expect(states('parentOwl').filter((s) => s.available).map((s) => s.id)).toEqual(['swoop']);
  });

  it('starts each animal in its first state the game plays', () => {
    expect(firstState('fox')).toBe('run');
    expect(firstState('parentOwl')).toBe('swoop');
  });

  it('plays the swoop once, for as long as the game draws it', () => {
    for (const [a, id] of [['owlet', 'pickedUp'], ['parentOwl', 'swoop']] as const) {
      expect(states(a).find((s) => s.id === id)).toMatchObject({ available: true, loop: false, duration: OWLET.SWOOP_S - SIM.DT });
    }
  });

  it('walks the rabbit and deer (M9.985 decision 12) at the walk speed, below the trot switch', () => {
    const r = sceneAt('deer', 'walk', 0.1, createFoxPose()).followers[0];
    expect(r).toMatchObject({ state: 'following', vx: STUDIO_STAGE.walkSpeed });
    expect(STUDIO_STAGE.walkSpeed).toBeLessThan(FOLLOWER_GAIT_3D.deer.switchV - FOLLOWER_GAIT_3D.deer.hysteresis);
    expect(isAvailable('owlet', 'walk')).toBe(false);
  });

  it('loops run, wade, huddle and walk and gives every state a positive length', () => {
    for (const a of ANIMALS)
      for (const s of states(a)) {
        expect(s.duration).toBeGreaterThan(0);
        expect(s.loop).toBe(['run', 'wade', 'huddle', 'walk'].includes(s.id));
      }
  });

  it('maps each follower state to the game sim state that plays it', () => {
    const pose = createFoxPose();
    const at = (a: 'rabbit' | 'owlet', s: (typeof STATE_IDS)[number]): string | undefined => sceneAt(a, s, 0.1, pose).followers[0]?.state;
    expect(STATE_IDS.slice(0, 7).map((s) => at('rabbit', s))).toEqual(['following', 'following', 'following', 'sheltered', 'scattered', 'escaping', 'banked']);
    expect(STATE_IDS.slice(0, 8).map((s) => at('owlet', s))).toEqual(['carried', 'carried', 'carried', 'sheltered', 'scattered', 'escaping', 'banked', 'fetched']);
  });

  it('plays the swoop as the game does: one owlet fetched from the ground, no fox and no stream', () => {
    const pose = createFoxPose();
    for (const [a, id] of [['owlet', 'pickedUp'], ['parentOwl', 'swoop']] as const) {
      const sc = sceneAt(a, id, 0.5, pose);
      expect(sc).toMatchObject({ foxVisible: false, stream: false, carried: [] });
      expect(sc.followers).toHaveLength(1);
      expect(sc.followers[0]).toMatchObject({ kind: 'owlet', state: 'fetched', stateT: 0, y: 0 });
    }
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
