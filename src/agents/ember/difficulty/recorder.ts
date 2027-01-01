import { SIM } from '../../../config/rules/engine';
import { wildFrontX } from '../../../sim/burnKind';
import type { GameEvent } from '../../../sim/types';
import type { World } from '../../../sim/world';
import type { Token } from './definitions';
import { ArrivalSampler, decisionStages, firstArrivals, varietyPrefix, type Arrival, type Firsts } from './decisions';
import { FireSampler, type FireStage } from './fire';
import { EndHeatSampler, HeatSampler, type EndHeat, type HeatStage } from './heat';
import { terrainSpans, type RefugeSpan } from './spacing';
import { STAGE_COUNT, stageOfStep, type EndCause } from './stage';

/** One run's readings in one stage; the summary pools or takes medians over the stage's entrants. */
export interface StageRecord {
  /** Steps lived in the stage. */
  readonly steps: number;
  /** `fox.x` on the stage's first lived step, and the furthest x by its last (null if never lived in). */
  readonly entryX: number | null;
  readonly reach: number | null;
  readonly fire: FireStage;
  readonly heat: HeatStage;
  readonly arrivals: number;
  readonly gaps: readonly number[];
}

/** What one observed run yields (no seed, policy or build: `sweep.ts` adds those). */
export interface RunMeasure {
  readonly endSteps: number;
  readonly endS: number;
  readonly cause: EndCause;
  readonly maxX: number;
  readonly stages: readonly StageRecord[];
  readonly arrivals: readonly Arrival[];
  readonly prefix: readonly Token[];
  readonly firsts: Firsts;
  readonly quietTail: number | null;
  /** The stage the run ended in, where its quiet tail and end-of-run heat are reported. */
  readonly endStage: number;
  /** Heat over the last `END_HEAT_S` and the warning time, for a run that ends in heat only (decision 46b). */
  readonly endHeat: EndHeat | null;
  /** Terrain refuges generated up to the furthest x this run reached. */
  readonly refuges: readonly RefugeSpan[];
}

/**
 * Reads a world after every step, through `EmberEnv`'s observer (decision 4), and never writes to it. Feed `see` the
 * world and the step's drained events, then call `finish` once the run is done.
 */
export class DifficultyRecorder {
  private readonly fire = new FireSampler();
  private readonly heat = new HeatSampler();
  private readonly endHeat = new EndHeatSampler();
  private readonly decisions = new ArrivalSampler();
  private readonly steps = new Array<number>(STAGE_COUNT).fill(0);
  private readonly entry = new Array<number | null>(STAGE_COUNT).fill(null);
  private readonly reach = new Array<number | null>(STAGE_COUNT).fill(null);
  private maxX = -Infinity;
  private world: World | null = null;

  see(w: World, events: readonly GameEvent[]): void {
    this.world = w;
    const step = w.steps;
    const s = stageOfStep(step);
    const x = w.fox.x;
    const front = wildFrontX(w.fire);
    let spots = 0;
    const owletCalls: { id: number }[] = [];
    for (const e of events) {
      if (e.type === 'spotFire') spots++;
      else if (e.type === 'owletCalling') owletCalls.push({ id: e.id });
    }
    this.maxX = Math.max(this.maxX, x);
    this.steps[s] = (this.steps[s] ?? 0) + 1;
    this.entry[s] ??= x;
    this.reach[s] = this.maxX;

    this.fire.see(step, front, x, spots, w.director.rubberBands);
    this.heat.see(step, w.fox.heat);
    this.endHeat.see(step, w.fox.heat);
    this.decisions.see(
      {
        step,
        foxX: x,
        gap: Number.isFinite(front) ? x - front : null,
        refuges: w.refuges,
        herd: w.followers,
        drifts: w.embers.drifts,
        carrying: w.embers.carried !== null,
        owletCalls,
      },
      step * SIM.DT,
    );
  }

  /** `cap`: the env's step cap, to tell a capped run from one that stopped for another reason. */
  finish(cap: number): RunMeasure {
    const w = this.world;
    if (w === null) throw new Error('finish before any step');
    const endSteps = w.steps;
    const endS = endSteps * SIM.DT;
    const cause: EndCause = w.over !== null ? 'heat' : endSteps >= cap ? 'cap' : 'other';
    const fire = this.fire.finish();
    const heat = this.heat.finish();
    const arrivals = this.decisions.arrivals();
    const d = decisionStages(arrivals, endS);
    const stages = Array.from({ length: STAGE_COUNT }, (_, s): StageRecord => ({
      steps: this.steps[s] ?? 0,
      entryX: this.entry[s] ?? null,
      reach: this.reach[s] ?? null,
      fire: fire[s] as FireStage,
      heat: heat[s] as HeatStage,
      arrivals: d.arrivals[s] ?? 0,
      gaps: d.gaps[s] ?? [],
    }));
    return {
      endSteps,
      endS,
      cause,
      maxX: this.maxX,
      stages,
      arrivals,
      prefix: varietyPrefix(arrivals),
      firsts: firstArrivals(arrivals),
      quietTail: d.quietTail,
      endStage: stageOfStep(endSteps),
      endHeat: cause === 'heat' ? this.endHeat.finish() : null,
      refuges: terrainSpans(w.terrain.refuges, this.maxX),
    };
  }
}
