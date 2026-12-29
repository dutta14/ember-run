import { defineMeta } from '../../meta';
import type { RABBIT_COLORS_3D, RABBIT_POSE_3D } from './rabbit';

export const RABBIT_COLORS_3D_META = defineMeta<typeof RABBIT_COLORS_3D>('rabbitColors', {
  back: { label: 'Back', kind: 'color' },
  flank: { label: 'Sides', kind: 'color' },
  cream: { label: 'Chest', kind: 'color' },
  rim: { label: 'Ear rims', note: 'The dark tips of the ears.', kind: 'color' },
  earIn: { label: 'Inner ear', kind: 'color' },
  scut: { label: 'Tail', note: 'The white tail (scut).', kind: 'color' },
  nose: { label: 'Nose', kind: 'color' },
  eye: { label: 'Eye', kind: 'color' },
  ring: { label: 'Eye ring', note: 'The pale ring around the eye.', kind: 'color' },
  foot: { label: 'Feet', kind: 'color' },
});

export const RABBIT_POSE_3D_META = defineMeta<typeof RABBIT_POSE_3D>('rabbitPose', {
  'ears.splayNear': { label: 'Near ear sideways tilt', note: 'How far the near ear tips out to the side. Near = the side facing the camera.', unit: 'rad', range: [0.07, 0.28] },
  'ears.splayFar': { label: 'Far ear sideways tilt', note: 'How far the far ear tips out to the side.', unit: 'rad', range: [-0.28, -0.07] },
  'ears.restNearDeg': { label: 'Near ear angle at rest', note: 'How far the near ear leans back when still. Near = the side facing the camera.', unit: '°', range: [4, 16] },
  'ears.restFarDeg': { label: 'Far ear angle at rest', note: 'How far the far ear leans back when still.', unit: '°', range: [7, 28] },
  'ears.runLayBackDeg': { label: 'Ears laid back at full run', note: 'How far the ears fold back at top speed. Higher lays them flatter.', unit: '°', range: [19, 76] },
});
