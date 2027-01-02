import { REFUGE, REFUGE_KINDS } from '../config/rules/animals';
import type { Hazard } from '../kernel/hazard';
import { wildBurning } from './burnKind';
// FireGrid, not Hazard: the meadow rules read burn provenance (`wildBurning`) and the fire clock (smoulder floor).
import type { FireGrid } from './fire';
import type { FoxState } from './fox';
import type { Refuge } from './refuges';
import type { RefugeDef, RefugeDefOf } from './terrain';
import type { RefugeKind } from './types';

/**
 * Per-kind refuge rules (A5–A8). The only place a refuge kind changes behaviour: adding a kind
 * (M5 pond) is one row here plus its pure functions. `stepRefuge` and the commit step are
 * kind-agnostic and read this table.
 * Def-taking rules get their kind's own def type (`RefugeDefOf<K>`), so a row reads its kind's
 * fields (the meadow's `burntAt`) without narrowing; callers go through `rulesOf(def)`.
 */
interface RefugeRules<K extends RefugeKind = RefugeKind> {
  /** Animals the refuge takes from the line; the rest keep following (`refugeFull`). */
  capacity: number;
  /** The fox's stance that commits the line, checked while the fox is over the span. */
  canCommit(fox: Readonly<FoxState>, def: RefugeDefOf<K>): boolean;
  /** Seconds `canCommit` must hold in a row before the line commits (0 = at once). */
  commitHoldS: number;
  /**
   * Exposure of the sheltering animals now (fails above `REFUGE.FAIL_EXPOSURE` for `FAIL_TIME`). `sinceArrival`:
   * seconds since the latest animal sheltered here, from its `stateT` (the rock's crawl window).
   */
  exposure(def: RefugeDefOf<K>, fire: FireGrid, wind: number, sinceArrival: number): number;
  /** Where committed animals shelter: they settle on reaching `[x0, x1)` and stay there. */
  shelterZone(def: RefugeDefOf<K>): { readonly x0: number; readonly x1: number };
  /** Banks at once, on top of the base rules. `wildFront` is the step's wildfire front (`wildFrontX`). */
  extraBank(def: RefugeDefOf<K>, fire: FireGrid, wildFront: number): boolean;
  /** Fails at once, on top of the base exposure rule. */
  extraFail(def: RefugeDefOf<K>, fire: FireGrid, wildFront: number): boolean;
  /** Safety valve: banks after this long sheltering unless too hot right now. */
  valveS: number;
  /** Multiplies the animals' points when it banks. */
  scoreMult: number;
  /** "Close call" bonus if exposure peaked above `peak` and it still banked. */
  closeCall: { readonly peak: number; readonly points: number } | null;
  /** A bank always counts as "Saved by your backburn". */
  countsAsProtected: boolean;
  /** Sheltering animals stand in water (soak, splash and water-lap visuals). */
  soaks: boolean;
  /** Takes the HUD distance pill (copy.md §8: the player-made meadow doesn't; it's labelled in the world). */
  showsDistance: boolean;
}

const never = (): boolean => false;

/** Base exposure: where the animals huddle, just inside the near edge. */
function baseExposure(def: RefugeDef, fire: Hazard, wind: number): number {
  return fire.exposureAt(def.x0 + REFUGE.EXPOSURE_INSET, REFUGE.SAFE_RADIUS, wind);
}

/** A8: cooling ground adds a small floor that fades to 0 over SMOULDER_S (never fails alone). */
export function smoulderFloor(burntAt: number, now: number): number {
  const M = REFUGE_KINDS.meadow;
  const age = Math.max(0, now - burntAt);
  return M.SMOULDER * Math.max(0, 1 - age / M.SMOULDER_S);
}

/** Any column of the span is burning as wildfire: an unburnt pocket caught (A8). */
function wildInSpan(def: RefugeDef, fire: FireGrid): boolean {
  for (let c = def.x0; c < def.x1; c++) if (wildBurning(fire, c)) return true;
  return false;
}

