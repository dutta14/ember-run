/**
 * How M13 measures the difficulty curve (decision 5): every measurement constant, and the §3.11 targets (decision 26).
 * These are how the sweep reads the game, not how the game plays. Game values (`FOX.HEAT_WARN`, `FOX.RUN_SPEED`,
 * `FIRE.ROS_CAP`, `EMBER.LIFE`, `OBS_WINDOW`) are imported where they're used, never copied here, so the definitions
 * hash changes only when a definition does.
 */

export const DIFFICULTY = {
  /** Shard and record schema (PM criterion 33); 2 adds the end-of-run heat view (decision 46b); 3 drops `endStage`, stamps every arrival at `step × SIM.DT` and adds the shard request (decisions 49, 51, 53). */
  RECORD_VERSION: 3,
  /** 15 min at `SIM.DT` (decision 8). */
  CAP_STEPS: 54_000,
  /** Stage start times (s); the last stage runs to the cap (decision 9). */
  STAGE_STARTS: [0, 60, 300, 600],
  /** Survival is read at each stage's end: 60, 300, 600 s and the cap. */
  SURVIVAL_AT: [60, 300, 600, 900],
  /** A stage (or a value) with fewer runs gets no verdict (PM criterion 39). */
  MIN_ENTRANTS: 20,
  /** Counted whole seconds a run needs in a stage for a spread speed (PM criterion 16). */
  MIN_SPREAD_SECONDS: 10,
  /** Seconds a run must live in a stage for a chase speed and ratio (PM criterion 17). */
  MIN_CHASE_S: 10,
  /** `worth`: followers in line plus a carried ember at least this (decision 27). */
  WORTH_K: 2,
  /** The variety sequence: arrivals before this (s), first this many tokens (decision 13). */
  VARIETY_WINDOW_S: 300,
  VARIETY_PREFIX: 6,
  /** Heat histogram bin width; pooled p90 is read from the merged histogram. */
  HEAT_BIN: 0.001,
  /** A heat death's end-of-run view covers its last this many seconds (decision 46b). */
  END_HEAT_S: 10,
  /** Median, p10 and p90. */
  HALF_Q: 0.5,
  LOW_Q: 0.1,
  HIGH_Q: 0.9,
  /** Refuge spacing by distance (m). */
  BAND_M: 500,
  /** The survival curve's step (s), and the report's data-table step (s). */
  CURVE_STEP_S: 10,
  CURVE_TABLE_STEP_S: 60,
  /** Openings listed per policy, and gaps named at the top of the report. */
  TOP_OPENINGS: 5,
  HEADLINE_GAPS: 5,
  /** Display decimals per unit (PM §4); verdicts compare at these. */
  DIGITS: { pct: 1, speed: 1, ratio: 2, heat: 2, s: 1, m: 0, count: 1, perMin: 1, entropy: 2, edit: 2 },
  /** Percent from a share; seconds per minute. */
  PCT: 100,
  MINUTE_S: 60,
  /** FNV-1a, 32-bit. */
  FNV: { OFFSET: 0x811c9dc5, PRIME: 0x01000193 },
  /** The survival chart's geometry (px) and tick step (%). */
  CHART: { W: 640, H: 280, LEFT: 44, RIGHT: 96, TOP: 16, BOTTOM: 36, TICK_PCT: 25, LABEL_GAP: 6, LABEL_H: 13, TEXT_DY: 4, TARGET_W: 5 },
} as const;

export type Unit = keyof typeof DIFFICULTY.DIGITS;

/** The 11 variety tokens (decision 27), in the same-step order of PM criterion 27. */
export const TOKENS = [
  'stream', 'stream+worth', 'stream+pressed', 'stream+worth+pressed',
  'rock', 'rock+worth', 'rock+pressed', 'rock+worth+pressed',
  'animal', 'owlet', 'ember',
] as const;
export type Token = (typeof TOKENS)[number];

