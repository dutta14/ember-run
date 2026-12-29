import { defineMeta } from '../../meta';
import type { DEER_3D, DEER_FRAME_3D, DEER_COLORS_3D, DEER_POSE_3D } from './deer';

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

export const DEER_POSE_3D_META = defineMeta<typeof DEER_POSE_3D>('deerPose3d', {
  'legs.fold': { label: 'Legs fold', range: [-0.5, -0.125] },
  'legs.fold2': { label: 'Legs fold2', range: [0.625, 2.5] },
  'legs.lower.pose.step': { label: 'Legs lower pose step', range: [-2.2, -0.55] },
  'legs.lower.pose.step2': { label: 'Legs lower pose step2', range: [0.4, 1.6] },
  'legs.lower.pose.fold': { label: 'Legs lower pose fold', range: [-5, -1.25] },
  'legs.lower.pose.fold2': { label: 'Legs lower pose fold2', range: [-5.2, -1.3] },
  'neck.setZ': { label: 'Neck set z', range: [-0.12, -0.03] },
  'neck.setZ2': { label: 'Neck set z2', range: [0.2, 0.8] },
  'neck.setZ3': { label: 'Neck set z3', range: [0.025, 0.1] },
  'neck.lower.pose.period': { label: 'Neck lower pose period', range: [1.3, 5.2] },
  'neck.lower.pose.period2': { label: 'Neck lower pose period2', range: [0.45, 1.8] },
  'neck.lower.pose.flick': { label: 'Neck lower pose flick', range: [0.65, 2.6] },
  'neck.lower.pose.flick2': { label: 'Neck lower pose flick2', range: [0.06, 0.24] },
  'neck.lower.pose.setX': { label: 'Neck lower pose set x', range: [15, 60] },
  'neck.lower.pose.setZ': { label: 'Neck lower pose set z', range: [-20, -5] },
  'neck.lower.pose.setZ2': { label: 'Neck lower pose set z2', range: [0.125, 0.5] },
  hockDeg: { label: 'Hock deg', unit: '°', range: [12.5, 50] },
});
