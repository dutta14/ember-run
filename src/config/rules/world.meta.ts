import { defineMeta } from '../meta';
import type { WORLD, TERRAIN, SCORE, LEVEL_1_OBJECTIVES, DEER } from './world';

export const WORLD_META = defineMeta<typeof WORLD>('world', {
  MIN_X: { label: 'Min x', range: [-120, -30] },
  FOX_START_X: { label: 'Fox start x', range: [10, 40] },
  GENERATE_AHEAD: { label: 'Generate ahead', range: [70, 280] },
  ACTIVE_BEHIND: { label: 'Active behind', range: [60, 240] },
  ACTIVE_AHEAD: { label: 'Active ahead', range: [45, 180] },
  ACTIVE_FRONT_MARGIN: { label: 'Active front margin', range: [15, 60] },
  ACTIVE_REFUGE_MARGIN: { label: 'Active refuge margin', range: [20, 80] },
  START_FIRE_FROM: { label: 'Start fire from', range: [-40, -10] },
  START_FIRE_TO: { label: 'Start fire to', range: [-10, -2.5] },
});

export const TERRAIN_META = defineMeta<typeof TERRAIN>('terrain', {
  CHUNK: { label: 'Chunk', kind: 'int', range: [0, 512], step: 1 },
  FLAT_END: { label: 'Flat end', range: [20, 80] },
  FLAT_BLEND: { label: 'Flat blend', range: [20, 80] },
  FIRST_STREAM_X: { label: 'First stream x', range: [90, 360] },
  STREAM_DIP: { label: 'Stream dip', range: [0.6, 2.4] },
  WATER_DEPTH: { label: 'Water depth', range: [0.275, 1.1] },
  BANK_ZONE: { label: 'Bank zone', range: [6, 24] },
  RIPARIAN_ZONE: { label: 'Riparian zone', range: [1.5, 6] },
  FIRST_RABBIT_X: { label: 'First rabbit x', range: [35, 140] },
  START_STAND_TO: { label: 'Start stand to', range: [0, 256] },
});

export const SCORE_META = defineMeta<typeof SCORE>('score', {
  RABBIT_BASE: { label: 'Rabbit base', range: [50, 200] },
  RABBIT_PER_M: { label: 'Rabbit per m', unit: 'per m', tunable: false, note: 'Computed: 1 / 1000' },
  PROTECTED_BONUS: { label: 'Protected bonus', range: [125, 500] },
  CLOSE_CALL: { label: 'Close call', range: [25, 100] },
});

export const LEVEL_1_OBJECTIVES_META = defineMeta<typeof LEVEL_1_OBJECTIVES>('level1Objectives', {
  '0.target': { label: '#1 target', range: [1.5, 6] },
  '1.target': { label: '#2 target', range: [0.5, 2] },
  '2.target': { label: '#3 target', range: [400, 1600] },
});

export const DEER_META = defineMeta<typeof DEER>('deer', {
  FIRST_X: { label: 'First x', tunable: false, note: 'Computed: WORLD.FOX_START_X + 400' },
  GAP_MIN: { label: 'Gap min', range: [140, 560] },
  GAP_MAX: { label: 'Gap max', range: [210, 840] },
});
