import { defineMeta } from '../../meta';
import type { PARALLAX_2D, SMOKE_VEIL_2D, TERRAIN_VIEW_2D, REFUGE_KINDS_2D } from './scene';

export const PARALLAX_2D_META = defineMeta<typeof PARALLAX_2D>('parallax2d', {
  DEPTH: { label: 'Depth', range: [700, 2800] },
  'LAYERS.0.baseline': { label: 'Layers #1 baseline', range: [0.29, 1.16] },
  'LAYERS.0.amp': { label: 'Layers #1 amp', range: [35, 140] },
  'LAYERS.0.wavelength': { label: 'Layers #1 wavelength', range: [450, 1800] },
  'LAYERS.0.octaves': { label: 'Layers #1 octaves', range: [1.5, 6] },
  'LAYERS.0.gain': { label: 'Layers #1 gain', range: [0.225, 0.9] },
  'LAYERS.0.factor': { label: 'Layers #1 factor', range: [0.025, 0.1] },
  'LAYERS.0.reducedFactor': { label: 'Layers #1 reduced factor', range: [0.025, 0.1] },
  'LAYERS.1.baseline': { label: 'Layers #2 baseline', range: [0.32, 1.28] },
  'LAYERS.1.amp': { label: 'Layers #2 amp', range: [27.5, 110] },
  'LAYERS.1.wavelength': { label: 'Layers #2 wavelength', range: [300, 1200] },
  'LAYERS.1.octaves': { label: 'Layers #2 octaves', range: [1.5, 6] },
  'LAYERS.1.gain': { label: 'Layers #2 gain', range: [0.25, 1] },
  'LAYERS.1.factor': { label: 'Layers #2 factor', range: [0.075, 0.3] },
  'LAYERS.1.reducedFactor': { label: 'Layers #2 reduced factor', range: [0.075, 0.3] },
  'LAYERS.1.trees.gapMin': { label: 'Layers #2 trees gap min', range: [20, 80] },
  'LAYERS.1.trees.gapMax': { label: 'Layers #2 trees gap max', range: [45, 180] },
  'LAYERS.1.trees.hMin': { label: 'Layers #2 trees h min', range: [5, 20] },
  'LAYERS.1.trees.hMax': { label: 'Layers #2 trees h max', range: [9, 36] },
  'LAYERS.2.baseline': { label: 'Layers #3 baseline', range: [0.35, 1.4] },
  'LAYERS.2.amp': { label: 'Layers #3 amp', range: [15, 60] },
  'LAYERS.2.wavelength': { label: 'Layers #3 wavelength', range: [210, 840] },
  'LAYERS.2.octaves': { label: 'Layers #3 octaves', range: [1, 4] },
  'LAYERS.2.gain': { label: 'Layers #3 gain', range: [0.25, 1] },
  'LAYERS.2.factor': { label: 'Layers #3 factor', range: [0.15, 0.6] },
  'LAYERS.2.reducedFactor': { label: 'Layers #3 reduced factor', range: [0.15, 0.6] },
  'LAYERS.2.trees.gapMin': { label: 'Layers #3 trees gap min', range: [5, 20] },
  'LAYERS.2.trees.gapMax': { label: 'Layers #3 trees gap max', range: [11, 44] },
  'LAYERS.2.trees.hMin': { label: 'Layers #3 trees h min', range: [12, 48] },
  'LAYERS.2.trees.hMax': { label: 'Layers #3 trees h max', range: [24, 96] },
  'LAYERS.3.baseline': { label: 'Layers #4 baseline', range: [0.38, 1.52] },
  'LAYERS.3.amp': { label: 'Layers #4 amp', range: [9, 36] },
  'LAYERS.3.wavelength': { label: 'Layers #4 wavelength', range: [150, 600] },
  'LAYERS.3.octaves': { label: 'Layers #4 octaves', range: [1, 4] },
  'LAYERS.3.gain': { label: 'Layers #4 gain', range: [0.25, 1] },
  'LAYERS.3.factor': { label: 'Layers #4 factor', range: [0.25, 1] },
  'LAYERS.3.reducedFactor': { label: 'Layers #4 reduced factor', range: [0.15, 0.6] },
  'LAYERS.3.trees.gapMin': { label: 'Layers #4 trees gap min', range: [9, 36] },
  'LAYERS.3.trees.gapMax': { label: 'Layers #4 trees gap max', range: [20, 80] },
  'LAYERS.3.trees.hMin': { label: 'Layers #4 trees h min', range: [25, 100] },
  'LAYERS.3.trees.hMax': { label: 'Layers #4 trees h max', range: [55, 220] },
});

export const SMOKE_VEIL_2D_META = defineMeta<typeof SMOKE_VEIL_2D>('smokeVeil2d', {
  RAMP_M: { label: 'Ramp m', unit: 'm', range: [3, 12] },
  MAX_ALPHA: { label: 'Max alpha', range: [0, 1] },
});

export const TERRAIN_VIEW_2D_META = defineMeta<typeof TERRAIN_VIEW_2D>('terrainView2d', {
  TRAMPLE_FLAT: { label: 'Trample flat', range: [0.175, 0.7] },
  TRAMPLE_TINT: { label: 'Trample tint', range: [0.175, 0.7] },
  'TUFT_LEANS.0': { label: 'Tuft leans #1', range: [-0.54, -0.135] },
  'TUFT_LEANS.1': { label: 'Tuft leans #2', range: [-0.27, 0.27] },
  'TUFT_LEANS.2': { label: 'Tuft leans #3', range: [0.105, 0.42] },
  'TRAMPLE_LEANS.0': { label: 'Trample leans #1', range: [0.425, 1.7] },
  'TRAMPLE_LEANS.1': { label: 'Trample leans #2', range: [0.48, 1.92] },
  'TRAMPLE_LEANS.2': { label: 'Trample leans #3', range: [0.525, 2.1] },
});

export const REFUGE_KINDS_2D_META = defineMeta<typeof REFUGE_KINDS_2D>('refugeKinds2d', {
  ROCK_TOP: { label: 'Rock top', kind: 'color' },
  ROCK_LIP: { label: 'Rock lip', kind: 'color' },
  ROCK_SIDE: { label: 'Rock side', kind: 'color' },
  'ROCK_LICHEN.0': { label: 'Rock lichen #1', kind: 'color' },
  'ROCK_LICHEN.1': { label: 'Rock lichen #2', kind: 'color' },
  ROCK_TUFT: { label: 'Rock tuft', kind: 'color' },
  MEADOW_LINE: { label: 'Meadow line', kind: 'color' },
});
