import { defineMeta } from '../../meta';
import type { RABBIT_COLORS_3D, RABBIT_POSE_3D } from './rabbit';

export const RABBIT_COLORS_3D_META = defineMeta<typeof RABBIT_COLORS_3D>('rabbitColors3d', {
  back: { label: 'Back', kind: 'color' },
  flank: { label: 'Flank', kind: 'color' },
  cream: { label: 'Cream', kind: 'color' },
  rim: { label: 'Rim', kind: 'color' },
  earIn: { label: 'Ear in', kind: 'color' },
  scut: { label: 'Scut', kind: 'color' },
  nose: { label: 'Nose', kind: 'color' },
  eye: { label: 'Eye', kind: 'color' },
  ring: { label: 'Ring', kind: 'color' },
  foot: { label: 'Foot', kind: 'color' },
});

export const RABBIT_POSE_3D_META = defineMeta<typeof RABBIT_POSE_3D>('rabbitPose3d', {
  'ears.splayNear': { label: 'Rabbit near ear splay, sideways tilt (rad)', range: [0.07, 0.28] },
  'ears.splayFar': { label: 'Rabbit far ear splay, sideways tilt (rad)', range: [-0.28, -0.07] },
  'ears.restNearDeg': { label: 'Rabbit ear angle at rest, near ear (°)', unit: '°', range: [4, 16] },
  'ears.restFarDeg': { label: 'Rabbit ear angle at rest, far ear (°)', unit: '°', range: [7, 28] },
  'ears.runLayBackDeg': { label: 'Rabbit ear lay-back at a full run (°)', unit: '°', range: [19, 76] },
});
