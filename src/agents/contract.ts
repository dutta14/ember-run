/**
 * The agent contract, v1 (docs/milestones/m9.95/architecture.md §2): one fixed sim step per `step`, an observation of
 * what a player could see, and the change in the game's own score as the reward. A change to an observation, an
 * action or the reward is a new version.
 */
export const CONTRACT_VERSION = 1;

export type Game = 'forager' | 'ember';

/** Fields every run ends with; the env adds why it ended (decision 6). */
interface CommonStats {
  readonly steps: number;
  readonly cause: 'chill' | 'heat' | 'maxSteps';
  readonly score: number;
  readonly distance: number;
}

export interface ForagerStats extends CommonStats {
  readonly deliveries: number;
  readonly chillMax: number;
}

export interface EmberStats extends CommonStats {
  readonly saved: number;
  readonly ranOff: number;
  readonly refugesProtected: number;
  readonly heatMax: number;
  /** Seconds at or above the HUD's heat warning. */
  readonly heatAbove: number;
}

/** One line of a batch's output. Key order is part of the format (decision 7). */
export type RunRow = {
  readonly contract: typeof CONTRACT_VERSION;
  readonly game: Game;
  readonly policy: string;
  readonly seed: number;
  readonly build: string;
  readonly maxSteps: number;
} & (ForagerStats | EmberStats);

export interface StepResult<Obs> {
  readonly obs: Obs;
  readonly reward: number;
  readonly done: boolean;
}

export interface AgentEnv<Obs, Act> {
  readonly game: Game;
  /** Every action key, as announced in the protocol's hello. */
  readonly actionKeys: readonly (keyof Act & string)[];
  /** `done` once a run has taken this many steps. */
  readonly maxSteps: number;
  reset(seed: number): Obs;
  /** Missing action keys are `false`; an unknown key or a non-boolean value throws. */
  step(act: Partial<Act>): StepResult<Obs>;
  /** The row's game fields, in row order. */
  stats(): ForagerStats | EmberStats;
}

export interface Policy<Obs, Act> {
  readonly name: string;
  reset(seed: number): void;
  act(obs: Obs): Partial<Act>;
}

/** `value` as a full action: missing keys are `false`; anything but known keys with boolean values throws. */
export function readAction<Act extends Record<keyof Act, boolean>>(keys: readonly (keyof Act & string)[], value: unknown): Act {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new Error('an action must be an object');
  const act = Object.fromEntries(keys.map((k) => [k, false])) as Act;
  for (const [key, on] of Object.entries(value)) {
    if (!(keys as readonly string[]).includes(key)) throw new Error(`unknown action key "${key}"`);
    if (typeof on !== 'boolean') throw new Error(`action key "${key}" must be true or false`);
    act[key as keyof Act] = on as Act[keyof Act];
  }
  return act;
}
