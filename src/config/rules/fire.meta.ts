import { defineMeta } from '../meta';
import type { FIRE, DIRECTOR, WEATHER, SMOKE, SHIFT_RULES } from './fire';

export const FIRE_META = defineMeta<typeof FIRE>('fire', {
  SPOT_MIN: { label: 'Spot min', range: [7.5, 30] },
  SPOT_MAX: { label: 'Spot max', range: [22.5, 90] },
  SPOT_BEHIND_FOX: { label: 'Spot behind fox', range: [6, 24] },
  BACKBURN_INTENSITY: { label: 'Backburn intensity', range: [0.1, 0.4] },
  ROS_CAP: { label: 'Ros cap', kind: 'int', range: [0, 28], step: 1 },
});

export const DIRECTOR_META = defineMeta<typeof DIRECTOR>('director', {
  WIND_START: { label: 'Wind start', range: [1.25, 5] },
  WIND_PER_M: { label: 'Wind per m', unit: 'per m', tunable: false, note: 'Computed: 0.5 / 500' },
  WIND_MAX: { label: 'Wind max', range: [3, 12] },
  DRYNESS_PER_M: { label: 'Dryness per m', unit: 'per m', tunable: false, note: 'Computed: 1 / 4000' },
  DRYNESS_MIN: { label: 'Dryness min', range: [0.2, 0.8] },
  SPOT_ESCALATION_PER_M: { label: 'Spot escalation per m', unit: 'per m', tunable: false, note: 'Computed: 1 / 1500' },
  SPOT_RAMP_M: { label: 'Spot ramp m', unit: 'm', range: [125, 4000] },
  RUBBER_BAND_GAP: { label: 'Rubber band gap', range: [42.5, 170] },
  RUBBER_BAND_BEHIND: { label: 'Rubber band behind', range: [30, 120] },
  RUBBER_BAND_IDLE: { label: 'Rubber band idle', range: [3, 12] },
  RUBBER_BAND_COOLDOWN: { label: 'Rubber band cooldown', range: [1, 4] },
  REIGNITE_AFTER: { label: 'Reignite after', range: [1.5, 6] },
  REIGNITE_AHEAD: { label: 'Reignite ahead', range: [10, 40] },
  FUEL_SEARCH: { label: 'Fuel search', range: [15, 60] },
});

export const WEATHER_META = defineMeta<typeof WEATHER>('weather', {
  FROM_M: { label: 'From m', unit: 'm', range: [175, 700] },
  FIRST_MIN_S: { label: 'First min s', unit: 's', range: [4, 16] },
  FIRST_MAX_S: { label: 'First max s', unit: 's', range: [15, 60] },
  EVERY_MIN_S: { label: 'Every min s', unit: 's', range: [25, 100] },
  EVERY_MAX_S: { label: 'Every max s', unit: 's', range: [45, 180] },
  WARN_S: { label: 'Warn s', unit: 's', range: [2, 8] },
});

export const SMOKE_META = defineMeta<typeof SMOKE>('smoke', {
  RADIUS: { label: 'Radius', range: [20, 80] },
  FALLOFF: { label: 'Falloff', range: [5, 20] },
  WIND_REF: { label: 'Wind ref', range: [1.25, 5] },
  DOWNWIND_W: { label: 'Downwind w', range: [0.1, 0.4] },
  SCALE: { label: 'Scale', range: [4, 16] },
  TAU_S: { label: 'Tau s', unit: 's', range: [0.75, 3] },
  SMOKY: { label: 'Smoky', range: [0.175, 0.7] },
});

export const SHIFT_RULES_META = defineMeta<typeof SHIFT_RULES>('shiftRules', {
  'gust.peak.wind': { label: 'Gust peak wind', range: [0.75, 3] },
  'gust.rampS': { label: 'Gust ramp s', unit: 's', range: [0.6, 2.4] },
  'gust.rampOutS': { label: 'Gust ramp out s', unit: 's', range: [1.5, 6] },
  'gust.holdMinS': { label: 'Gust hold min s', unit: 's', range: [4, 16] },
  'gust.holdMaxS': { label: 'Gust hold max s', unit: 's', range: [6, 24] },
  'gust.weight': { label: 'Gust weight', range: [0.5, 2] },
  'lull.peak.wind': { label: 'Lull peak wind', range: [0.15, 0.6] },
  'lull.rampS': { label: 'Lull ramp s', unit: 's', range: [0.75, 3] },
  'lull.rampOutS': { label: 'Lull ramp out s', unit: 's', range: [0.75, 3] },
  'lull.holdMinS': { label: 'Lull hold min s', unit: 's', range: [4, 16] },
  'lull.holdMaxS': { label: 'Lull hold max s', unit: 's', range: [6, 24] },
  'lull.weight': { label: 'Lull weight', range: [0.5, 2] },
});
