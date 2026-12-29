import { defineMeta } from '../meta';
import type { SYNTH } from './synth';

export const SYNTH_META = defineMeta<typeof SYNTH>('synth', {
  'fillBrown.last': { label: 'Fill brown last', range: [0.49, 1.96] },
  'fillBrown.last2': { label: 'Fill brown last2', range: [0.01, 0.04] },
  'fillBrown.last3': { label: 'Fill brown last3', range: [1.75, 7] },
  'fillBrown.normalizePeakDb': { label: 'Fill brown normalize peak db', unit: 'dB', range: [-6, -1.5] },
  'fillCrackle.ampRangeA': { label: 'Fill crackle amp range a', range: [-36, -9] },
  'fillCrackle.ampRangeB': { label: 'Fill crackle amp range b', range: [-6, -1.5] },
  'fillCrackle.chanceP': { label: 'Fill crackle chance p', range: [0.075, 0.3] },
  'fillCrackle.fRangeA': { label: 'Fill crackle f range a', range: [90, 360] },
  'fillCrackle.fRangeB': { label: 'Fill crackle f range b', range: [160, 640] },
  'fillCrackle.lenFloorX': { label: 'Fill crackle len floor x', range: [0.025, 0.1] },
  'fillCrackle.dExpX': { label: 'Fill crackle d exp x', range: [0.0125, 0.05] },
  'fillCrackle.dExpX2': { label: 'Fill crackle d exp x2', range: [1.5, 6] },
  'fillCrackle.lenRangeA': { label: 'Fill crackle len range a', range: [0.001, 0.004] },
  'fillCrackle.lenRangeB': { label: 'Fill crackle len range b', range: [0.007, 0.028] },
  'fillCrackle.d': { label: 'Fill crackle d', range: [0.25, 1] },
  'fillCrackle.dExpX3': { label: 'Fill crackle d exp x3', range: [-8, -2] },
  'fillCrackle.normalizePeakDb': { label: 'Fill crackle normalize peak db', unit: 'dB', range: [-12, -3] },
  'fdnReverb.wet': { label: 'Fdn reverb wet', range: [0.3, 1.2] },
  'fdnReverb.sides.0': { label: 'Fdn reverb sides #1', range: [-1.6, -0.4] },
  'fdnReverb.sides.1': { label: 'Fdn reverb sides #2', range: [0.4, 1.6] },
});
