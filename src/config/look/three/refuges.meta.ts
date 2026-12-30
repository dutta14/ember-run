import { defineMeta } from '../../meta';
import type { REFUGE_3D, REFUGE_GROUND_3D, MEADOW_3D, ROCK_REFUGE_3D, ROCK_OUTCROP_3D, ROCK_APRON_3D, ROCK_SHELTER_3D, STREAM_3D, ROCK_OUTCROP_COLORS_3D } from './refuges';

export const REFUGE_3D_META = defineMeta<typeof REFUGE_3D>('refugeLook', {
  AHEAD: { label: 'Ahead', range: [60, 240] },
  BEHIND: { label: 'Behind', range: [20, 80] },
  C_SPARK: { label: 'C spark', kind: 'color' },
  C_GLINT: { label: 'C glint', kind: 'color' },
});

export const REFUGE_GROUND_3D_META = defineMeta<typeof REFUGE_GROUND_3D>('refugeGround', {
  AHEAD: { label: 'Ahead', range: [80, 320] },
  BEHIND: { label: 'Behind', range: [30, 120] },
});

export const MEADOW_3D_META = defineMeta<typeof MEADOW_3D>('meadow', {
  C_LINE: { label: 'C line', kind: 'color' },
  C_WISP: { label: 'C wisp', kind: 'color' },
  Z0: { label: 'Z0', range: [-4.4, -1.1] },
  Z1: { label: 'Z1', range: [0.9, 3.6] },
  DRAW_ON: { label: 'Draw on', range: [0.3, 1.2] },
  DASH_M: { label: 'Dash m', unit: 'm', range: [0.5, 2] },
});

export const ROCK_REFUGE_3D_META = defineMeta<typeof ROCK_REFUGE_3D>('rockRefuge', {
  C_DUST: { label: 'C dust', kind: 'color' },
});

export const ROCK_OUTCROP_3D_META = defineMeta<typeof ROCK_OUTCROP_3D>('rockOutcrop', {
  C_TOP: { label: 'C top', kind: 'color' },
  C_SHOULDER: { label: 'C shoulder', kind: 'color' },
  C_SIDE: { label: 'C side', kind: 'color' },
  C_FOOT: { label: 'C foot', kind: 'color' },
  C_SOIL: { label: 'C soil', kind: 'color' },
  C_MOSS: { label: 'C moss', kind: 'color' },
  C_CRACK: { label: 'C crack', kind: 'color' },
  C_MOUTH: { label: 'C mouth', kind: 'color' },
  GLOW_TOP: { label: 'Glow top', range: [0, 0.6] },
  GLOW_SIDE: { label: 'Glow side', range: [0, 0.4] },
  GLOW_BASE: { label: 'Glow base', range: [0, 0.2] },
  BURY: { label: 'Bury', unit: 'm', range: [0.2, 1.5] },
  FACE_Z: { label: 'Face z', unit: 'm', range: [-2.5, -1.5] },
  FACE_WOBBLE: { label: 'Face wobble', unit: 'm', range: [0, 0.6] },
  BATTER: { label: 'Batter', range: [0.1, 0.3] },
  SHEET_M: { label: 'Sheet joints', unit: 'm', range: [1.2, 2] },
  JOINT_M: { label: 'Vertical joints', unit: 'm', range: [2.5, 4] },
  OVERHANG: { label: 'Overhang', unit: 'm', range: [0.1, 0.3] },
  NOSE_H: { label: 'Nose h', unit: 'm', range: [1, 1.5] },
  NOSE_M: { label: 'Nose m', unit: 'm', range: [2, 3] },
  SHOULDER_H: { label: 'Shoulder h', unit: 'm', range: [1.2, 2] },
  MIDDLE_K: { label: 'Middle k', range: [0.4, 0.7] },
  FAR_K: { label: 'Far k', range: [0.4, 0.6] },
  SUMMIT_HALF: { label: 'Summit half', unit: 'm', range: [2, 4] },
  MOUTH_H_K: { label: 'Mouth h k', range: [0.2, 0.4] },
  MOUTH_H_MIN: { label: 'Mouth h min', unit: 'm', range: [1.5, 2.5] },
  MOUTH_H_MAX: { label: 'Mouth h max', unit: 'm', range: [1.9, 2.5] },
  MOUTH_TOP_W: { label: 'Mouth top w', unit: 'm', range: [1.4, 1.8] },
  CRACK_DEPTH: { label: 'Crack depth', unit: 'm', range: [2, 3] },
  MOUTH_DARK_AT: { label: 'Mouth dark at', unit: 'm', range: [0.5, 1.5] },
  LEDGE_B_AT: { label: 'Ledge B at', unit: 'm', range: [0.7, 1.2] },
  LEDGE_B_Y: { label: 'Ledge B y', unit: 'm', range: [0.1, 0.4] },
  LEDGE_C_AT: { label: 'Ledge C at', unit: 'm', range: [1.3, 2] },
  LEDGE_C_Y: { label: 'Ledge C y', unit: 'm', range: [0.3, 0.7] },
  SIDE_LEDGE_Y: { label: 'Side ledge y', unit: 'm', range: [0.6, 0.9] },
  SIDE_LEDGE_W: { label: 'Side ledge w', unit: 'm', range: [0.3, 0.6] },
  LIP_OUT: { label: 'Lip out', unit: 'm', range: [0.5, 0.8] },
  LIP_T: { label: 'Lip t', unit: 'm', range: [0.6, 1.2] },
  JAMB_OUT: { label: 'Jamb out', unit: 'm', range: [0.15, 0.25] },
  SILL_H: { label: 'Sill h', unit: 'm', range: [0.15, 0.25] },
  SILL_D: { label: 'Sill depth', unit: 'm', range: [0.2, 0.5] },
  SHADOW_BAND: { label: 'Shadow band', unit: 'm', range: [0.3, 0.5] },
  LICHEN: { label: 'Lichen', range: [0.15, 0.25] },
  MOSS: { label: 'Moss', range: [0.1, 0.2] },
  SEG_HIGH: { label: 'Segments high', range: [8, 12] },
  SEG_MEDIUM: { label: 'Segments medium', range: [6, 10] },
  SEG_LOW: { label: 'Segments low', range: [5, 8] },
  SATELLITES_HIGH: { label: 'Satellites high', range: [0, 3] },
  SATELLITES_MEDIUM: { label: 'Satellites medium', range: [0, 3] },
});

