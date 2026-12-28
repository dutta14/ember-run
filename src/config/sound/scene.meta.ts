import { defineMeta } from '../meta';
import type { SOUND_SCENE, FOLLOWER_STEP, FOLLOWER_FOLEY } from './scene';

export const SOUND_SCENE_META = defineMeta<typeof SOUND_SCENE>('soundScene', {
  FOX_SX: { label: 'Fox sx', range: [0.175, 0.7] },
  VIEW_M: { label: 'View m', unit: 'm', range: [18, 72] },
});

export const FOLLOWER_STEP_META = defineMeta<typeof FOLLOWER_STEP>('followerStep', {
  'rabbit.hz': { label: 'Rabbit hz', range: [0.8, 3.2] },
  'rabbit.db': { label: 'Rabbit db', unit: 'dB', range: [-4, -1] },
  'deer.hz': { label: 'Deer hz', range: [0.4, 1.6] },
  'deer.db': { label: 'Deer db', unit: 'dB', range: [0, 0.8] },
});

export const FOLLOWER_FOLEY_META = defineMeta<typeof FOLLOWER_FOLEY>('followerFoley', {
  voiced: { label: 'Voiced', kind: 'int', range: [0, 6], step: 1 },
  gapS: { label: 'Gap s', unit: 's', range: [0.045, 0.18] },
  rustleGapS: { label: 'Rustle gap s', unit: 's', range: [0.175, 0.7] },
});