/** Where a target's measured value comes from, per stage (or over the seeds, for variety). */
export type ValueKey =
  | 'spread' | 'chase' | 'chaseSpeed' | 'fireGapMedian' | 'fireGapP10' | 'spots' | 'rubberBands' | 'noFire'
  | 'heatMean' | 'heatP90' | 'heatWarn' | 'warnS'
  | 'firstAnimal' | 'firstEmber' | 'firstRefuge' | 'allThree' | 'firstRefugeAt'
  | 'gapMedian' | 'gapP90' | 'gapMax' | 'perMin' | 'quietTail'
  | 'spacingMedian' | 'spacingP10' | 'spacingP90'
  | 'alive'
  | 'modal' | 'distinct' | 'entropy' | 'edit';

/** One bound of a target, inclusive; a row like `gap` has one part per measured value. */
export interface TargetPart {
  readonly value: ValueKey;
  readonly min?: number;
  readonly max?: number;
}

export interface Target {
  readonly id: string;
  readonly metric: string;
  readonly unit: Unit;
  readonly parts: readonly TargetPart[];
  /** Decimals the target's bounds print with; unset prints them as written (`0.5–3`). */
  readonly digits?: number;
  /** The policy the target judges when it isn't the reference player (`idle60`: the baseline). */
  readonly policy?: 'baseline';
}

const range = (value: ValueKey, min: number, max: number): TargetPart => ({ value, min, max });
const atMost = (value: ValueKey, max: number): TargetPart => ({ value, max });
const atLeast = (value: ValueKey, min: number): TargetPart => ({ value, min });

const SPREAD = 'Fire head spread speed, jumps excluded (m/s)';
const HEAT_MEAN = 'Heat, mean';
const HEAT_P90 = 'Heat, p90';
const HEAT_WARN = 'Share of time at or above `HEAT_WARN`';
const GAP_MEDIAN = 'Time between decisions, median (s)';
const GAP_P90 = 'Time between decisions, p90 (s)';
const GAP_MAX = 'Longest time between decisions (s)';
const PER_MIN = 'Decisions per minute';

