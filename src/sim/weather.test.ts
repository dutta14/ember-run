import { PINE_FIRE } from '../biomes/pine/fire';
import { SIM } from '../config/rules/engine';
import { SHIFT_RULES, WEATHER } from '../config/rules/fire';
import { FireGrid } from './fire';
import { createRng } from '../kernel/rng';
import { flatTerrain } from './testHelpers';
import type { GameEvent } from './types';
import { createWeather, effectiveWind, NEUTRAL_EFFECT, stepWeather, windTrend, type WeatherState } from './weather';

const DT = SIM.DT;

interface Logged {
  t: number;
  e: GameEvent;
}

/** Step at a fixed distance and log every event with its time. */
function run(w: WeatherState, seconds: number, distance = 500): Logged[] {
  const out: Logged[] = [];
  const events: GameEvent[] = [];
  const n = Math.round(seconds / DT);
  for (let i = 1; i <= n; i++) {
    events.length = 0;
    stepWeather(w, distance, DT, events);
    for (const e of events) out.push({ t: i * DT, e });
  }
  return out;
}

describe('weather schedule', () => {
  it('never shifts before 350 m', () => {
    const w = createWeather(1);
    expect(run(w, 600, WEATHER.FROM_M - 1)).toEqual([]);
    expect(w.untilNext).toBeNull();
    expect(effectiveWind(3, w)).toBe(3);
  });

  it('is deterministic per seed and differs across seeds', () => {
    const a = run(createWeather(42), 400);
    const b = run(createWeather(42), 400);
    const c = run(createWeather(43), 400);
    expect(a.length).toBeGreaterThan(3);
    expect(a).toEqual(b);
    expect(a).not.toEqual(c);
  });

  it('warns exactly WARN_S before the wind changes, then settles, in order', () => {
    const log = run(createWeather(7), 600);
    const types = log.map((l) => l.e.type);
    expect(types.slice(0, 3)).toEqual(['windWarning', 'windShift', 'windSettled']);
    for (let i = 0; i + 1 < log.length; i += 3) {
      const warn = log[i];
      const shift = log[i + 1];
      if (!warn || !shift || warn.e.type !== 'windWarning' || shift.e.type !== 'windShift') throw new Error('bad order');
      expect(shift.e.kind).toBe(warn.e.kind);
      expect(shift.t - warn.t).toBeCloseTo(WEATHER.WARN_S, 1);
    }
  });

  it('spaces shifts 50–90 s apart and starts the first one soon after 350 m', () => {
    const log = run(createWeather(3), 1200);
    const warns = log.filter((l) => l.e.type === 'windWarning');
    const settles = log.filter((l) => l.e.type === 'windSettled');
    const first = warns[0];
    expect(first).toBeDefined();
    expect(first?.t).toBeGreaterThanOrEqual(WEATHER.FIRST_MIN_S - DT);
    expect(first?.t).toBeLessThanOrEqual(WEATHER.FIRST_MAX_S + DT);
    for (let i = 1; i < warns.length; i++) {
      const gap = (warns[i]?.t ?? 0) - (settles[i - 1]?.t ?? 0);
      expect(gap).toBeGreaterThanOrEqual(WEATHER.EVERY_MIN_S - DT);
      expect(gap).toBeLessThanOrEqual(WEATHER.EVERY_MAX_S + DT);
    }
  });

  it('picks both kinds over a long run', () => {
    const kinds = new Set(run(createWeather(11), 3000).flatMap((l) => (l.e.type === 'windWarning' ? [l.e.kind] : [])));
    expect(kinds).toEqual(new Set(['gust', 'lull']));
  });

  it('freezes while not stepped (pause) and resumes with the time left', () => {
    const w = createWeather(5);
    const log = run(w, 400);
    const warnT = log.find((l) => l.e.type === 'windWarning')?.t ?? 0;
    const w2 = createWeather(5);
    run(w2, warnT + 1);
    expect(windTrend(w2)?.phase).toBe('warning');
    const t = windTrend(w2)?.t ?? 0;
    const after = run(w2, WEATHER.WARN_S - t + DT);
    expect(after[0]?.e.type).toBe('windShift');
  });
});

