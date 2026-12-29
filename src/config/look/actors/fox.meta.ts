import { defineMeta } from '../../meta';
import type { FOX_3D, FOX_SKELETON_3D, FOX_COLORS_3D } from './fox';

export const FOX_3D_META = defineMeta<typeof FOX_3D>('fox3d', {
  FOX_TAIL_SEG: { label: 'Fox tail seg', range: [0.021, 0.084] },
  'BODY.0': { label: 'Body #1', range: [-0.08, -0.02] },
  'BODY.1': { label: 'Body #2', range: [0.21, 0.84] },
  'HEAD_AT.0': { label: 'Head at #1', range: [0.18, 0.72] },
  'HEAD_AT.1': { label: 'Head at #2', range: [0.065, 0.26] },
  'HEAD_AT.2': { label: 'Head at #3', range: [0, 0.36] },
  'EAR_AT.0': { label: 'Ear at #1', range: [-0.01, -0.0025] },
  'EAR_AT.1': { label: 'Ear at #2', range: [0.0375, 0.15] },
  'EAR_AT.2': { label: 'Ear at #3', range: [0.021, 0.084] },
  'FORE_HIP.0': { label: 'Fore hip #1', range: [0.11, 0.44] },
  'FORE_HIP.1': { label: 'Fore hip #2', range: [-0.16, -0.04] },
  'FORE_HIP.2': { label: 'Fore hip #3', range: [0.031, 0.124] },
  'HIND_HIP.0': { label: 'Hind hip #1', range: [-0.4, -0.1] },
  'HIND_HIP.1': { label: 'Hind hip #2', range: [-0.08, -0.02] },
  'HIND_HIP.2': { label: 'Hind hip #3', range: [0.031, 0.124] },
  'TAIL_AT.0': { label: 'Tail at #1', range: [-0.62, -0.155] },
  'TAIL_AT.1': { label: 'Tail at #2', range: [0.0225, 0.09] },
  'TAIL_AT.2': { label: 'Tail at #3', range: [-0.31, 0.31] },
});

export const FOX_SKELETON_3D_META = defineMeta<typeof FOX_SKELETON_3D>('foxSkeleton3d', {
  'FOX_LEG.foreUp': { label: 'Fox leg fore up', range: [0.085, 0.34] },
  'FOX_LEG.foreLo': { label: 'Fox leg fore lo', range: [0.075, 0.3] },
  'FOX_LEG.hindUp': { label: 'Fox leg hind up', range: [0.105, 0.42] },
  'FOX_LEG.hindLo': { label: 'Fox leg hind lo', range: [0.085, 0.34] },
  'FOX_HOCK.up': { label: 'Fox hock up', range: [-0.64, -0.16] },
  'FOX_HOCK.lo': { label: 'Fox hock lo', range: [0.26, 1.04] },
  'FOX_FOOTFALL.0': { label: 'Fox footfall #1', range: [0.225, 0.9] },
  'FOX_FOOTFALL.1': { label: 'Fox footfall #2', range: [0.275, 1.1] },
  'FOX_FOOTFALL.2': { label: 'Fox footfall #3', range: [0, 0.55] },
  'FOX_FOOTFALL.3': { label: 'Fox footfall #4', range: [0.05, 0.2] },
});

export const FOX_COLORS_3D_META = defineMeta<typeof FOX_COLORS_3D>('foxColors3d', {
  dorsal: { label: 'Dorsal', kind: 'color' },
  flank: { label: 'Flank', kind: 'color' },
  cream: { label: 'Cream', kind: 'color' },
  sock: { label: 'Sock', kind: 'color' },
  tailLine: { label: 'Tail line', kind: 'color' },
  tip: { label: 'Tip', kind: 'color' },
  lip: { label: 'Lip', kind: 'color' },
  nose: { label: 'Nose', kind: 'color' },
  iris: { label: 'Iris', kind: 'color' },
  pupil: { label: 'Pupil', kind: 'color' },
  earIn: { label: 'Ear in', kind: 'color' },
});
