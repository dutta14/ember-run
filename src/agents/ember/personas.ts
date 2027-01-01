/**
 * R4's personas as `autopilot` parameters (M13 decisions 16 and 32): each changes one thing a player chooses (safety,
 * line size, pace) and branches on nothing else. Unset fields keep the autopilot's own values.
 */
export interface AutopilotParams {
  /** Shelter at a usable refuge once the line (followers in view plus owlets on the back) holds at least this many. */
  readonly shelterMin: number;
  /** How long (s) it stands in a refuge; null keeps the autopilot's short stop. */
  readonly shelterS: number | null;
  /** Dash away from flames this close (m); null keeps the autopilot's. */
  readonly dashNear: number | null;
  /** Hold off pushing while an animal it could still add to the line is in view ahead. */
  readonly waitForAnimals: boolean;
  /** Dash whenever the stamina left after it still pays for a leap. */
  readonly dashFree: boolean;
}

export const AUTOPILOT_PARAMS: AutopilotParams = { shelterMin: 1, shelterS: null, dashNear: null, waitForAnimals: false, dashFree: false };

export const PERSONAS = {
  /** Shelters with any follower, stands three times as long, and flees flames from further off. */
  cautious: { ...AUTOPILOT_PARAMS, shelterS: 1.5, dashNear: 16 },
  /** Gathers a big line before it banks, and lets animals ahead catch up rather than pushing past them. */
  greedy: { ...AUTOPILOT_PARAMS, shelterMin: 3, waitForAnimals: true },
  /** Never shelters (leaps every refuge), always pushes, and dashes whenever it can still afford the next leap. */
  fast: { ...AUTOPILOT_PARAMS, shelterMin: Infinity, dashFree: true },
} as const satisfies Record<string, AutopilotParams>;
