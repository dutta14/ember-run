import { FOX } from '../../../config/rules/fox';
import { DIFFICULTY } from './definitions';
import type { Histogram } from './stats';
import { STAGE_COUNT, stageOfStep } from './stage';

/** One run's heat in one stage (PM criterion 20): pooled later, so sums and a histogram rather than a mean. */
export interface HeatStage {
  readonly sum: number;
  readonly steps: number;
  /** Steps at or above `FOX.HEAT_WARN`. */
  readonly warn: number;
  /** Steps per heat reading rounded to `HEAT_BIN` (bin = heat ÷ HEAT_BIN, rounded). */
  readonly hist: Histogram;
}

/** A reading's bin: heat rounded to `HEAT_BIN`, so a bin's value is exact to half a bin. */
export const heatBin = (heat: number): number => Math.round(heat / DIFFICULTY.HEAT_BIN);

export class HeatSampler {
  private readonly sums = new Array<number>(STAGE_COUNT).fill(0);
  private readonly steps = new Array<number>(STAGE_COUNT).fill(0);
  private readonly warns = new Array<number>(STAGE_COUNT).fill(0);
  private readonly hists = Array.from({ length: STAGE_COUNT }, () => new Map<number, number>());

  see(step: number, heat: number): void {
    const s = stageOfStep(step);
    this.sums[s] = (this.sums[s] ?? 0) + heat;
    this.steps[s] = (this.steps[s] ?? 0) + 1;
    if (heat >= FOX.HEAT_WARN) this.warns[s] = (this.warns[s] ?? 0) + 1;
    const h = this.hists[s];
    const b = heatBin(heat);
    h?.set(b, (h.get(b) ?? 0) + 1);
  }

  finish(): HeatStage[] {
    return Array.from({ length: STAGE_COUNT }, (_, s) => ({
      sum: this.sums[s] ?? 0,
      steps: this.steps[s] ?? 0,
      warn: this.warns[s] ?? 0,
      hist: [...(this.hists[s] ?? new Map<number, number>()).entries()].sort((a, b) => a[0] - b[0]),
    }));
  }
}
