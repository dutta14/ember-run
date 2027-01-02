import { defineMeta } from '../meta';
import type { FOX, MOVE, MOVE_M2, LANDING, EMBER, EMBER_PICKUP } from './fox';

export const FOX_META = defineMeta<typeof FOX>('fox', {
  RUN_SPEED: { label: 'Run speed', range: [4.25, 17] },
  PUSH: { label: 'Push', range: [1, 4] },
  WALK_BACK: { label: 'Walk back', range: [-6, -1.5] },
  ACCEL: { label: 'Accel', range: [5.65, 22.6] },
  BRAKE: { label: 'Brake', range: [6, 24] },
  AIR_CONTROL: { label: 'Air control', range: [0.175, 0.7] },
  UPHILL_SLOW: { label: 'Uphill slow', range: [0.175, 0.7] },
  MAX_SLOPE: { label: 'Max slope', range: [0.25, 1] },
  JUMP_VY: { label: 'Jump vy', range: [4.5, 18] },
  GRAVITY: { label: 'Gravity', range: [15, 60] },
  JUMP_HOLD_MAX: { label: 'Jump hold max', range: [0.075, 0.3] },
  JUMP_HOLD_GRAVITY: { label: 'Jump hold gravity', range: [0.2, 0.8] },
  COYOTE: { label: 'Coyote', range: [0.05, 0.2] },
  JUMP_BUFFER: { label: 'Jump buffer', range: [0.05, 0.2] },
  DASH_TIME: { label: 'Dash time', range: [0.175, 0.7] },
  DASH_COST: { label: 'Dash cost', range: [0.15, 0.6] },
  STAMINA_REGEN: { label: 'Stamina regen', range: [0.075, 0.3] },
  SMOKE_REGEN_MULT: { label: 'Smoke regen mult', range: [0.15, 0.6] },
  HEAT_RADIUS: { label: 'Heat radius', range: [3, 12] },
  HEAT_GAIN: { label: 'Heat gain', range: [0.16, 0.64] },
  IN_FIRE_HEAT: { label: 'In fire heat', range: [0.225, 0.9] },
  'IN_FIRE_BASE.WILD': { label: 'In fire base wild', range: [0.2, 0.8] },
  'IN_FIRE_BASE.BACKBURN': { label: 'In fire base backburn', range: [0, 0.4] },
  HEAT_COOL: { label: 'Heat cool', range: [0.06, 0.24] },
  COOL_EXPOSURE: { label: 'Cool exposure', range: [0.06, 0.24] },
  SOAK_TIME: { label: 'Soak time', range: [1.5, 6] },
  CLOSE_CALL_HIGH: { label: 'Close call high', range: [0.425, 1.7] },
  CLOSE_CALL_LOW: { label: 'Close call low', range: [0.25, 1] },
  HEAT_WARN: { label: 'Heat warn', range: [0.375, 1.5] },
  PRE_HEAT_RANGE: { label: 'Pre-heat range', range: [4, 30] },
  PRE_HEAT_GAIN: { label: 'Pre-heat gain', range: [0, 3] },
  PRE_HEAT_CEIL: { label: 'Pre-heat ceiling', range: [0.5, 0.99] },
  WADE_TOLERANCE: { label: 'Wade tolerance', range: [0.075, 0.3] },
  WATER_SPEED_MULT: { label: 'Water speed mult', range: [0.225, 0.9] },
  WATER_ACCEL_MULT: { label: 'Water accel mult', range: [0.3, 1.2] },
  WATER_JUMP_MULT: { label: 'Water jump mult', range: [0.35, 1.4] },
  WATER_DRAG: { label: 'Water drag', range: [10, 40] },
});

