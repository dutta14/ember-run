import { defineMeta } from '../meta';
import type { FRAMING, INSET } from './framing';

export const FRAMING_META = defineMeta<typeof FRAMING>('framing', {
  ZOOM_CALM: { label: 'Zoom calm', range: [0.825, 3.3] },
  ZOOM_CALM_SMALL: { label: 'Zoom calm small', range: [0.625, 2.5] },
  ZOOM_PORTRAIT: { label: 'Zoom portrait', range: [0.5, 2] },
  ZOOM_MIN: { label: 'Zoom min', range: [0.31, 1.24] },
  ANCHOR_WIDE: { label: 'Anchor wide', range: [0.275, 1.1] },
  FIRE_FRAME_DIST: { label: 'Fire frame dist', range: [22.5, 90] },
  FIRE_FRAME_FULL: { label: 'Fire frame full', range: [16.5, 66] },
  FIRE_MARGIN: { label: 'Fire margin', range: [3.5, 14] },
  SPOT_DIST: { label: 'Spot dist', range: [20, 80] },
  SPOT_HOLD_S: { label: 'Spot hold s', unit: 's', range: [1.5, 6] },
  SPOT_MARGIN: { label: 'Spot margin', range: [2.5, 10] },
  SHELTER_HOLD_S: { label: 'Shelter hold s', unit: 's', range: [1.1, 4.4] },
  SHELTER_MARGIN: { label: 'Shelter margin', range: [2, 8] },
  SMOOTH_S: { label: 'Smooth s', unit: 's', range: [0.35, 1.4] },
  SMOOTH_S_REDUCED: { label: 'Smooth s reduced', range: [0.55, 2.2] },
  BASELINE_CALM: { label: 'Baseline calm', range: [0.36, 1.44] },
  BASELINE_WIDE: { label: 'Baseline wide', range: [0.39, 1.56] },
});

export const INSET_META = defineMeta<typeof INSET>('inset', {
  WIDTH_FRAC: { label: 'Width frac', range: [0.15, 0.6] },
  MIN_W: { label: 'Min w', range: [84, 336] },
  MAX_W: { label: 'Max w', range: [200, 800] },
  ASPECT: { label: 'Aspect', tunable: false, note: 'Computed: 16 / 9' },
  MARGIN: { label: 'Margin', range: [8, 32] },
  TOUCH_CLEAR: { label: 'Touch clear', range: [52, 208] },
  MIN_VIEW_H: { label: 'Min view h', range: [150, 600] },
  FOX_CLEAR: { label: 'Fox clear', range: [18, 72] },
  VIEW_BEHIND: { label: 'View behind', range: [8.5, 34] },
  VIEW_AHEAD: { label: 'View ahead', range: [2.5, 10] },
  ACTOR_BOOST: { label: 'Actor boost', range: [1, 4] },
  LINGER_S: { label: 'Linger s', unit: 's', range: [1.25, 5] },
  FADE_S: { label: 'Fade s', unit: 's', range: [0.125, 0.5] },
  CONTENT_BEHIND: { label: 'Content behind', range: [35, 140] },
  CONTENT_AHEAD: { label: 'Content ahead', range: [6, 24] },
  CONTENT_MIN_BEHIND: { label: 'Content min behind', range: [12, 48] },
});
