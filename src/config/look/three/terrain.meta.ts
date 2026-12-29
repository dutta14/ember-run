import { defineMeta } from '../../meta';
import type { RIDGES_3D, GROUND_3D, TERRAIN_SHARED_3D, GROUND_COLORS_3D } from './terrain';

export const RIDGES_3D_META = defineMeta<typeof RIDGES_3D>('ridges3d', {
  'H_SCALE.0': { label: 'H scale #1', range: [0.13, 0.52] },
  'H_SCALE.1': { label: 'H scale #2', range: [0.14, 0.56] },
  'H_SCALE.2': { label: 'H scale #3', range: [0.17, 0.68] },
  'H_SCALE.3': { label: 'H scale #4', range: [0.21, 0.84] },
  'BASE.0': { label: 'Base #1', range: [1, 4] },
  'BASE.1': { label: 'Base #2', range: [0, 2] },
  'BASE.2': { label: 'Base #3', range: [0, 2] },
  'BASE.3': { label: 'Base #4', range: [0, 2] },
});

export const GROUND_3D_META = defineMeta<typeof GROUND_3D>('ground3d', {
  C_SCORCH: { label: 'C scorch', kind: 'color' },
  WARM_R: { label: 'Warm r', range: [3.5, 14] },
});

export const TERRAIN_SHARED_3D_META = defineMeta<typeof TERRAIN_SHARED_3D>('terrainShared3d', {
  C_EMBER: { label: 'C ember', kind: 'color' },
  TRAMPLE_TINT: { label: 'Trample tint', range: [0.175, 0.7] },
  TRAMPLE_FLAT: { label: 'Trample flat', range: [0.175, 0.7] },
});

export const GROUND_COLORS_3D_META = defineMeta<typeof GROUND_COLORS_3D>('groundColors3d', {
  ashWarm: { label: 'Ash warm', kind: 'color' },
});
