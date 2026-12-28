import { WEATHER } from '../config/rules/fire';
import type { WindPhase, WindShiftKind, WindTrend } from './model';
import { WIND_SHIFT_KINDS } from './model';
import type { Rng } from '../kernel/rng';
import { deriveRng } from './rng';
import type { GameEvent } from './types';

/**
 * Weather shifts (A10): announced WARN_S ahead, then ramped in, held and ramped out. Each kind is one row in
 * `SHIFT_RULES` whose `peak` is a `WeatherEffect`; the envelope lerps every channel from `NEUTRAL_EFFECT` to it.
 * M4 rows are wind-only (gust, lull). M5 weathers (heat wave: `fuelDry`; mist, inversion: `visibility`) are new rows
 * plus a kind in model.ts `WIND_SHIFT_KINDS`. The world reads `w.effect`, never a kind.
 */
export type { WindPhase, WindShiftKind, WindTrend };

/** What a weather does to the world, per channel. Omitted channels are neutral. */
export interface WeatherEffect {
  /** Multiplier on the director's base wind (1 = unchanged). */
  readonly wind: number;
  /** Fuel dryness added to ignition (0 = unchanged). Reserved for the M5 heat wave; no M4 reader. */
  readonly fuelDry?: number;
  /** Visibility haze floor 0..1 for the veil (0 = clear). Read by smoke.ts. */
  readonly visibility?: number;
}

export const NEUTRAL_EFFECT = { wind: 1, fuelDry: 0, visibility: 0 } as const satisfies Required<WeatherEffect>;
type EffectChannel = keyof typeof NEUTRAL_EFFECT;
const CHANNELS = ['wind', 'fuelDry', 'visibility'] as const satisfies readonly EffectChannel[];

/** The current blended effect (every channel set). Mutated in place by `stepWeather`. */
export type CurrentEffect = { -readonly [K in EffectChannel]: number };

interface ShiftRules {
  /** The effect at full strength. */
  readonly peak: WeatherEffect;
  /** Ramp in (s). */
  readonly rampS: number;
  /** Ramp out (s). Gusts hit fast and die slowly (M4.9 audit §3.11). */
  readonly rampOutS: number;
  /** Hold at full strength (s), drawn in [holdMinS, holdMaxS). */
  readonly holdMinS: number;
  readonly holdMaxS: number;
  /** Relative odds of this kind being picked. */
  readonly weight: number;
}

export const SHIFT_RULES = {
  gust: { peak: { wind: 1.5 }, rampS: 1.2, rampOutS: 3, holdMinS: 8, holdMaxS: 12, weight: 1 },
  lull: { peak: { wind: 0.3 }, rampS: 1.5, rampOutS: 1.5, holdMinS: 8, holdMaxS: 12, weight: 1 },
} as const satisfies Record<WindShiftKind, ShiftRules>;

interface Shift {
  kind: WindShiftKind;
  phase: WindPhase;
  t: number;
  holdS: number;
}

export interface WeatherState {
  /** Own stream (derived from the seed) so the world RNG's draw order is untouched. */
  readonly rng: Rng;
  /** Seconds until the next warning; null until the run reaches WEATHER.FROM_M. */
  untilNext: number | null;
  shift: Shift | null;
  /** This step's blended effect (NEUTRAL_EFFECT when no shift is active). */
  readonly effect: CurrentEffect;
}

export function createWeather(seed: number): WeatherState {
  return { rng: deriveRng(seed, 'weather'), untilNext: null, shift: null, effect: { ...NEUTRAL_EFFECT } };
}

function pickKind(rng: Rng): WindShiftKind {
  let total = 0;
  for (const k of WIND_SHIFT_KINDS) total += SHIFT_RULES[k].weight;
  let r = rng.next() * total;
  for (const k of WIND_SHIFT_KINDS) {
    r -= SHIFT_RULES[k].weight;
    if (r < 0) return k;
  }
  return WIND_SHIFT_KINDS[WIND_SHIFT_KINDS.length - 1] ?? 'gust';
}

/** Length of the active phase: ramp in + hold + ramp out. */
function activeS(s: Shift): number {
  const r = SHIFT_RULES[s.kind];
  return r.rampS + s.holdS + r.rampOutS;
}

/** Advance the schedule. Emits `windWarning`, then `windShift` WARN_S later, then `windSettled`. */
export function stepWeather(w: WeatherState, distance: number, dt: number, events: GameEvent[]): void {
  advance(w, distance, dt, events);
  blendEffect(w);
}

function advance(w: WeatherState, distance: number, dt: number, events: GameEvent[]): void {
  if (w.untilNext === null) {
    if (distance < WEATHER.FROM_M) return;
    w.untilNext = w.rng.range(WEATHER.FIRST_MIN_S, WEATHER.FIRST_MAX_S);
  }
  const s = w.shift;
  if (!s) {
    w.untilNext -= dt;
    if (w.untilNext > 0) return;
    const kind = pickKind(w.rng);
    const rules = SHIFT_RULES[kind];
    w.shift = { kind, phase: 'warning', t: 0, holdS: w.rng.range(rules.holdMinS, rules.holdMaxS) };
    events.push({ type: 'windWarning', kind });
    return;
  }
  s.t += dt;
  if (s.phase === 'warning') {
    if (s.t < WEATHER.WARN_S) return;
    s.phase = 'active';
    s.t -= WEATHER.WARN_S;
    events.push({ type: 'windShift', kind: s.kind });
    return;
  }
  if (s.t < activeS(s)) return;
  w.shift = null;
  w.untilNext = w.rng.range(WEATHER.EVERY_MIN_S, WEATHER.EVERY_MAX_S);
  events.push({ type: 'windSettled' });
}

const smooth = (x: number): number => {
  const k = Math.min(1, Math.max(0, x));
  return k * k * (3 - 2 * k);
};

/** 0..1 strength of a shift: 0 while warning, ramps in, holds at 1, ramps out. */
function shiftEnvelope(kind: WindShiftKind, phase: WindPhase, t: number, holdS: number): number {
  if (phase === 'warning') return 0;
  const { rampS, rampOutS } = SHIFT_RULES[kind];
  return Math.min(smooth(t / rampS), smooth((rampS + holdS + rampOutS - t) / rampOutS));
}

/** Lerp every channel from neutral to the shift's peak by its envelope. */
function blendEffect(w: WeatherState): void {
  const s = w.shift;
  const e = s ? shiftEnvelope(s.kind, s.phase, s.t, s.holdS) : 0;
  const peak: WeatherEffect = s ? SHIFT_RULES[s.kind].peak : NEUTRAL_EFFECT;
  for (const c of CHANNELS) {
    const n = NEUTRAL_EFFECT[c];
    w.effect[c] = n + ((peak[c] ?? n) - n) * e;
  }
}

/** The base wind scaled by the current effect. */
export function effectiveWind(base: number, w: WeatherState): number {
  return base * w.effect.wind;
}

export function windTrend(w: WeatherState): WindTrend | null {
  const s = w.shift;
  return s ? { kind: s.kind, phase: s.phase, t: s.t } : null;
}
