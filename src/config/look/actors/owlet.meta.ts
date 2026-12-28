import { defineMeta } from '../../meta';
import type { OWL_MOTION_3D, OWLET_3D } from './owlet';

export const OWL_MOTION_3D_META = defineMeta<typeof OWL_MOTION_3D>('owlMotion3d', {
  CALL_OPEN_S: { label: 'Call open s', unit: 's', range: [0.075, 0.3] },
  'P.0.0': { label: 'P #1 #1', range: [-6, -1.5] },
  'P.0.1': { label: 'P #1 #2', range: [3.5, 14] },
  'P.0.2': { label: 'P #1 #3', range: [-12, -3] },
  'P.1.0': { label: 'P #2 #1', range: [-2, -0.5] },
  'P.1.1': { label: 'P #2 #2', range: [0.6, 2.4] },
  'P.1.2': { label: 'P #2 #3', range: [-4, -1] },
  'P.2.0': { label: 'P #3 #1', range: [0.75, 3] },
  'P.2.1': { label: 'P #3 #2', range: [0.3, 1.2] },
  'P.2.2': { label: 'P #3 #3', range: [-2, -0.5] },
  'P.3.0': { label: 'P #4 #1', range: [2.5, 10] },
  'P.3.1': { label: 'P #4 #2', range: [4, 16] },
  'P.3.2': { label: 'P #4 #3', range: [-18, -4.5] },
  PICK_S: { label: 'Pick s', unit: 's', range: [0.25, 1] },
  BEAT_S: { label: 'Beat s', unit: 's', range: [0.14, 0.56] },
  HOLD_EASE_S: { label: 'Hold ease s', unit: 's', range: [0.05, 0.2] },
});

export const OWLET_3D_META = defineMeta<typeof OWLET_3D>('owlet3d', {
  'NECK.0': { label: 'Neck #1', range: [0.003, 0.012] },
  'NECK.1': { label: 'Neck #2', range: [0.0825, 0.33] },
  'NECK.2': { label: 'Neck #3', range: [0, 0.165] },
  HEAD_S: { label: 'Head s', unit: 's', range: [0.65, 2.6] },
  'BEAK_HINGE.0': { label: 'Beak hinge #1', range: [0.04, 0.16] },
  'BEAK_HINGE.1': { label: 'Beak hinge #2', range: [0.015, 0.06] },
  'BEAK_HINGE.2': { label: 'Beak hinge #3', range: [0, 0.08] },
  ARM: { label: 'Arm', range: [0.085, 0.34] },
});
