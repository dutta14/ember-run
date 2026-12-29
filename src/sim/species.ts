import { FOLLOWER, SPECIES_RULES } from '../config/rules/animals';
import type { IconName } from '../iconPaths';
import type { Load } from '../kernel/body';
import type { Species } from './model';
import type { Terrain } from './terrain';

export type { Species };

export interface SpeciesRules {
  /** Points multiplier on `rabbitPoints(x0)` per saved animal (A4). */
  scoreWeight: number;
  /** Seconds in danger before a follower scatters. */
  scareTime: number;
  /** Column intensity that counts as danger. */
  scareIntensity: number;
  /** Carried on the fox's back instead of walking in the line (A3). */
  carried: boolean;
  /** Most of this species in the line (or on the fox's back when `carried`). */
  max: number;
  /** Per-animal loss of run speed / jump strength while carried. */
  load: Load;
  /** Speed multiplier while wading a stream (M4.9; 1 = no drag). */
  water: number;
  /** Shrub fuel multiplier for columns it walks through, or null (A1). */
  trample: number | null;
  /** What an idle animal does when the fire reaches it: run off, or wait for its parent (A2). */
  idleThreat: 'flee' | 'parent';
  /** An idle one calls for help: a looping positional chirp and a world marker (AC 5). */
  calls: boolean;
  /** Terrain spawn list, or null when placed by the caller scheduler (`owlets.ts`). */
  spawns: ((t: Terrain) => readonly number[]) | null;
  /** HUD glyph, toast icon and Pixi marker. */
  icon: IconName;
}

const NO_LOAD: Load = { speed: 0, jump: 0 };

/** The one place species differ. Adding a species is adding a row. */
export const SPECIES = {
  /** Rabbits avoid swimming: slow while wading (M4.9). */
  rabbit: {
    get scoreWeight(): number {
      return SPECIES_RULES.rabbit.scoreWeight;
    },
    get scareTime(): number {
      return FOLLOWER.SCARE_TIME;
    },
    get scareIntensity(): number {
      return FOLLOWER.SCARE_INTENSITY;
    },
    carried: false,
    get max(): number {
      return FOLLOWER.MAX_LINE;
    },
    load: NO_LOAD,
    get water(): number {
      return SPECIES_RULES.rabbit.water;
    },
    trample: null,
    idleThreat: 'flee',
    calls: false,
    spawns: (t) => t.rabbitSpawns,
    icon: 'rabbit',
  },
  /** A1: sturdy (scare time ×2.5, intensity 0.8), tramples brush, max 2 in the line. Long legs: wades best. */
  deer: {
    get scoreWeight(): number {
      return SPECIES_RULES.deer.scoreWeight;
    },
    get scareTime(): number {
      return FOLLOWER.SCARE_TIME * SPECIES_RULES.deer.scareTimeBy;
    },
    get scareIntensity(): number {
      return SPECIES_RULES.deer.scareIntensity;
    },
    carried: false,
    get max(): number {
      return SPECIES_RULES.deer.max;
    },
    load: NO_LOAD,
    get water(): number {
      return SPECIES_RULES.deer.water;
    },
    get trample(): number {
      return SPECIES_RULES.deer.trample;
    },
    idleThreat: 'flee',
    calls: false,
    spawns: (t) => t.deerSpawns,
    icon: 'deer',
  },
  /** A3: carried (max 2), each ~7% slower run (M4.9: was 12%) and ~6% weaker jump. Walks like a rabbit once set down. */
  owlet: {
    get scoreWeight(): number {
      return SPECIES_RULES.owlet.scoreWeight;
    },
    get scareTime(): number {
      return FOLLOWER.SCARE_TIME;
    },
    get scareIntensity(): number {
      return FOLLOWER.SCARE_INTENSITY;
    },
    carried: true,
    get max(): number {
      return SPECIES_RULES.owlet.max;
    },
    load: SPECIES_RULES.owlet.load,
    get water(): number {
      return SPECIES_RULES.owlet.water;
    },
    trample: null,
    idleThreat: 'parent',
    calls: true,
    spawns: null,
    icon: 'owlet',
  },
} as const satisfies Record<Species, SpeciesRules>;

/** Table order (HUD groups, render dispatch). */
export const SPECIES_ORDER: readonly Species[] = ['rabbit', 'deer', 'owlet'];

/** Species the caller scheduler places (no terrain spawns), in table order. */
export const SCHEDULED_SPECIES: readonly Species[] = SPECIES_ORDER.filter((s) => SPECIES[s].spawns === null);

/** Minimal view of the follower state the helpers need (keeps this module below `followers.ts`). */
export interface Herd {
  readonly line: readonly number[];
  readonly carried: readonly number[];
  readonly rabbits: readonly { readonly id: number; readonly kind: Species }[];
}

function kindOf(herd: Herd, id: number): Species | undefined {
  for (const a of herd.rabbits) if (a.id === id) return a.kind;
  return undefined;
}

type JoinVerdict = 'ok' | 'lineFull' | 'speciesFull';

function countOf(ids: readonly number[], herd: Herd, species: Species): number {
  let n = 0;
  for (const id of ids) if (kindOf(herd, id) === species) n++;
  return n;
}

/** Can one more animal of `species` join the line (or the fox's back)? */
export function canJoin(herd: Herd, species: Species): JoinVerdict {
  const rules: SpeciesRules = SPECIES[species];
  if (rules.carried) return countOf(herd.carried, herd, species) < rules.max ? 'ok' : 'speciesFull';
  if (herd.line.length >= FOLLOWER.MAX_LINE) return 'lineFull';
  return countOf(herd.line, herd, species) < rules.max ? 'ok' : 'speciesFull';
}

/** Speed and jump multipliers from everything the fox carries (A3: additive per animal). */
export function foxLoad(herd: Herd): Load {
  let speed = 1;
  let jump = 1;
  for (const id of herd.carried) {
    const k = kindOf(herd, id);
    if (!k) continue;
    const load: Load = SPECIES[k].load;
    speed -= load.speed;
    jump -= load.jump;
  }
  return { speed: Math.max(0.1, speed), jump: Math.max(0.1, jump) };
}

/** Speed multiplier for an animal of `species`, wading or not (M4.9 water drag). */
export function waterSpeedMult(species: Species, wading: boolean): number {
  return wading ? SPECIES[species].water : 1;
}

/** Sum of score weights (rabbit-equivalents) for a list of saved animals. */
export function scoreWeight(animals: Iterable<Species>): number {
  let w = 0;
  for (const a of animals) w += SPECIES[a].scoreWeight;
  return w;
}

/** A fresh record with one entry per species (so callers never list species by hand). */
export function perSpecies<T>(value: T): Record<Species, T> {
  return mapSpecies(() => value);
}

/** A record with `make(kind)` for every species (e.g. one render set per species). */
export function mapSpecies<T>(make: (kind: Species) => T): Record<Species, T> {
  // Calls `make` in SPECIES_ORDER (render sets rely on that order); `satisfies` keeps the key set exact.
  return { rabbit: make('rabbit'), deer: make('deer'), owlet: make('owlet') } satisfies Record<Species, T>;
}
