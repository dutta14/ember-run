import { defineMeta } from '../../meta';
import type { DEER_3D, DEER_FRAME_3D, DEER_COLORS_3D } from './deer';

export const DEER_3D_META = defineMeta<typeof DEER_3D>('deer3d', {
  coat: { label: 'Coat', kind: 'color' },
  UPPER: { label: 'Upper', range: [0.12, 0.48] },
  CANNON: { label: 'Cannon', range: [0.135, 0.54] },
  HIND_Y: { label: 'Hind y', range: [0.2675, 1.07] },
});

export const DEER_FRAME_3D_META = defineMeta<typeof DEER_FRAME_3D>('deerFrame3d', {
  FORE_Y: { label: 'Fore y', range: [0.28, 1.12] },
  SWING: { label: 'Swing', range: [0.21, 0.84] },
  'NECK_BASE.0': { label: 'Neck base #1', range: [0.15, 0.6] },
  'NECK_BASE.1': { label: 'Neck base #2', range: [0.38, 1.52] },
  'NECK_BASE.2': { label: 'Neck base #3', range: [0, 0.76] },
  NECK_LEN: { label: 'Neck len', range: [0.16, 0.64] },
});

export const DEER_COLORS_3D_META = defineMeta<typeof DEER_COLORS_3D>('deerColors3d', {
  back: { label: 'Back', kind: 'color' },
  belly: { label: 'Belly', kind: 'color' },
  white: { label: 'White', kind: 'color' },
  earIn: { label: 'Ear in', kind: 'color' },
  earRim: { label: 'Ear rim', kind: 'color' },
  hoof: { label: 'Hoof', kind: 'color' },
  shank: { label: 'Shank', kind: 'color' },
  inner: { label: 'Inner', kind: 'color' },
  nose: { label: 'Nose', kind: 'color' },
  eye: { label: 'Eye', kind: 'color' },
  glint: { label: 'Glint', kind: 'color' },
  sideCreamMix: { label: 'Side cream mix', range: [0, 1] },
});