export const ROCK_APRON_3D_META = defineMeta<typeof ROCK_APRON_3D>('rockApron', {
  C_GRUS: { label: 'C grus', kind: 'color' },
  BARE_K: { label: 'Bare k', range: [0.5, 1] },
  DRY_K: { label: 'Dry k', range: [0, 0.6] },
  TUFT_H: { label: 'Tuft h', range: [0.3, 0.7] },
  TUFT_STRAW: { label: 'Tuft straw', range: [0.5, 1] },
  FLAME_H_MAX: { label: 'Flame h max', unit: 'm', range: [0.3, 0.6] },
  FUEL_REF: { label: 'Fuel ref', range: [0.3, 0.5] },
  FLAME_FLOOR_K: { label: 'Flame floor k', range: [0.4, 1] },
  TONGUE_W: { label: 'Tongue w', unit: 'm', range: [0.4, 1] },
  SHEET_Z0: { label: 'Sheet z0', unit: 'm', range: [0.2, 0.5] },
  SHEET_Z1: { label: 'Sheet z1', unit: 'm', range: [0.6, 1] },
});

export const ROCK_SHELTER_3D_META = defineMeta<typeof ROCK_SHELTER_3D>('rockShelter', {
  'ROW_DEPTH.0': { label: 'Row A depth', unit: 'm', range: [0.4, 0.7] },
  'ROW_DEPTH.1': { label: 'Row B depth', unit: 'm', range: [0.9, 1.4] },
  'ROW_DEPTH.2': { label: 'Row C depth', unit: 'm', range: [1.6, 2.2] },
  'ROW_CAP.0': { label: 'Row A slots', range: [3, 6] },
  'ROW_CAP.1': { label: 'Row B slots', range: [2, 5] },
  'ROW_CAP.2': { label: 'Row C slots', range: [2, 4] },
  LEDGE_DEPTH: { label: 'Ledge depth', unit: 'm', range: [0.4, 0.8] },
  EDGE: { label: 'Edge', unit: 'm', range: [0.2, 0.5] },
  TURN_END: { label: 'Turn end', range: [0.1, 0.3] },
  CRAWL_END: { label: 'Crawl end', range: [0.6, 0.85] },
  THRESHOLD: { label: 'Threshold', unit: 'm', range: [0.2, 0.6] },
  CRAWL_GAIT: { label: 'Crawl gait', range: [0.3, 0.8] },
  CRAWL_SQ: { label: 'Crawl squash', range: [0.7, 1] },
  IDLE_K: { label: 'Idle k', range: [0.3, 1] },
  CHEER_MAX: { label: 'Cheer max', range: [0.02, 0.08] },
  DEEPER: { label: 'Deeper', unit: 'm', range: [0.3, 0.9] },
  FADE_S: { label: 'Fade s', unit: 's', range: [0.3, 1] },
  STEP_W: { label: 'Step ease', unit: 'm', range: [0.05, 0.25] },
  MARKER_UP: { label: 'Marker above mouth', unit: 'm', range: [0.3, 1.5] },
});

export const STREAM_3D_META = defineMeta<typeof STREAM_3D>('stream', {
  C_SPARK: { label: 'C spark', kind: 'color' },
  'HUDDLE_Z.0': { label: 'Huddle z #1', range: [-1.6, -0.4] },
  'HUDDLE_Z.1': { label: 'Huddle z #2', range: [-0.6, -0.15] },
  'HUDDLE_Z.2': { label: 'Huddle z #3', range: [0.15, 0.6] },
  'HUDDLE_Z.3': { label: 'Huddle z #4', range: [0.4, 1.6] },
});

export const ROCK_OUTCROP_COLORS_3D_META = defineMeta<typeof ROCK_OUTCROP_COLORS_3D>('rockOutcropColors', {
  'lichen.yellow': { label: 'Lichen yellow', kind: 'color' },
  'lichen.ochre': { label: 'Lichen ochre', kind: 'color' },
  'tuft.olive': { label: 'Tuft olive', kind: 'color' },
  'tuft.straw': { label: 'Tuft straw', kind: 'color' },
});
