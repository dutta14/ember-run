import { OWLET } from '../config/rules/animals';
import { HINT_TIMING, UI, REFUGE_HINTS_UI } from '../config/ui/hud';
import { summarize, type FollowerSummary } from '../sim/followers';
import { SPECIES, SPECIES_ORDER, type Species, type SpeciesRules } from '../sim/species';
import { t, type TextKey } from '../copy';
import type { RefugeKind, Snapshot } from '../sim/types';
import { windTrend, type WindPhase } from '../sim/weather';
import type { World } from '../sim/world';
import type { InputMode } from './input';

/** Per-frame facts the hint system reacts to (computed by the loop from the world). */
export interface HintContext {
  runTime: number;
  mode: InputMode;
  jumped: boolean;
  dashed: boolean;
  following: number;
  /** Distance to the nearest idle rabbit ahead (m), or null. */
  idleRabbitAhead: number | null;
  driftAhead: number | null;
  carrying: boolean;
  refugeAhead: number | null;
  /** M4: the kind of `refugeAhead` (PM §4.1). */
  refugeAheadKind: RefugeKind | null;
  sheltering: boolean;
  /** M4: the kind of the refuge animals are sheltering in, or null. */
  shelteringKind: RefugeKind | null;
  /** M4 A8: the kind of a runtime refuge (burnt meadow) that qualified and is still idle, or null. */
  readyKind: RefugeKind | null;
  followerInDanger: boolean;
  /** A refuge has banked this run (D7c: then say the fire keeps going). */
  bankedThisRun: boolean;
  /** M4 A10: the phase of the coming or current wind shift, or null. */
  windPhase: WindPhase | null;
  /** M4 T1: distance back to the nearest idle `calls` animal behind the fox, or null. */
  callerBehind: number | null;
  /** M4 T1: animals on the fox's back. */
  carried: number;
  /** M4 T1: some `carried` species is still under its max. */
  carryRoom: boolean;
  /** M4 T1: distance to the nearest idle trampling animal, or null. */
  tramplerNear: number | null;
  /** M4 T1: seconds since the first trampling animal joined this run, or null. */
  tramplerFollowingS: number | null;
  /** M4 T1: a parent has fetched a calling animal this run. */
  parentFetched: boolean;
}

/** M4 T1: the species facts hints need, from the follower summary and the species table flags (no kind literals). */
/** The nearest idle calling animal behind the fox (its species and distance in m), or null. */
export function nearestCaller(s: FollowerSummary): { species: Species; dist: number } | null {
  let best: { species: Species; dist: number } | null = null;
  for (const k of SPECIES_ORDER) {
    const d = s.nearestIdle[k];
    if (d === null || d >= 0 || !SPECIES[k].calls) continue;
    if (best === null || -d < best.dist) best = { species: k, dist: -d };
  }
  return best;
}

export function speciesHintFacts(s: FollowerSummary): Pick<HintContext, 'callerBehind' | 'carried' | 'carryRoom' | 'tramplerNear'> {
  const nearest = (pick: (r: SpeciesRules) => boolean): number | null => {
    let best: number | null = null;
    for (const k of SPECIES_ORDER) {
      const d = s.nearestIdle[k];
      if (d === null || !pick(SPECIES[k])) continue;
      if (best === null || Math.abs(d) < best) best = Math.abs(d);
    }
    return best;
  };
  let carried = 0;
  let carryRoom = false;
  for (const k of SPECIES_ORDER) {
    const r: SpeciesRules = SPECIES[k];
    carried += s.carried[k];
    if (r.carried && s.carried[k] < r.max) carryRoom = true;
  }
  return { callerBehind: nearestCaller(s)?.dist ?? null, carried, carryRoom, tramplerNear: nearest((r) => r.trample !== null) };
}

interface HintDef {
  id: string;
  key: TextKey | ((m: InputMode) => TextKey);
  when: (c: HintContext) => boolean;
  done?: (c: HintContext) => boolean;
}

const byMode =
  (kbd: TextKey, touch: TextKey) =>
  (m: InputMode): TextKey =>
    m === 'touch' ? touch : kbd;

/** M4 A5–A8: per-kind refuge hints (copy.md §4–5). The only place hints differ by refuge kind. */
interface RefugeHintRow {
  /** Shown once as this kind comes within `within` m ahead (id `id`). */
  ahead: { readonly id: string; readonly key: TextKey; readonly within: number } | null;
  /** Shown once when this kind first qualifies (runtime refuges). */
  ready: { readonly id: string; readonly key: HintDef['key'] } | null;
  /** Shown once while animals first shelter in this kind. */
  sheltering: { readonly id: string; readonly key: TextKey } | null;
}

