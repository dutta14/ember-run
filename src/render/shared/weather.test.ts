import { SIM } from '../../config/rules/engine';
import type { GameEvent } from '../../sim/types';
import { createWeather, stepWeather, windTrend, type WeatherState } from '../../sim/weather';
import { applyWeather, createWeatherVisual } from './weather';

/** Step the sim weather until its trend matches, recording the visual wind each step. */
function trace(w: WeatherState, seconds: number): { phase: string; kind: string; windVis: number; smokeWind: number }[] {
  const events: GameEvent[] = [];
  const v = createWeatherVisual();
  const out: { phase: string; kind: string; windVis: number; smokeWind: number }[] = [];
  for (let i = 0; i < Math.round(seconds / SIM.DT); i++) {
    events.length = 0;
    stepWeather(w, 500, SIM.DT, events);
    applyWeather(v, w, 2, 0, SIM.DT, false);
    const tr = windTrend(w);
    out.push({ phase: tr?.phase ?? 'none', kind: tr?.kind ?? 'none', windVis: v.windVis, smokeWind: v.smokeWind });
  }
  return out;
}

describe('render weather visuals', () => {
  it('leads a gust with more sway during the warning and a lull with less, without a dip into the shift', () => {
    const rows = trace(createWeather(3), 400);
    for (const kind of ['gust', 'lull'] as const) {
      const warnEnd = rows.findIndex((r, i) => r.kind === kind && r.phase === 'active' && rows[i - 1]?.phase === 'warning');
      expect(warnEnd).toBeGreaterThan(0);
      const lastWarn = rows[warnEnd - 1];
      const firstWarn = rows.findIndex((r, i) => i < warnEnd && r.kind === kind && r.phase === 'warning');
      const start = rows[firstWarn];
      if (!lastWarn || !start) throw new Error('no warning');
      if (kind === 'gust') expect(lastWarn.windVis).toBeGreaterThan(start.windVis * 1.3);
      else expect(lastWarn.smokeWind).toBeLessThan(start.smokeWind * 0.3);
      // Continuous across the warning → active edge (no sudden drop back to base).
      const first = rows[warnEnd];
      if (!first) throw new Error('no active');
      expect(Math.abs(first.windVis - lastWarn.windVis)).toBeLessThan(0.1);
    }
  });

  it('eases the smoke (τ 0.6 s) and slew-limits it under reduced flash', () => {
    const w = createWeather(1);
    const a = createWeatherVisual();
    const b = createWeatherVisual();
    applyWeather(a, w, 2, 1, 0.6, false);
    applyWeather(b, w, 2, 1, 0.6, true);
    expect(a.smoke).toBeCloseTo(1 - Math.exp(-1), 5);
    expect(b.smoke).toBeCloseTo(0.25 * 0.6, 5);
  });
});
