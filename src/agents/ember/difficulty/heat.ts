import { SIM } from '../../../config/rules/engine';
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

/** Running sums and histogram for one group of readings. */
class HeatTally {
  sum = 0;
  steps = 0;
  warn = 0;
  private readonly bins = new Map<number, number>();

  add(heat: number): void {
    this.sum += heat;
    this.steps++;
    if (heat >= FOX.HEAT_WARN) this.warn++;
    const b = heatBin(heat);
    this.bins.set(b, (this.bins.get(b) ?? 0) + 1);
  }

  finish(): HeatStage {
    return { sum: this.sum, steps: this.steps, warn: this.warn, hist: [...this.bins.entries()].sort((a, b) => a[0] - b[0]) };
  }
}

export class HeatSampler {
  private readonly tallies = Array.from({ length: STAGE_COUNT }, () => new HeatTally());

  see(step: number, heat: number): void {
    this.tallies[stageOfStep(step)]?.add(heat);
  }

  finish(): HeatStage[] {
    return this.tallies.map((t) => t.finish());
  }
}

/** A heat death's last `END_HEAT_S` (decision 46b), pooled later like stage heat, and its warning time. */
export interface EndHeat extends HeatStage {
  /**
   * Seconds from the first step of the last unbroken stretch at or above `FOX.HEAT_WARN` to the run's last step: how
   * long the warning showed before the end. 0 when the last step was below it. Not limited to the window.
   */
  readonly warnS: number;
}

/** Steps in the end-of-run window. */
export const END_HEAT_STEPS = Math.round(DIFFICULTY.END_HEAT_S / SIM.DT);

/** Keeps only the last `END_HEAT_STEPS` readings (a ring) and when the heat last crossed up to the warning. */
export class EndHeatSampler {
  private readonly ring = new Float64Array(END_HEAT_STEPS);
  private seen = 0;
  private lastStep = 0;
  private warnFrom: number | null = null;

  see(step: number, heat: number): void {
    this.ring[this.seen % END_HEAT_STEPS] = heat;
    this.seen++;
    this.lastStep = step;
    if (heat < FOX.HEAT_WARN) this.warnFrom = null;
    else this.warnFrom ??= step;
  }

  /** The window's readings and the warning time, or null before any step. */
  finish(): EndHeat | null {
    if (this.seen === 0) return null;
    const t = new HeatTally();
    const kept = Math.min(this.seen, END_HEAT_STEPS);
    for (let i = this.seen - kept; i < this.seen; i++) t.add(this.ring[i % END_HEAT_STEPS] ?? 0);
    return { ...t.finish(), warnS: this.warnFrom === null ? 0 : (this.lastStep - this.warnFrom) * SIM.DT };
  }
}
