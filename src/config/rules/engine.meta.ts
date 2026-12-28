import { defineMeta } from '../meta';
import type { SIM, LAYER, LAYERS } from './engine';

export const SIM_META = defineMeta<typeof SIM>('sim', {
  DT: { label: 'Sim step', tunable: false, note: 'The fixed sim step, shared by the sim, the loop and the renderers' },
  MAX_STEPS_PER_FRAME: { label: 'Max steps per frame', kind: 'int', tunable: false, note: 'Loop machinery, not a feel value' },
  CATCHUP_MAX_STEPS_PER_FRAME: { label: 'Catchup max steps per frame', kind: 'int', tunable: false, note: 'E2E catch-up machinery (debug only)' },
  CATCHUP_MAX_FRAME_S: { label: 'Catchup max frame s', unit: 's', tunable: false, note: 'E2E catch-up machinery (debug only)' },
});

export const LAYER_META = defineMeta<typeof LAYER>('layer', {
  GROUND: { label: 'Ground', tunable: false, note: 'Fuel layer indices into the sim arrays: an implementation constant' },
  SHRUB: { label: 'Shrub', tunable: false, note: 'Fuel layer indices into the sim arrays: an implementation constant' },
  CANOPY: { label: 'Canopy', tunable: false, note: 'Fuel layer indices into the sim arrays: an implementation constant' },
});

export const LAYERS_META = defineMeta<typeof LAYERS>('layers', {
  '': { label: 'Layers', tunable: false, note: 'Fuel layer count, the size of the sim arrays: an implementation constant' },
});