const R = REFUGE_KINDS.rock;
const M = REFUGE_KINDS.meadow;

/** The whole span shelters (streams, meadows). */
const wholeSpan = (def: RefugeDef): RefugeDef => def;

/** The middle of a rock's crack mouth: where its animals huddle, its heat is sampled and its effects sit. */
export function mouthMid(def: RefugeDefOf<'rock'>): number {
  return (def.shelter.x0 + def.shelter.x1) / 2;
}

export const REFUGE_RULES: { readonly [K in RefugeKind]: RefugeRules<K> } = {
  stream: {
    get capacity(): number {
      return REFUGE_KINDS.stream.CAPACITY;
    },
    canCommit: (fox) => fox.grounded && fox.inWater,
    commitHoldS: 0,
    exposure: baseExposure,
    shelterZone: wholeSpan,
    extraBank: never,
    extraFail: never,
    get valveS(): number {
      return REFUGE.SAFETY_VALVE;
    },
    get scoreMult(): number {
      return REFUGE_KINDS.stream.SCORE_MULT;
    },
    closeCall: null,
    countsAsProtected: false,
    soaks: true,
    showsDistance: true,
  },
  rock: {
    get capacity(): number {
      return R.CAPACITY;
    },
    // M9.98: the line peels off into the crack as the fox runs grounded over its mouth (no stop, no hold).
    canCommit: (fox, def) => fox.grounded && fox.x >= def.shelter.x0 && fox.x < def.shelter.x1,
    commitHoldS: 0,
    // Physics note §2: open radiant heat at the mouth while an animal is still crawling in, then the crack's cut.
    exposure: (def, fire, wind, sinceArrival) => {
      const open = fire.exposureAt(mouthMid(def), R.EXPOSURE_RADIUS, wind);
      return sinceArrival < R.CRAWL_S ? open : open * R.SHELTER_MULT;
    },
    shelterZone: (def) => def.shelter,
    extraBank: (def, _fire, wildFront) => wildFront >= def.x1,
    extraFail: never,
    get valveS(): number {
      return REFUGE.SAFETY_VALVE;
    },
    get scoreMult(): number {
      return R.SCORE_MULT;
    },
    closeCall: {
      get peak(): number {
        return R.CLOSE_CALL_PEAK;
      },
      get points(): number {
        return R.CLOSE_CALL_POINTS;
      },
    },
    countsAsProtected: false,
    soaks: false,
    showsDistance: true,
  },
  meadow: {
    get capacity(): number {
      return M.CAPACITY;
    },
    // The fox auto-runs, so "standing still" on dry land is braking: not moving forward (signed vx).
    canCommit: (fox) => fox.grounded && fox.vx < M.STILL_VX,
    get commitHoldS(): number {
      return M.COMMIT_HOLD;
    },
    exposure: (def, fire, wind) =>
      Math.max(baseExposure(def, fire, wind), smoulderFloor(def.burntAt, fire.time)),
    shelterZone: wholeSpan,
    extraBank: never,
    extraFail: wildInSpan,
    get valveS(): number {
      return M.VALVE;
    },
    get scoreMult(): number {
      return M.SCORE_MULT;
    },
    closeCall: null,
    countsAsProtected: true,
    soaks: false,
    showsDistance: false,
  },
};

/** The rules row for `def`, typed so its def-taking rules accept that def. */
export function rulesOf<K extends RefugeKind>(def: RefugeDefOf<K>): RefugeRules<K> {
  return REFUGE_RULES[def.kind];
}

/**
 * True while `x` stands in the shelter zone of a refuge that hasn't failed: the same `[x0, x1)` where its animals count
 * as sheltered. Gives the fox cover from the radiant pre-heat (M13.5 decision 41).
 */
export function inShelter(refuges: Iterable<Refuge>, x: number): boolean {
  for (const r of refuges) {
    if (r.state === 'failed') continue;
    const z = rulesOf(r.def).shelterZone(r.def);
    if (x >= z.x0 && x < z.x1) return true;
  }
  return false;
}
