import { SIM } from '../../../config/rules/engine';
import { FOX, EMBER } from '../../../config/rules/fox';
import type { RabbitState, Species } from '../../../sim/model';
import { canJoin, SPECIES, type Herd } from '../../../sim/species';
import type { RefugeKind, RefugeStatus } from '../../../sim/types';
import { OBS_WINDOW } from '../../observation';
import { DIFFICULTY, TOKENS, type Token } from './definitions';
import { STAGE_COUNT, stageOfStep } from './stage';

/** What the arrival rule reads from the world on one step (the recorder fills it; tests build it by hand). */
export interface ArrivalView {
  readonly step: number;
  readonly foxX: number;
  /** `fox.x − wildFrontX`, or null with no wild fire. */
  readonly gap: number | null;
  readonly refuges: Iterable<{ readonly def: { readonly id: number; readonly kind: RefugeKind; readonly x0: number }; readonly state: RefugeStatus }>;
  readonly herd: Herd & { readonly rabbits: readonly { readonly id: number; readonly kind: Species; readonly x: number; readonly state: RabbitState }[] };
  readonly drifts: readonly { readonly id: number; readonly x: number }[];
  /** An ember in the fox's mouth. */
  readonly carrying: boolean;
  /** This step's `owletCalling` events. */
  readonly owletCalls: readonly { readonly id: number }[];
}

export type ArrivalType = 'stream' | 'rock' | 'animal' | 'owlet' | 'ember';

/** One decision arriving (decision 12; PM criteria 22–24). `t` is sim time, `step × SIM.DT`, on every step (decision 35 as amended by decision 53). */
export interface Arrival {
  readonly step: number;
  readonly t: number;
  readonly type: ArrivalType;
  readonly id: number;
  readonly token: Token;
}

const TYPE_ORDER: readonly ArrivalType[] = ['stream', 'rock', 'animal', 'owlet', 'ember'];
/** Same-step order: type, then id (PM criterion 27). */
const byOrder = (a: Arrival, b: Arrival): number => a.step - b.step || TYPE_ORDER.indexOf(a.type) - TYPE_ORDER.indexOf(b.type) || a.id - b.id;

const tokenOf = (kind: 'stream' | 'rock', worth: boolean, pressed: boolean): Token =>
  TOKENS.find((t) => t === `${kind}${worth ? '+worth' : ''}${pressed ? '+pressed' : ''}`) ?? kind;

/** How far a drift can be carried before it expires, at cruise (decision 28: 119 m today). */
export const emberReach = (): number => EMBER.LIFE * FOX.RUN_SPEED;

const isTerrain = (kind: RefugeKind): kind is 'stream' | 'rock' => kind === 'stream' || kind === 'rock';

/**
 * Finds the decisions each step offers. Entities are considered once per id, on their first step inside
 * `(fox.x, fox.x + OBS_WINDOW.AHEAD]`; an animal or drift that fails its filter then is never retried.
 */
export class ArrivalSampler {
  private readonly seen = { refuge: new Set<number>(), animal: new Set<number>(), drift: new Set<number>() };
  private readonly out: Arrival[] = [];

  see(v: ArrivalView): void {
    const t = v.step * SIM.DT;
    const inView = (x: number): boolean => x > v.foxX && x <= v.foxX + OBS_WINDOW.AHEAD;
    const add = (type: ArrivalType, id: number, token: Token): void => {
      this.out.push({ step: v.step, t, type, id, token });
    };

    let inLine = 0;
    for (const a of v.herd.rabbits) if (a.state === 'following') inLine++;
    const worth = inLine + (v.carrying ? 1 : 0) >= DIFFICULTY.WORTH_K;
    for (const r of v.refuges) {
      const { id, kind, x0 } = r.def;
      if (!isTerrain(kind) || this.seen.refuge.has(id) || !inView(x0)) continue;
      this.seen.refuge.add(id);
      const pressed = v.gap !== null && v.gap < x0 - v.foxX;
      add(kind, id, tokenOf(kind, worth, pressed));
    }
    for (const a of v.herd.rabbits) {
      if (SPECIES[a.kind].carried || this.seen.animal.has(a.id) || !inView(a.x)) continue;
      this.seen.animal.add(a.id);
      if (a.state === 'idle' && canJoin(v.herd, a.kind) === 'ok') add('animal', a.id, 'animal');
    }
    for (const o of v.owletCalls) add('owlet', o.id, 'owlet');
    for (const d of v.drifts) {
      if (this.seen.drift.has(d.id) || !inView(d.x)) continue;
      this.seen.drift.add(d.id);
      if (!v.carrying && inReach(v, d.x)) add('ember', d.id, 'ember');
    }
  }

  /** Every arrival so far, in time then same-step order. */
  arrivals(): Arrival[] {
    return [...this.out].sort(byOrder);
  }
}

/** An idle terrain refuge starts within carrying reach ahead of the drift (decision 28). */
function inReach(v: ArrivalView, x: number): boolean {
  for (const r of v.refuges) {
    const d = r.def.x0 - x;
    if (isTerrain(r.def.kind) && r.state === 'idle' && d >= 0 && d <= emberReach()) return true;
  }
  return false;
}

/** Per-stage decision counts and gaps (PM criterion 25; decision 33). */
export interface DecisionStages {
  readonly arrivals: number[];
  /** Gaps (s) between consecutive decision moments, each in the stage of its later moment. */
  readonly gaps: number[][];
  /** From the last moment to the run's end (s), or null with no arrivals. */
  readonly quietTail: number | null;
}

export function decisionStages(arrivals: readonly Arrival[], endT: number): DecisionStages {
  const counts = new Array<number>(STAGE_COUNT).fill(0);
  const gaps: number[][] = Array.from({ length: STAGE_COUNT }, () => []);
  let last: Arrival | null = null;
  for (const a of arrivals) {
    const s = stageOfStep(a.step);
    counts[s] = (counts[s] ?? 0) + 1;
    if (last !== null && a.step !== last.step) gaps[s]?.push(a.t - last.t);
    last = a;
  }
  return { arrivals: counts, gaps, quietTail: last === null ? null : endT - last.t };
}

/** First arrival times (s) in the first stage (PM criterion 26); null when none arrives there. */
export interface Firsts {
  readonly animal: number | null;
  readonly ember: number | null;
  readonly refuge: number | null;
}

export function firstArrivals(arrivals: readonly Arrival[]): Firsts {
  const first = (ok: (a: Arrival) => boolean): number | null =>
    arrivals.find((a) => stageOfStep(a.step) === 0 && ok(a))?.t ?? null;
  return {
    animal: first((a) => a.type === 'animal'),
    ember: first((a) => a.type === 'ember'),
    refuge: first((a) => a.type === 'stream' || a.type === 'rock'),
  };
}

/** The variety sequence's first-6 prefix (PM criterion 27): tokens arriving before the window's end, in order. */
export const varietyPrefix = (arrivals: readonly Arrival[]): Token[] =>
  arrivals.filter((a) => a.t < DIFFICULTY.VARIETY_WINDOW_S).slice(0, DIFFICULTY.VARIETY_PREFIX).map((a) => a.token);
