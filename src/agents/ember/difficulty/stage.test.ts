import { SIM } from '../../../config/rules/engine';
import { aliveAt, endStageOf, entered, stageOfStep, stepsAt } from './stage';
import { histogramQuantile, mergeHistograms, quantile, spread3 } from './stats';

describe('stages and survival (PM criteria 12–13)', () => {
  it('puts a step at exactly 60, 300 or 600 s in the later stage, and the one before in the earlier', () => {
    expect([0, stepsAt(60) - 1, stepsAt(60), stepsAt(300) - 1, stepsAt(300), stepsAt(600) - 1, stepsAt(600), stepsAt(900)].map(stageOfStep)).toEqual([
      0, 0, 1, 1, 2, 2, 3, 3,
    ]);
  });

  it('counts whole steps, so 60 s is step 3600 at the sim rate', () => {
    expect(stepsAt(60)).toBe(Math.round(60 / SIM.DT));
  });

  it('treats a heat death at exactly b as not alive at b, one step later as alive', () => {
    expect(aliveAt(stepsAt(300), 'heat', 300)).toBe(false);
    expect(aliveAt(stepsAt(300) + 1, 'heat', 300)).toBe(true);
  });

  it('counts a run that reached the cap as alive at the cap, and one that stopped early as not', () => {
    expect(aliveAt(stepsAt(900), 'cap', 900)).toBe(true);
    expect(aliveAt(stepsAt(900), 'other', 900)).toBe(false);
  });

  it('enters every run in the first stage, and a later stage only if alive at its start', () => {
    expect(entered(1, 'heat', 0)).toBe(true);
    expect(entered(stepsAt(60), 'heat', 1)).toBe(false);
    expect(entered(stepsAt(60) + 1, 'heat', 1)).toBe(true);
  });

  it('ends a run in the last stage it entered: a death on a boundary step stays in the earlier stage (decision 51)', () => {
    expect([stepsAt(60), stepsAt(60) + 1, stepsAt(300), stepsAt(600)].map((n) => endStageOf(n, 'heat'))).toEqual([0, 1, 1, 2]);
    expect(endStageOf(stepsAt(900), 'cap')).toBe(3);
  });
});

describe('stats', () => {
  it('interpolates quantiles between closest ranks (type 7), and gives null when empty', () => {
    expect(quantile([1, 2, 3, 4], 0.5)).toBe(2.5);
    expect(quantile([10, 20], 0.1)).toBe(11);
    expect(quantile([7], 0.9)).toBe(7);
    expect(quantile([], 0.5)).toBeNull();
  });

  it('sorts before taking the spread, and counts n', () => {
    expect(spread3([5, 1, 3])).toEqual({ median: 3, p10: 1.4, p90: 4.6, n: 3 });
    expect(spread3([])).toEqual({ median: null, p10: null, p90: null, n: 0 });
  });

  it('merges sparse histograms and takes the nearest-rank bin value', () => {
    const h = mergeHistograms([[[0, 8], [5, 1]], [[5, 1], [2, 0]]]);
    expect(h).toEqual([[0, 8], [2, 0], [5, 2]]);
    expect(histogramQuantile(h, 0.8, 0.001)).toBe(0);
    expect(histogramQuantile(h, 0.9, 0.001)).toBe(0.005);
    expect(histogramQuantile([], 0.9, 0.001)).toBeNull();
  });
});
