import { defineMeta } from '../../meta';
import type { REFUGE_3D, REFUGE_GROUND_3D, MEADOW_3D, ROCK_REFUGE_3D, ROCK_FIT_3D, ROCK_OUTCROP_3D, STREAM_3D, ROCK_OUTCROP_COLORS_3D } from './refuges';

export const REFUGE_3D_META = defineMeta<typeof REFUGE_3D>('refuge3d', {
  AHEAD: { label: 'Ahead', range: [60, 240] },
  BEHIND: { label: 'Behind', range: [20, 80] },
  C_SPARK: { label: 'C spark', kind: 'color' },
  C_GLINT: { label: 'C glint', kind: 'color' },
});

export const REFUGE_GROUND_3D_META = defineMeta<typeof REFUGE_GROUND_3D>('refugeGround3d', {
  AHEAD: { label: 'Ahead', range: [80, 320] },
  BEHIND: { label: 'Behind', range: [30, 120] },
});

export const MEADOW_3D_META = defineMeta<typeof MEADOW_3D>('meadow3d', {
  C_LINE: { label: 'C line', kind: 'color' },
  C_WISP: { label: 'C wisp', kind: 'color' },
  Z0: { label: 'Z0', range: [-4.4, -1.1] },
  Z1: { label: 'Z1', range: [0.9, 3.6] },
  DRAW_ON: { label: 'Draw on', range: [0.3, 1.2] },
  DASH_M: { label: 'Dash m', unit: 'm', range: [0.5, 2] },
});

export const ROCK_REFUGE_3D_META = defineMeta<typeof ROCK_REFUGE_3D>('rockRefuge3d', {
  C_DUST: { label: 'C dust', kind: 'color' },
});

export const ROCK_FIT_3D_META = defineMeta<typeof ROCK_FIT_3D>('rockFit3d', {
  Z_MID: { label: 'Z mid', range: [-0.8, -0.2] },
  Z_HALF: { label: 'Z half', range: [1.15, 4.6] },
});

export const ROCK_OUTCROP_3D_META = defineMeta<typeof ROCK_OUTCROP_3D>('rockOutcrop3d', {
  C_TOP: { label: 'C top', kind: 'color' },
  C_LIP: { label: 'C lip', kind: 'color' },
  C_SHOULDER: { label: 'C shoulder', kind: 'color' },
  C_SIDE: { label: 'C side', kind: 'color' },
  C_FOOT: { label: 'C foot', kind: 'color' },
  C_SOIL: { label: 'C soil', kind: 'color' },
  C_MOSS: { label: 'C moss', kind: 'color' },
  C_CRACK: { label: 'C crack', kind: 'color' },
  GLOW_TOP: { label: 'Glow top', range: [0.175, 0.7] },
  GLOW_LIP: { label: 'Glow lip', range: [0.15, 0.6] },
  GLOW_SIDE: { label: 'Glow side', range: [0.11, 0.44] },
  LIP_DROP: { label: 'Lip drop', range: [0.07, 0.28] },
  BURY: { label: 'Bury', range: [0.175, 0.7] },
  SHOULDER_AT: { label: 'Shoulder at', range: [0.225, 0.9] },
  SHOULDER_OUT: { label: 'Shoulder out', range: [0.58, 2.32] },
  FOOT_OUT: { label: 'Foot out', range: [0.65, 2.6] },
  BASE_OUT: { label: 'Base out', range: [0.62, 2.48] },
  SKIRT_OUT: { label: 'Skirt out', range: [0.775, 3.1] },
});

export const STREAM_3D_META = defineMeta<typeof STREAM_3D>('stream3d', {
  C_SPARK: { label: 'C spark', kind: 'color' },
  'HUDDLE_Z.0': { label: 'Huddle z #1', range: [-1.6, -0.4] },
  'HUDDLE_Z.1': { label: 'Huddle z #2', range: [-0.6, -0.15] },
  'HUDDLE_Z.2': { label: 'Huddle z #3', range: [0.15, 0.6] },
  'HUDDLE_Z.3': { label: 'Huddle z #4', range: [0.4, 1.6] },
});

export const ROCK_OUTCROP_COLORS_3D_META = defineMeta<typeof ROCK_OUTCROP_COLORS_3D>('rockOutcropColors3d', {
  'lichen.yellow': { label: 'Lichen yellow', kind: 'color' },
  'lichen.ochre': { label: 'Lichen ochre', kind: 'color' },
  'tuft.olive': { label: 'Tuft olive', kind: 'color' },
  'tuft.straw': { label: 'Tuft straw', kind: 'color' },
});