/** §3.11's stage tables, row for row (decision 26; `definitions.test.ts` parses the doc and compares). */
export const STAGE_TARGETS: readonly (readonly Target[])[] = [
  [
    { id: 'spread', metric: SPREAD, unit: 'speed', digits: 1, parts: [range('spread', 2.5, 5.5)] },
    { id: 'chase', metric: 'Chase ratio: fire head\'s net advance ÷ the fox\'s own (per run)', unit: 'ratio', digits: 2, parts: [range('chase', 0.4, 0.8)] },
    { id: 'gap', metric: 'Fire gap, fox to wild head (m): median · p10', unit: 'm', parts: [range('fireGapMedian', 30, 80), atLeast('fireGapP10', 15)] },
    { id: 'spots', metric: 'Spot fires per run in the stage', unit: 'count', parts: [atMost('spots', 1)] },
    { id: 'heatMean', metric: HEAT_MEAN, unit: 'heat', digits: 2, parts: [atMost('heatMean', 0.05)] },
    { id: 'heatP90', metric: HEAT_P90, unit: 'heat', digits: 2, parts: [atMost('heatP90', 0.15)] },
    { id: 'heatWarn', metric: HEAT_WARN, unit: 'pct', parts: [atMost('heatWarn', 0.5)] },
    { id: 'firstAnimal', metric: 'First joinable animal arrives (s)', unit: 's', parts: [atMost('firstAnimal', 10)] },
    { id: 'firstEmber', metric: 'First ember that matters arrives (s)', unit: 's', parts: [atMost('firstEmber', 25)] },
    { id: 'firstRefuge', metric: 'First terrain refuge arrives (s)', unit: 's', parts: [range('firstRefuge', 12, 30)] },
    { id: 'allThree', metric: 'Seeds where an animal, an ember and a refuge all arrive in the stage', unit: 'pct', parts: [atLeast('allThree', 90)] },
    { id: 'gapMedian', metric: GAP_MEDIAN, unit: 's', parts: [range('gapMedian', 5, 12)] },
    { id: 'gapP90', metric: GAP_P90, unit: 's', parts: [atMost('gapP90', 18)] },
    { id: 'gapMax', metric: GAP_MAX, unit: 's', parts: [atMost('gapMax', 25)] },
    { id: 'perMin', metric: PER_MIN, unit: 'perMin', parts: [range('perMin', 4, 8)] },
    { id: 'firstRefugeAt', metric: 'First terrain refuge\'s near edge, measured from the fox\'s start (m)', unit: 'm', parts: [range('firstRefugeAt', 120, 200)] },
    { id: 'spacing', metric: 'Refuge spacing, edge to edge (m): median', unit: 'm', parts: [range('spacingMedian', 150, 260)] },
    { id: 'alive60', metric: 'Autopilot runs alive at 60 s', unit: 'pct', parts: [atLeast('alive', 99)] },
    { id: 'idle60', metric: 'Hands-off runs alive at 60 s', unit: 'pct', policy: 'baseline', parts: [atLeast('alive', 90)] },
  ],
  [
    { id: 'spread', metric: SPREAD, unit: 'speed', digits: 1, parts: [range('spread', 4, 7.5)] },
    { id: 'chase', metric: 'Chase ratio', unit: 'ratio', digits: 2, parts: [range('chase', 0.85, 1)] },
    { id: 'gap', metric: 'Fire gap (m): median · p10', unit: 'm', parts: [range('fireGapMedian', 20, 50), atLeast('fireGapP10', 8)] },
    { id: 'heatMean', metric: HEAT_MEAN, unit: 'heat', digits: 2, parts: [range('heatMean', 0.08, 0.2)] },
    { id: 'heatP90', metric: HEAT_P90, unit: 'heat', digits: 2, parts: [range('heatP90', 0.3, 0.55)] },
    { id: 'heatWarn', metric: HEAT_WARN, unit: 'pct', parts: [range('heatWarn', 0.5, 3)] },
    { id: 'gapMedian', metric: GAP_MEDIAN, unit: 's', parts: [range('gapMedian', 5, 10)] },
    { id: 'gapP90', metric: GAP_P90, unit: 's', parts: [atMost('gapP90', 15)] },
    { id: 'gapMax', metric: GAP_MAX, unit: 's', parts: [atMost('gapMax', 25)] },
    { id: 'perMin', metric: PER_MIN, unit: 'perMin', parts: [range('perMin', 6, 10)] },
    { id: 'spacing', metric: 'Refuge spacing (m): median · p10 · p90', unit: 'm', parts: [range('spacingMedian', 220, 320), atLeast('spacingP10', 180), atMost('spacingP90', 380)] },
    { id: 'alive300', metric: 'Autopilot runs alive at 300 s', unit: 'pct', parts: [range('alive', 75, 95)] },
  ],
  [
    { id: 'spread', metric: SPREAD, unit: 'speed', digits: 1, parts: [range('spread', 6, 9)] },
    { id: 'chase', metric: 'Chase ratio', unit: 'ratio', digits: 2, parts: [range('chase', 0.9, 1)] },
    { id: 'gap', metric: 'Fire gap (m): median · p10', unit: 'm', parts: [range('fireGapMedian', 15, 35), atLeast('fireGapP10', 5)] },
    { id: 'heatMean', metric: HEAT_MEAN, unit: 'heat', digits: 2, parts: [range('heatMean', 0.15, 0.3)] },
    { id: 'heatP90', metric: HEAT_P90, unit: 'heat', digits: 2, parts: [range('heatP90', 0.45, 0.7)] },
    { id: 'heatWarn', metric: HEAT_WARN, unit: 'pct', parts: [range('heatWarn', 2, 6)] },
    { id: 'gapMedian', metric: GAP_MEDIAN, unit: 's', parts: [range('gapMedian', 4, 8)] },
    { id: 'gapP90', metric: GAP_P90, unit: 's', parts: [atMost('gapP90', 12)] },
    { id: 'gapMax', metric: GAP_MAX, unit: 's', parts: [atMost('gapMax', 20)] },
    { id: 'perMin', metric: PER_MIN, unit: 'perMin', parts: [range('perMin', 8, 12)] },
    { id: 'spacing', metric: 'Refuge spacing (m): median · p90', unit: 'm', parts: [range('spacingMedian', 260, 360), atMost('spacingP90', 450)] },
    { id: 'alive600', metric: 'Autopilot runs alive at 600 s', unit: 'pct', parts: [range('alive', 30, 60)] },
  ],
  [
    { id: 'spread', metric: SPREAD, unit: 'speed', digits: 1, parts: [range('spread', 7.5, 10)] },
    { id: 'chase', metric: 'Chase ratio', unit: 'ratio', digits: 2, parts: [range('chase', 0.95, 1)] },
    { id: 'gap', metric: 'Fire gap (m): median · p10', unit: 'm', parts: [range('fireGapMedian', 10, 30), atLeast('fireGapP10', 3)] },
    { id: 'heatMean', metric: HEAT_MEAN, unit: 'heat', digits: 2, parts: [range('heatMean', 0.25, 0.4)] },
    { id: 'heatP90', metric: HEAT_P90, unit: 'heat', digits: 2, parts: [range('heatP90', 0.6, 0.85)] },
    { id: 'heatWarn', metric: HEAT_WARN, unit: 'pct', parts: [range('heatWarn', 5, 12)] },
    { id: 'gapMedian', metric: GAP_MEDIAN, unit: 's', parts: [range('gapMedian', 3, 7)] },
    { id: 'gapP90', metric: GAP_P90, unit: 's', parts: [atMost('gapP90', 10)] },
    { id: 'gapMax', metric: GAP_MAX, unit: 's', parts: [atMost('gapMax', 15)] },
    { id: 'perMin', metric: PER_MIN, unit: 'perMin', parts: [range('perMin', 9, 14)] },
    { id: 'spacing', metric: 'Refuge spacing (m): median · p90', unit: 'm', parts: [range('spacingMedian', 300, 420), atMost('spacingP90', 500)] },
    { id: 'aliveCap', metric: 'Autopilot runs alive at the 900 s cap', unit: 'pct', parts: [range('alive', 5, 25)] },
  ],
];

