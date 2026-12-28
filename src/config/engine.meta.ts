import { defineMeta } from './meta';
import type { SIM, LAYER, LAYERS, QUALITY, HIGH_RETINA_DPR } from './engine';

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

export const QUALITY_META = defineMeta<typeof QUALITY>('quality', {
  'high.lights': { label: 'High lights', kind: 'int', range: [0, 12], step: 1 },
  'high.dprDesktop': { label: 'High dpr desktop', range: [0.75, 3] },
  'high.dprPhone': { label: 'High dpr phone', range: [0.75, 3] },
  'high.flames': { label: 'High flames', range: [350, 1400] },
  'high.sparks': { label: 'High sparks', range: [200, 800] },
  'high.smoke': { label: 'High smoke', range: [80, 320] },
  'high.misc': { label: 'High misc', range: [40, 160] },
  'high.bloom': { label: 'High bloom', range: [0.25, 1] },
  'high.bloomThreshold': { label: 'High bloom threshold', range: [0.475, 1.9] },
  'high.bloomRadius': { label: 'High bloom radius', range: [0.225, 0.9] },
  'high.msaa': { label: 'High msaa', kind: 'int', range: [0, 8], step: 1 },
  'high.cardsPerCell.0': { label: 'High cards per cell #1', range: [1.5, 6] },
  'high.cardsPerCell.1': { label: 'High cards per cell #2', range: [1.5, 6] },
  'high.cardsPerCell.2': { label: 'High cards per cell #3', range: [3, 12] },
  'high.wallStep': { label: 'High wall step', range: [0.75, 3] },
  'high.tufts': { label: 'High tufts', kind: 'int', range: [0, 8], step: 1 },
  'medium.lights': { label: 'Medium lights', kind: 'int', range: [0, 8], step: 1 },
  'medium.dprDesktop': { label: 'Medium dpr desktop', range: [0.625, 2.5] },
  'medium.dprPhone': { label: 'Medium dpr phone', range: [0.625, 2.5] },
  'medium.flames': { label: 'Medium flames', range: [240, 960] },
  'medium.sparks': { label: 'Medium sparks', range: [130, 520] },
  'medium.smoke': { label: 'Medium smoke', range: [55, 220] },
  'medium.misc': { label: 'Medium misc', range: [30, 120] },
  'medium.bloom': { label: 'Medium bloom', range: [0.2, 0.8] },
  'medium.bloomThreshold': { label: 'Medium bloom threshold', range: [0.475, 1.9] },
  'medium.bloomRadius': { label: 'Medium bloom radius', range: [0.2, 0.8] },
  'medium.msaa': { label: 'Medium msaa', kind: 'int', range: [0, 4], step: 1 },
  'medium.cardsPerCell.0': { label: 'Medium cards per cell #1', range: [1, 4] },
  'medium.cardsPerCell.1': { label: 'Medium cards per cell #2', range: [1, 4] },
  'medium.cardsPerCell.2': { label: 'Medium cards per cell #3', range: [2, 8] },
  'medium.wallStep': { label: 'Medium wall step', range: [1, 4] },
  'medium.tufts': { label: 'Medium tufts', kind: 'int', range: [0, 6], step: 1 },
  'low.lights': { label: 'Low lights', kind: 'int', range: [0, 4], step: 1 },
  'low.dprDesktop': { label: 'Low dpr desktop', range: [0.5, 2] },
  'low.dprPhone': { label: 'Low dpr phone', range: [0.5, 2] },
  'low.flames': { label: 'Low flames', range: [150, 600] },
  'low.sparks': { label: 'Low sparks', range: [80, 320] },
  'low.smoke': { label: 'Low smoke', range: [35, 140] },
  'low.misc': { label: 'Low misc', range: [20, 80] },
  'low.bloom': { label: 'Low bloom', range: [0, 300] },
  'low.bloomThreshold': { label: 'Low bloom threshold', range: [0.5, 2] },
  'low.bloomRadius': { label: 'Low bloom radius', range: [0, 300] },
  'low.msaa': { label: 'Low msaa', kind: 'int', range: [0, 1], step: 1 },
  'low.cardsPerCell.0': { label: 'Low cards per cell #1', range: [0.5, 2] },
  'low.cardsPerCell.1': { label: 'Low cards per cell #2', range: [0.5, 2] },
  'low.cardsPerCell.2': { label: 'Low cards per cell #3', range: [1, 4] },
  'low.wallStep': { label: 'Low wall step', range: [1.5, 6] },
  'low.tufts': { label: 'Low tufts', kind: 'int', range: [0, 4], step: 1 },
  WINDOW_S: { label: 'Window s', unit: 's', range: [1, 4] },
  SETTLE_S: { label: 'Settle s', unit: 's', range: [1, 4] },
  DOWN_MS: { label: 'Down ms', unit: 'ms', range: [10, 40] },
  FALLBACK_MS: { label: 'Fallback ms', unit: 'ms', range: [12, 48] },
  FALLBACK_HOLD_S: { label: 'Fallback hold s', unit: 's', range: [2.5, 10] },
});

export const HIGH_RETINA_DPR_META = defineMeta<typeof HIGH_RETINA_DPR>('highRetinaDpr', {
  '': { label: 'High retina dpr', range: [0.625, 2.5] },
});
