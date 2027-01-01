import { FIRE } from '../../../config/rules/fire';
import { DIFFICULTY } from './definitions';
import { quantile, sorted } from './stats';
import { STAGE_COUNT, stageOfStep, stepsAt } from './stage';

/** One run's fire readings in one stage (PM criteria 16–19). */
export interface FireStage {
  /** Spread speed: the summed Δ and the whole seconds counted; jump and no-fire seconds excluded and counted. */
  readonly spreadSum: number;
  readonly spreadSeconds: number;
  readonly jumpSeconds: number;
  readonly noFireSeconds: number;
  /** Net wild-head advance per second lived, and per metre the fox advanced; null (excluded) when not measurable. */
  readonly chaseSpeed: number | null;
  readonly chaseRatio: number | null;
  readonly spots: number;
  readonly rubberBands: number;
  /** Per-step gap, fox to wild head (m), over the steps it's defined; steps with no wild fire counted apart. */
  readonly gapMedian: number | null;
  readonly gapP10: number | null;
  readonly gapUndefinedSteps: number;
}

/** The run's spread speed in a stage, or null below `MIN_SPREAD_SECONDS` counted seconds. */
export const spreadOf = (f: FireStage): number | null =>
  f.spreadSeconds >= DIFFICULTY.MIN_SPREAD_SECONDS ? f.spreadSum / f.spreadSeconds : null;

interface Ends {
  first: number;
  firstFront: number;
  firstX: number;
  last: number;
  lastFront: number;
  lastX: number;
}

/**
 * Reads the wild head (`wildFrontX`) once per step. Second `k` is `[k, k+1)` s: it opens on the sample at step
 * `60k` and closes at step `60(k+1)`, so events on steps `60k+1 … 60(k+1)` fall in it. Second 0 has no opening
 * sample (the observer sees only post-step states), so it's never counted.
 */
export class FireSampler {
  private readonly perSecond = stepsAt(1);
  private secondStart = -Infinity;
  private hasStart = false;
  private jumped = false;
  private bands = 0;
  private readonly sums = new Array<number>(STAGE_COUNT).fill(0);
  private readonly seconds = new Array<number>(STAGE_COUNT).fill(0);
  private readonly jumps = new Array<number>(STAGE_COUNT).fill(0);
  private readonly noFire = new Array<number>(STAGE_COUNT).fill(0);
  private readonly spots = new Array<number>(STAGE_COUNT).fill(0);
  private readonly rubber = new Array<number>(STAGE_COUNT).fill(0);
  private readonly gaps: number[][] = Array.from({ length: STAGE_COUNT }, () => []);
  private readonly undefinedGaps = new Array<number>(STAGE_COUNT).fill(0);
  private readonly ends: (Ends | null)[] = new Array<Ends | null>(STAGE_COUNT).fill(null);

  /** `front` is `wildFrontX` (−Infinity with no wild fire); `spotFires` this step's `spotFire` events; `rubberBands` the director's running count. */
  see(step: number, front: number, foxX: number, spotFires: number, rubberBands: number): void {
    const stage = stageOfStep(step);
    const banded = rubberBands - this.bands;
    this.bands = rubberBands;
    this.spots[stage] = (this.spots[stage] ?? 0) + spotFires;
    this.rubber[stage] = (this.rubber[stage] ?? 0) + banded;
    if (spotFires > 0 || banded > 0) this.jumped = true;

    const lived = Number.isFinite(front);
    if (lived) this.gaps[stage]?.push(foxX - front);
    else this.undefinedGaps[stage] = (this.undefinedGaps[stage] ?? 0) + 1;

    const e = this.ends[stage];
    if (e) Object.assign(e, { last: step, lastFront: front, lastX: foxX });
    else this.ends[stage] = { first: step, firstFront: front, firstX: foxX, last: step, lastFront: front, lastX: foxX };

    if (step % this.perSecond !== 0) return;
    if (this.hasStart) this.closeSecond(stageOfStep(step - this.perSecond), this.secondStart, front);
    this.secondStart = front;
    this.hasStart = true;
    this.jumped = false;
  }

  finish(): FireStage[] {
    return Array.from({ length: STAGE_COUNT }, (_, s) => {
      const gaps = sorted(this.gaps[s] ?? []);
      const { speed, ratio } = chase(this.ends[s] ?? null);
      return {
        spreadSum: this.sums[s] ?? 0,
        spreadSeconds: this.seconds[s] ?? 0,
        jumpSeconds: this.jumps[s] ?? 0,
        noFireSeconds: this.noFire[s] ?? 0,
        chaseSpeed: speed,
        chaseRatio: ratio,
        spots: this.spots[s] ?? 0,
        rubberBands: this.rubber[s] ?? 0,
        gapMedian: quantile(gaps, DIFFICULTY.HALF_Q),
        gapP10: quantile(gaps, DIFFICULTY.LOW_Q),
        gapUndefinedSteps: this.undefinedGaps[s] ?? 0,
      };
    });
  }

  private closeSecond(stage: number, start: number, end: number): void {
    const bump = (xs: number[], by = 1): void => {
      xs[stage] = (xs[stage] ?? 0) + by;
    };
    if (!Number.isFinite(start) || !Number.isFinite(end)) return bump(this.noFire);
    const d = end - start;
    if (this.jumped || d > FIRE.ROS_CAP) return bump(this.jumps);
    bump(this.sums, d);
    bump(this.seconds);
  }
}

/** Chase speed and ratio from a stage's first and last lived steps (PM criterion 17; decision 29). */
function chase(e: Ends | null): { speed: number | null; ratio: number | null } {
  if (e === null) return { speed: null, ratio: null };
  const s = (e.last - e.first) / stepsAt(1);
  const fox = e.lastX - e.firstX;
  const ok = s >= DIFFICULTY.MIN_CHASE_S && fox > 0 && Number.isFinite(e.firstFront) && Number.isFinite(e.lastFront);
  if (!ok) return { speed: null, ratio: null };
  const fire = e.lastFront - e.firstFront;
  return { speed: fire / s, ratio: fire / fox };
}
