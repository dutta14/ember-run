import { defineMeta } from '../meta';
import type { HAPTICS } from './haptics';

export const HAPTICS_META = defineMeta<typeof HAPTICS>('haptics', {
  'LAND_HARD.0': { label: 'Land hard #1', range: [7, 28] },
  'DASH.0': { label: 'Dash #1', range: [4, 16] },
  'DASH.1': { label: 'Dash #2', range: [15, 60] },
  'DASH.2': { label: 'Dash #3', range: [6, 24] },
  'EMBER.0': { label: 'Ember #1', range: [3, 12] },
  'EMBER.1': { label: 'Ember #2', range: [20, 80] },
  'EMBER.2': { label: 'Ember #3', range: [3, 12] },
  'BANKED.0': { label: 'Banked #1', range: [5, 20] },
  'BANKED.1': { label: 'Banked #2', range: [50, 200] },
  'BANKED.2': { label: 'Banked #3', range: [5, 20] },
  'BANKED.3': { label: 'Banked #4', range: [50, 200] },
  'BANKED.4': { label: 'Banked #5', range: [5, 20] },
  'BANKED.5': { label: 'Banked #6', range: [50, 200] },
  'BANKED.6': { label: 'Banked #7', range: [12, 48] },
  'RUN_OVER.0': { label: 'Run over #1', range: [10, 40] },
  'RUN_OVER.1': { label: 'Run over #2', range: [70, 280] },
  'RUN_OVER.2': { label: 'Run over #3', range: [20, 80] },
  'SAMPLE.0': { label: 'Sample #1', range: [5, 20] },
  MIN_GAP_MS: { label: 'Min gap ms', unit: 'ms', range: [75, 300] },
});