export const REFUGE_HINTS: Readonly<Record<RefugeKind, RefugeHintRow>> = {
  stream: { ahead: null, ready: null, sheltering: null },
  rock: {
    ahead: {
      id: 'rockCrack',
      key: 'hint.rockAhead',
      get within(): number {
        return REFUGE_HINTS_UI.rock.ahead.within;
      },
    },
    ready: null, sheltering: { id: 'rockShelter', key: 'hint.rockShelter' },
  },
  meadow: { ahead: null, ready: { id: 'meadow', key: byMode('hint.meadowShelter.kbd', 'hint.meadowShelter.touch') }, sheltering: null },
};

const REFUGE_HINT_KINDS = Object.keys(REFUGE_HINTS) as readonly RefugeKind[];

function readyHints(): HintDef[] {
  return REFUGE_HINT_KINDS.flatMap((k) => {
    const h = REFUGE_HINTS[k].ready;
    return h ? [{ id: h.id, key: h.key, when: (c: HintContext) => c.readyKind === k && !c.sheltering, done: (c: HintContext) => c.shelteringKind === k }] : [];
  });
}

function shelteringHints(): HintDef[] {
  return REFUGE_HINT_KINDS.flatMap((k) => {
    const h = REFUGE_HINTS[k].sheltering;
    return h ? [{ id: h.id, key: h.key, when: (c: HintContext) => c.shelteringKind === k }] : [];
  });
}

function aheadHints(): HintDef[] {
  return REFUGE_HINT_KINDS.flatMap((k) => {
    const h = REFUGE_HINTS[k].ahead;
    return h
      ? [{ id: h.id, key: h.key, when: (c: HintContext) => c.refugeAheadKind === k && c.refugeAhead !== null && c.refugeAhead <= h.within, done: (c: HintContext) => c.shelteringKind === k }]
      : [];
  });
}

/** In priority order: earlier entries win when several are eligible. */
const HINTS: readonly HintDef[] = [
  { id: 'followersDanger', key: 'hint.followersDanger', when: (c) => c.followerInDanger && c.following > 0 },
  { id: 'windShift', key: 'hint.wind', when: (c) => c.windPhase === 'warning', done: (c) => c.windPhase !== 'warning' },
  { id: 'jump', key: byMode('hint.jump.kbd', 'hint.jump.touch'), when: (c) => c.runTime >= 0.6, done: (c) => c.jumped },
  {
    id: 'dash',
    key: byMode('hint.dash.kbd', 'hint.dash.touch'),
    when: (c) => c.runTime >= UI.DASH_HINT_DELAY_S + 0.6,
    done: (c) => c.dashed,
  },
  {
    id: 'recruit',
    key: 'hint.recruit',
    when: (c) => c.idleRabbitAhead !== null && c.idleRabbitAhead <= 15,
    done: (c) => c.following > 0,
  },
  ...readyHints(),
  {
    id: 'shelter',
    key: 'hint.shelter',
    when: (c) => c.following > 0 && c.refugeAhead !== null && c.refugeAhead <= 22,
    done: (c) => c.sheltering,
  },
  ...shelteringHints(),
  { id: 'waitPass', key: 'hint.waitPass', when: (c) => c.sheltering },
  {
    id: 'emberNearWater',
    key: 'hint.emberNearWater',
    when: (c) => c.carrying && c.refugeAhead !== null && c.refugeAhead < 12,
    done: (c) => !c.carrying,
  },
  {
    id: 'backburn',
    key: byMode('hint.backburn.kbd', 'hint.backburn.touch'),
    when: (c) => c.carrying && c.refugeAhead !== null && c.refugeAhead >= 15 && c.refugeAhead <= 40,
    done: (c) => !c.carrying,
  },
  { id: 'emberDrift', key: 'hint.emberDrift', when: (c) => c.driftAhead !== null && c.driftAhead <= 30 && !c.carrying },
  // M4 T1 (copy.md §followers): one hint per new animal.
  {
    id: 'owlet',
    key: byMode('hint.owlet.kbd', 'hint.owlet.touch'),
    when: (c) => c.callerBehind !== null && c.callerBehind <= OWLET.ANNOUNCE_WITHIN && c.carryRoom,
    done: (c) => c.carried > 0,
  },
  { id: 'owletLoad', key: 'hint.owletLoad', when: (c) => c.carried > 0 },
  { id: 'owletSwoop', key: 'hint.owletSwoop', when: (c) => c.parentFetched },
  { id: 'deer', key: 'hint.deer', when: (c) => c.tramplerNear !== null && c.tramplerNear <= HINT_TIMING.HINT_DEER_NEAR_M },
  { id: 'trample', key: 'hint.trample', when: (c) => c.tramplerFollowingS !== null && c.tramplerFollowingS >= HINT_TIMING.HINT_TRAMPLE_AFTER_S },
  { id: 'fireEndless', key: 'hint.fireEndless', when: (c) => c.bankedThisRun && !c.sheltering },
  ...aheadHints(),
  {
    id: 'refugeAhead',
    key: 'hint.refugeAhead',
    when: (c) => c.refugeAhead !== null && c.refugeAhead <= 45 && c.following === 0,
  },
];

