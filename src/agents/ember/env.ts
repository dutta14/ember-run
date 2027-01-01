import { SIM } from '../../config/rules/engine';
import { REFUGE_KINDS } from '../../config/rules/animals';
import { FOX } from '../../config/rules/fox';
import type { RabbitState, Species, WindTrend } from '../../sim/model';
import { totalScore } from '../../sim/scoring';
import type { GameEvent, Input, RefugeKind, RefugeStatus } from '../../sim/types';
import { windTrend } from '../../sim/weather';
import { World } from '../../sim/world';
import { readAction, type AgentEnv, type EmberStats, type StepResult } from '../contract';
import { bodyObs, frontObs, groundObs, inWindow, spanObs, type BodyObs, type GroundObs } from '../observation';
import { RefugeTally, type RefugeOutcomes } from './refugeTally';

/** 5 minutes. Ember Run has no natural end for a player who keeps ahead of the fire. */
export const EMBER_MAX_STEPS = 18_000;

type AnimalState = 'idle' | 'following' | 'sheltered';

/**
 * Sees the world after every step, with the events that step drained (M13 decision 4). It may only read: the run row
 * and the world must come out the same with or without it. `events` is reused by the next step.
 */
export type StepObserver = (world: World, events: readonly GameEvent[]) => void;

export type EmberEntity =
  | { readonly kind: 'animal'; readonly species: Species; readonly dx: number; readonly state: AnimalState }
  /** A drifting ember, falling or smouldering on the ground; `dy` is relative to the fox. */
  | { readonly kind: 'ember'; readonly dx: number; readonly dy: number; readonly landed: boolean }
  /** `shelterDx`/`shelterDxEnd` (rocks only): the crack mouth, where the line commits and shelters. */
  | {
      readonly kind: 'refuge';
      readonly refuge: RefugeKind;
      readonly dx: number;
      readonly dxEnd: number;
      readonly state: RefugeStatus;
      readonly shelterDx?: number;
      readonly shelterDxEnd?: number;
    };

export interface EmberObs {
  /** `ember`: one in the mouth. `owlets`: how many ride on the back. */
  readonly self: BodyObs & { readonly heat: number; readonly ember: boolean; readonly owlets: number };
  readonly ground: GroundObs;
  readonly front: number | null;
  /** The HUD's cue: 1–3 chevrons, and the shift it announces or shows. */
  readonly wind: { readonly band: 1 | 2 | 3; readonly trend: Pick<WindTrend, 'kind' | 'phase'> | null };
  readonly entities: readonly EmberEntity[];
}

/** How an animal reads on screen. Riders are counted in `self`; ones running or carried away are left out. */
const ANIMAL_STATE: Readonly<Record<RabbitState, AnimalState | null>> = {
  idle: 'idle',
  following: 'following',
  committed: 'following',
  sheltered: 'sheltered',
  banked: 'sheltered',
  carried: null,
  escaping: null,
  scattered: null,
  fled: null,
  fetched: null,
};

export class EmberEnv implements AgentEnv<EmberObs, Input> {
  readonly game = 'ember';
  readonly actionKeys = [
    'right', 'left', 'jumpHeld', 'jumpPressed', 'dashPressed', 'emberPressed',
  ] as const satisfies readonly (keyof Input)[];
  private world: World | null = null;
  private heatMax = 0;
  private stepsAbove = 0;
  private readonly tally = new RefugeTally();
  private readonly x1Of = (id: number): number => this.world?.refuges.get(id)?.def.x1 ?? Infinity;

  constructor(
    readonly maxSteps: number = EMBER_MAX_STEPS,
    private readonly onStep?: StepObserver,
  ) {}

  reset(seed: number): EmberObs {
    this.world = new World({ seed });
    this.heatMax = 0;
    this.stepsAbove = 0;
    this.tally.reset();
    return observe(this.world);
  }

