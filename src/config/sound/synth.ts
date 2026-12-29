/** Synth voice building blocks: noise colours, crackle grains, envelope floors and the reverb's width (from `audio/synth.ts`, M9.97 completion pass). */

/** Inline values from `audio/synth.ts` (M9.97 completion pass). */
export const SYNTH = {
  fillBrown: {
    last: 0.98,
    last2: 0.02,
    last3: 3.5,
    normalizePeakDb: -3,
  },
  fillCrackle: {
    ampRangeA: -18,
    ampRangeB: -3,
    chanceP: 0.15,
    fRangeA: 180,
    fRangeB: 320,
    lenFloorX: 0.05,
    dExpX: 0.025,
    dExpX2: 3,
    lenRangeA: 0.002,
    lenRangeB: 0.014,
    d: 0.5,
    dExpX3: -4,
    normalizePeakDb: -6,
  },
  fdnReverb: {
    wet: 0.6,
    sides: [-0.8, 0.8] as const,
  },
};