interface ActiveHint {
  id: string;
  text: string;
}

/** What the run has done that the world doesn't record (kept by `RunState`). */
interface RunFacts {
  readonly jumped: boolean;
  readonly dashed: boolean;
  /** Sim time the first trampler (deer) joined this run, or null. */
  readonly firstTramplerJoinT: number | null;
  readonly parentFetched: boolean;
}

/** The hint facts for this moment of the run, from the world, its fresh snapshot and the run facts. */
export function hintContextOf(w: World, s: Snapshot, mode: InputMode, run: RunFacts): HintContext {
  const ahead = s.nearestRefugeAhead;
  const fx = w.fox.x;
  let idleAhead: number | null = null;
  let inDanger = false;
  for (const r of w.followers.rabbits) {
    if (r.state === 'idle' && r.x > fx) {
      const d = r.x - fx;
      if (idleAhead === null || d < idleAhead) idleAhead = d;
    } else if ((r.state === 'following' || r.state === 'committed') && r.scareT > 0.15) inDanger = true;
  }
  let driftAhead: number | null = null;
  for (const d of w.embers.drifts) {
    const dist = d.x - fx;
    if (dist > -2 && (driftAhead === null || dist < driftAhead)) driftAhead = Math.max(0, dist);
  }
  let sheltering = false;
  let shelteringKind: RefugeKind | null = null;
  let banked = false;
  for (const r of w.refuges) {
    if (r.state === 'sheltering' && r.count > 0) {
      sheltering = true;
      shelteringKind = r.def.kind;
    } else if (r.state === 'banked') banked = true;
  }
  const meadowId = w.meadows.activeId;
  const meadow = meadowId === null ? undefined : w.refuges.get(meadowId);
  return {
    runTime: w.time,
    mode,
    jumped: run.jumped,
    dashed: run.dashed,
    following: s.following,
    idleRabbitAhead: idleAhead,
    driftAhead,
    carrying: s.carryingEmber,
    refugeAhead: ahead?.dist ?? null,
    refugeAheadKind: ahead?.kind ?? null,
    sheltering,
    shelteringKind,
    readyKind: meadow?.state === 'idle' ? meadow.def.kind : null,
    bankedThisRun: banked,
    windPhase: windTrend(w.weather)?.phase ?? null,
    followerInDanger: inDanger,
    // M4 T1: follower facts for hints (PM §5), from the species table flags.
    ...speciesHintFacts(summarize(w.followers, fx)),
    tramplerFollowingS: run.firstTramplerJoinT === null ? null : w.time - run.firstTramplerJoinT,
    parentFetched: run.parentFetched,
  };
}

/**
 * Contextual first-time hints: each shows once per install, one at a time, for
 * 4 s or until its action is done.
 */
export class Hints {
  private current: { def: HintDef; text: string; until: number } | null = null;

  constructor(
    private readonly seen: Set<string>,
    private readonly onShown: (id: string, text: string) => void,
  ) {}

  /** Returns the hint to display (or null). `nowMs` is wall time. */
  update(c: HintContext, nowMs: number): ActiveHint | null {
    if (this.current) {
      const { def } = this.current;
      if (nowMs >= this.current.until || (def.done && def.done(c))) this.current = null;
      else return { id: def.id, text: this.current.text };
    }
    for (const def of HINTS) {
      if (this.seen.has(def.id) || !def.when(c)) continue;
      if (def.done && def.done(c)) continue;
      const key = typeof def.key === 'function' ? def.key(c.mode) : def.key;
      const text = t(key);
      this.seen.add(def.id);
      this.current = { def, text, until: nowMs + UI.HINT_MS };
      this.onShown(def.id, text);
      return { id: def.id, text };
    }
    return null;
  }

  clear(): void {
    this.current = null;
  }
}