  step(act: Partial<Input>): StepResult<EmberObs> {
    const w = this.running();
    if (this.isDone(w)) throw new Error('step after done: call reset first');
    const before = totalScore(w.score);
    w.step(readAction<Input>(this.actionKeys, act));
    const events = w.drainEvents();
    for (const e of events) this.tally.see(e, w.time, this.x1Of);
    this.heatMax = Math.max(this.heatMax, w.fox.heat);
    if (w.fox.heat >= FOX.HEAT_WARN) this.stepsAbove++;
    this.onStep?.(w, events);
    return { obs: observe(w), reward: totalScore(w.score) - before, done: this.isDone(w) };
  }

  stats(): EmberStats {
    const w = this.running();
    const s = w.runStats();
    return {
      steps: w.steps,
      cause: w.over ? 'heat' : 'maxSteps',
      score: s.score,
      distance: s.distance,
      saved: s.saved,
      ranOff: s.ranOff,
      refugesProtected: s.refugesProtected,
      heatMax: this.heatMax,
      heatAbove: this.stepsAbove * SIM.DT,
    };
  }

  /** Per-kind refuge outcomes so far (M9.98 decision 8); not part of the row, so batches stay byte for byte. */
  refugeOutcomes(crawlS: number): RefugeOutcomes {
    return this.tally.summary(this.running().fox.maxX, crawlS);
  }

  /**
   * PM criterion 15: canopy cells within `CLEAR_M` of a generated rock (apron included) that ever ignited, out of how
   * many were checked. The clear zone holds no canopy fuel, so `burnt` must stay 0.
   */
  rockClearCanopy(): { readonly checked: number; readonly burnt: number } {
    const w = this.running();
    const t = w.terrain;
    const clear = REFUGE_KINDS.rock.CLEAR_M;
    let checked = 0;
    let burnt = 0;
    for (const r of t.refuges) {
      if (r.kind !== 'rock') continue;
      for (let c = Math.floor(r.x0 - clear); c < Math.ceil(r.x1 + clear); c++) {
        if (!t.inRange(c) || c > w.fire.maxCol) continue;
        checked++;
        if ((w.fire.canopyIgnitedAt[t.idx(c)] ?? -1) >= 0) burnt++;
      }
    }
    return { checked, burnt };
  }

  private isDone(w: World): boolean {
    return w.over !== null || w.steps >= this.maxSteps;
  }

  private running(): World {
    if (this.world === null) throw new Error('call reset first');
    return this.world;
  }
}

/** The HUD's wind chevrons (`windChevrons` in ui/Hud.tsx; copied, since agents never import the UI). */
function windBand(wind: number): 1 | 2 | 3 {
  return wind < 2.5 ? 1 : wind < 4.5 ? 2 : 3;
}

function observe(w: World): EmberObs {
  const { x, y, heat } = w.fox;
  // The front's right edge, as the HUD measures it. Read from the fire, never the director's memory of it.
  const front = w.fire.front();
  const trend = windTrend(w.weather);
  return {
    self: { ...bodyObs(w.fox), heat, ember: w.embers.carried !== null, owlets: w.followers.carried.length },
    ground: groundObs(w.terrain, x, y),
    front: frontObs(front === null ? null : front + 1, x),
    wind: { band: windBand(w.wind), trend: trend && { kind: trend.kind, phase: trend.phase } },
    entities: entitiesOf(w, x, y),
  };
}

function entitiesOf(w: World, x: number, y: number): EmberEntity[] {
  const out: EmberEntity[] = [];
  for (const a of w.followers.rabbits) {
    const state = ANIMAL_STATE[a.state];
    if (state !== null && inWindow(a.x - x)) out.push({ kind: 'animal', species: a.kind, dx: a.x - x, state });
  }
  for (const d of w.embers.drifts) if (inWindow(d.x - x)) out.push({ kind: 'ember', dx: d.x - x, dy: d.y - y, landed: d.landed });
  for (const r of w.refuges) {
    const span = spanObs(r.def.x0, r.def.x1, x);
    if (!span) continue;
    const mouth = r.def.kind === 'rock' ? spanObs(r.def.shelter.x0, r.def.shelter.x1, x) : null;
    out.push(
      mouth
        ? { kind: 'refuge', refuge: r.def.kind, ...span, state: r.state, shelterDx: mouth.dx, shelterDxEnd: mouth.dxEnd }
        : { kind: 'refuge', refuge: r.def.kind, ...span, state: r.state },
    );
  }
  return out;
}