/** §3.11's heat-death table (decision 46b): over every run of the reference player that ends in heat, in any stage. */
export const END_HEAT_TARGETS: readonly Target[] = [
  { id: 'warnS', metric: 'Warning time before a heat death, median run (s)', unit: 's', parts: [atLeast('warnS', 3)] },
];

/** §3.11's decision-variety table (first 300 s, reference player). */
export const VARIETY_TARGETS: readonly Target[] = [
  { id: 'modal', metric: 'Share of seeds on the most common first-6 sequence', unit: 'pct', parts: [atMost('modal', 10)] },
  { id: 'distinct', metric: 'Distinct first-6 sequences ÷ seeds', unit: 'pct', parts: [atLeast('distinct', 60)] },
  { id: 'entropy', metric: 'Shannon entropy of first-6 sequences ÷ log2(min(N, 11^6))', unit: 'entropy', digits: 2, parts: [atLeast('entropy', 0.8)] },
  { id: 'edit', metric: 'Mean pairwise edit distance between first-6 sequences (of 6)', unit: 'edit', digits: 1, parts: [atLeast('edit', 3)] },
];

/** A target as §3.11 writes it: `2.5–5.5`, `30–80 · ≥ 15`, `≤ 0.5 %`. */
export function targetText(t: Target): string {
  const num = (x: number): string => (t.digits === undefined ? String(x) : x.toFixed(t.digits));
  const part = (p: TargetPart): string =>
    p.min !== undefined && p.max !== undefined ? `${num(p.min)}–${num(p.max)}` : p.max !== undefined ? `≤ ${num(p.max)}` : `≥ ${num(p.min ?? 0)}`;
  return t.parts.map(part).join(' · ') + (t.unit === 'pct' ? ' %' : '');
}

/** FNV-1a (hex) of everything above: a shard or summary names the definitions it was measured with. */
export function definitionsHash(): string {
  const text = JSON.stringify({ DIFFICULTY, TOKENS, STAGE_TARGETS, END_HEAT_TARGETS, VARIETY_TARGETS });
  let h = DIFFICULTY.FNV.OFFSET;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), DIFFICULTY.FNV.PRIME) >>> 0;
  return h.toString(16).padStart(8, '0');
}