export const MOVE_META = defineMeta<typeof MOVE>('move', {
  DOWNHILL_FAST: { label: 'Downhill fast', range: [0.2, 0.8] },
  DASH_BOOST: { label: 'Dash boost', range: [2.5, 10] },
  JUMP_CUT: { label: 'Jump cut', range: [0.3, 1.2] },
  APEX_HANG_VY: { label: 'Apex hang vy', range: [0.75, 3] },
  APEX_HANG_GRAVITY: { label: 'Apex hang gravity', range: [0.35, 1.4] },
  FALL_GRAVITY: { label: 'Fall gravity', range: [0.625, 2.5] },
  MAX_FALL: { label: 'Max fall', range: [10, 40] },
  COAST_DECEL: { label: 'Coast decel', range: [2, 8] },
  LAND_HARD: { label: 'Land hard', range: [6, 24] },
  LAND_DIP_MAX: { label: 'Land dip max', range: [0.75, 3] },
  LAND_SLOPE_BOOST: { label: 'Land slope boost', range: [0.5, 2] },
  MAX_SPEED: { label: 'Max speed', range: [8, 32] },
});

export const MOVE_M2_META = defineMeta<typeof MOVE_M2>('moveM2', {
  DOWNHILL_FAST: { label: 'Downhill fast', range: [0.15, 0.6] },
  DASH_BOOST: { label: 'Dash boost', range: [3, 12] },
  JUMP_CUT: { label: 'Jump cut', range: [0.5, 2] },
  APEX_HANG_VY: { label: 'Apex hang vy', range: [0, 10] },
  APEX_HANG_GRAVITY: { label: 'Apex hang gravity', range: [0.5, 2] },
  FALL_GRAVITY: { label: 'Fall gravity', range: [0.5, 2] },
  MAX_FALL: { label: 'Max fall', tunable: false, note: 'Unbounded (Infinity): the limit is off in this tuning' },
  COAST_DECEL: { label: 'Coast decel', range: [5, 20] },
  LAND_HARD: { label: 'Land hard', tunable: false, note: 'Unbounded (Infinity): the limit is off in this tuning' },
  LAND_DIP_MAX: { label: 'Land dip max', range: [0, 10] },
  LAND_SLOPE_BOOST: { label: 'Land slope boost', range: [0, 10] },
  MAX_SPEED: { label: 'Max speed', tunable: false, note: 'Unbounded (Infinity): the limit is off in this tuning' },
});

export const LANDING_META = defineMeta<typeof LANDING>('landing', {
  CLEAN_SLOPE: { label: 'Clean slope', range: [-0.2, -0.05] },
  CLEAN_MAX_IMPACT: { label: 'Clean max impact', range: [3, 12] },
  DIP_MIN_SLOPE: { label: 'Dip min slope', range: [-0.16, -0.04] },
  DIP_RANGE: { label: 'Dip range', range: [2, 8] },
});

export const EMBER_META = defineMeta<typeof EMBER>('ember', {
  LIFE: { label: 'Life', range: [7, 28] },
  FADING_AT: { label: 'Fading at', range: [1.5, 6] },
  PICKUP_RADIUS: { label: 'Pickup radius', range: [1.25, 5] },
  DRIFT_TOUCH: { label: 'Drift touch', range: [0.45, 1.8] },
  DRIFT_REACH_ABOVE: { label: 'Drift reach above', range: [0.6, 2.4] },
  DRIFT_REACH_BELOW: { label: 'Drift reach below', range: [1.5, 6] },
  DRIFT_FALL: { label: 'Drift fall', range: [0.4, 1.6] },
  DRIFT_START_HEIGHT: { label: 'Drift start height', range: [2.25, 9] },
  DRIFT_SMOLDER: { label: 'Drift smolder', range: [4.5, 18] },
  DRIFT_EVERY_MIN: { label: 'Drift every min', range: [3, 12] },
  DRIFT_EVERY_MAX: { label: 'Drift every max', range: [5, 20] },
  DRIFT_AHEAD_MIN: { label: 'Drift ahead min', range: [12.5, 50] },
  DRIFT_AHEAD_MAX: { label: 'Drift ahead max', range: [22.5, 90] },
  NO_EMBER_TOAST_EVERY: { label: 'No ember toast every', range: [1, 4] },
  REPICK_LOCK: { label: 'Repick lock', range: [0.75, 3] },
  MAX_DRIFTS: { label: 'Max drifts', kind: 'int', range: [0, 12], step: 1 },
});

export const EMBER_PICKUP_META = defineMeta<typeof EMBER_PICKUP>('emberPickup', {
  FOX_MOUTH_Y: { label: 'Fox mouth y', range: [0.225, 0.9] },
});
