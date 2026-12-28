import { defineMeta } from '../../meta';
import type { POSE_QUADRUPED_3D } from './rig';

export const POSE_QUADRUPED_3D_META = defineMeta<typeof POSE_QUADRUPED_3D>('poseQuadruped3d', {
  SWING: { label: 'Swing', range: [0.21, 0.84] },
  'REACH.fore': { label: 'Reach fore', range: [-1.2, -0.3] },
  'REACH.hind': { label: 'Reach hind', range: [0.3, 1.2] },
  'FOLD.fore': { label: 'Fold fore', range: [-0.5, -0.125] },
  'FOLD.hind': { label: 'Fold hind', range: [0.625, 2.5] },
  'FOLD.foreLo': { label: 'Fold fore lo', range: [-5, -1.25] },
  'FOLD.hindLo': { label: 'Fold hind lo', range: [1.25, 5] },
});
