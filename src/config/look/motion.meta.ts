import { defineMeta } from '../meta';
import type { PERCH, WEATHER_MOTION } from './motion';

export const PERCH_META = defineMeta<typeof PERCH>('perch', {
  'BACK_ROWS.0': { label: 'Back rows #1', range: [-1.9, -0.475] },
  'BACK_ROWS.1': { label: 'Back rows #2', range: [-3.3, -0.825] },
  FOX_CLEAR: { label: 'Fox clear', range: [0.625, 2.5] },
});

export const WEATHER_MOTION_META = defineMeta<typeof WEATHER_MOTION>('weatherMotion', {
  'ANTICIPATION.gust.sway': { label: 'Anticipation gust sway', range: [0.175, 0.7] },
  'ANTICIPATION.gust.shear': { label: 'Anticipation gust shear', range: [0.2, 0.8] },
  'ANTICIPATION.gust.leanWarn': { label: 'Anticipation gust lean warn', range: [0.105, 0.42] },
  'ANTICIPATION.gust.leanActive': { label: 'Anticipation gust lean active', range: [0.155, 0.62] },
  'ANTICIPATION.lull.sway': { label: 'Anticipation lull sway', range: [-1, -0.25] },
  'ANTICIPATION.lull.shear': { label: 'Anticipation lull shear', range: [-1.6, -0.4] },
  'ANTICIPATION.lull.leanWarn': { label: 'Anticipation lull lean warn', range: [-0.8, 0.8] },
  'ANTICIPATION.lull.leanActive': { label: 'Anticipation lull lean active', range: [-0.8, 0.8] },
  SMOKE_TAU: { label: 'Smoke tau', range: [0.3, 1.2] },
  SMOKE_SLEW_RF: { label: 'Smoke slew rf', range: [0.125, 0.5] },
});
