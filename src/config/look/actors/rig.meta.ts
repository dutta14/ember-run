import { defineMeta } from '../../meta';
import type { POSE_QUADRUPED_3D } from './rig';

export const POSE_QUADRUPED_3D_META = defineMeta<typeof POSE_QUADRUPED_3D>('poseQuadruped', {
  SWING: { label: 'Leg swing at full stride', note: 'How far the legs swing forward and back.', unit: 'rad', range: [0.21, 0.84] },
  'REACH.fore': { label: 'Front leg reach in a jump', note: 'Below zero reaches the front legs forward.', unit: 'rad', range: [-1.2, -0.3] },
  'REACH.hind': { label: 'Hind leg reach in a jump', note: 'Above zero kicks the hind legs back.', unit: 'rad', range: [0.3, 1.2] },
  'FOLD.fore': { label: 'Front upper leg when lying down', unit: 'rad', range: [-0.5, -0.125] },
  'FOLD.hind': { label: 'Hind upper leg when lying down', unit: 'rad', range: [0.625, 2.5] },
  'FOLD.foreLo': { label: 'Front lower leg when lying down', unit: 'rad', range: [-5, -1.25] },
  'FOLD.hindLo': { label: 'Hind lower leg when lying down', unit: 'rad', range: [1.25, 5] },
});
