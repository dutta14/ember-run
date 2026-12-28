import { defineMeta } from '../../meta';
import type { FRAME_3D, GRADE_3D, LIGHTING_3D, MATERIALS_3D, PERIMETER_3D, OVERLAY_3D, PROPS_3D, RIG_3D, SHADOWS_3D } from './scene';

export const FRAME_3D_META = defineMeta<typeof FRAME_3D>('frame3d', {
  FG_FOX_CLEAR: { label: 'Fg fox clear', range: [3.5, 14] },
  FG_FOX_RAMP: { label: 'Fg fox ramp', range: [3, 12] },
});

export const GRADE_3D_META = defineMeta<typeof GRADE_3D>('grade3d', {
  ASH_NEUTRAL_K: { label: 'Ash neutral k', range: [0.4, 1.6] },
  ASH_SAT_LO: { label: 'Ash sat lo', range: [0.05, 0.2] },
  ASH_SAT_HI: { label: 'Ash sat hi', range: [0.14, 0.56] },
});

export const LIGHTING_3D_META = defineMeta<typeof LIGHTING_3D>('lighting3d', {
  SUN_CAL: { label: 'Sun cal', range: [0.21, 0.84] },
});

export const MATERIALS_3D_META = defineMeta<typeof MATERIALS_3D>('materials3d', {
  'DEFAULT_LOOK_SPEC.coat': { label: 'Default look spec coat', kind: 'color' },
  'DEFAULT_LOOK_SPEC.length': { label: 'Default look spec length', range: [0.25, 1] },
});

export const PERIMETER_3D_META = defineMeta<typeof PERIMETER_3D>('perimeter3d', {
  'RULE.lum': { label: 'Rule lum', range: [1.5, 6] },
  'RULE.de': { label: 'Rule de', range: [0.075, 0.3] },
  'RULE.share': { label: 'Rule share', range: [0.45, 1.8] },
  'RULE.median': { label: 'Rule median', range: [1.25, 5] },
  'RULE.weakLum': { label: 'Rule weak lum', range: [1, 4] },
  'RULE.weakDe': { label: 'Rule weak de', range: [0.05, 0.2] },
  'RULE.run': { label: 'Rule run', range: [3, 12] },
});

export const OVERLAY_3D_META = defineMeta<typeof OVERLAY_3D>('overlay3d', {
  ARC_R: { label: 'Arc r', range: [8.75, 35] },
});

export const PROPS_3D_META = defineMeta<typeof PROPS_3D>('props3d', {
  C_EMBER: { label: 'C ember', kind: 'color' },
});

export const RIG_3D_META = defineMeta<typeof RIG_3D>('rig3d', {
  'DRIFT.DEG': { label: 'Drift deg', range: [0.02, 0.08] },
  'DRIFT.HZ': { label: 'Drift hz', range: [0.075, 0.3] },
  'DRIFT.FADE_S': { label: 'Drift fade s', unit: 's', range: [0.6, 2.4] },
});

export const SHADOWS_3D_META = defineMeta<typeof SHADOWS_3D>('shadows3d', {
  DIST: { label: 'Dist', range: [60, 240] },
});