/** A weather state already in a given shift (white box: the schedule is tested above). */
function inShift(kind: 'gust' | 'lull', holdS = 10): WeatherState {
  const w = createWeather(1);
  w.untilNext = 0;
  w.shift = { kind, phase: 'warning', t: 0, holdS };
  return w;
}

describe('effectiveWind', () => {
  it('keeps the base wind during the warning', () => {
    const w = inShift('gust');
    run(w, WEATHER.WARN_S - 0.5);
    expect(windTrend(w)?.phase).toBe('warning');
    expect(effectiveWind(3, w)).toBe(3);
  });

  it('ramps a gust to ×1.5 over 1.2 s and holds it', () => {
    const w = inShift('gust', 10);
    run(w, WEATHER.WARN_S + 0.6);
    const mid = effectiveWind(3, w);
    expect(mid).toBeGreaterThan(3);
    expect(mid).toBeLessThan(3 * 1.5);
    run(w, 0.6);
    expect(effectiveWind(3, w)).toBeCloseTo(3 * SHIFT_RULES.gust.peak.wind, 5);
    run(w, 9.9);
    expect(effectiveWind(3, w)).toBeCloseTo(3 * 1.5, 5);
  });

  it('lets a gust die more slowly than it rises (1.2 s in, 3 s out)', () => {
    const w = inShift('gust', 10);
    const outStart = WEATHER.WARN_S + SHIFT_RULES.gust.rampS + 10;
    run(w, outStart + 1.2);
    expect(effectiveWind(1, w)).toBeGreaterThan(1.3);
    const log = run(w, 1.8);
    expect(effectiveWind(1, w)).toBeLessThan(1.01);
    expect(log.some((l) => l.e.type === 'windSettled')).toBe(true);
  });

  it('drops a lull to ×0.3 and returns to base when settled', () => {
    const w = inShift('lull', 8);
    run(w, WEATHER.WARN_S + 1.5 + 4);
    expect(effectiveWind(4, w)).toBeCloseTo(4 * SHIFT_RULES.lull.peak.wind, 5);
    const log = run(w, 8);
    expect(log.some((l) => l.e.type === 'windSettled')).toBe(true);
    expect(effectiveWind(4, w)).toBe(4);
    expect(windTrend(w)).toBeNull();
  });

  it('blends only the channels a row sets; the rest stay neutral', () => {
    const w = inShift('gust');
    run(w, WEATHER.WARN_S + 3);
    expect(w.effect).toEqual({ ...NEUTRAL_EFFECT, wind: expect.closeTo(1.5, 5) });
  });

  it('keeps the sign of a negative wind', () => {
    const w = inShift('gust');
    run(w, WEATHER.WARN_S + 3);
    expect(effectiveWind(-2, w)).toBeCloseTo(-3, 5);
  });
});

describe('wind shifts and the fire front', () => {
  function frontAfter(wind: number): number {
    const t = flatTerrain(9, 400);
    const fire = new FireGrid(t, PINE_FIRE);
    fire.setWindow(t.minCol, 300);
    fire.ignite(10, 0);
    const rng = createRng(9);
    for (let i = 0; i < 20 / DT; i++) fire.step(DT, wind, 1, rng);
    return fire.frontX;
  }

  it('runs faster in a gust and slower in a lull than with base wind (same seed)', () => {
    const base = 3;
    const gust = inShift('gust');
    run(gust, WEATHER.WARN_S + 3);
    const lull = inShift('lull');
    run(lull, WEATHER.WARN_S + 3);
    const fBase = frontAfter(base);
    expect(frontAfter(effectiveWind(base, gust))).toBeGreaterThan(fBase);
    expect(frontAfter(effectiveWind(base, lull))).toBeLessThan(fBase);
  });
});
