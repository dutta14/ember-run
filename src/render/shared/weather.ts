import { SHIFT_RULES, WEATHER } from '../../config/rules/fire';
import { smoothstep } from './palette';
import { effectiveWind, windTrend, type WeatherState } from '../../sim/weather';
import { WEATHER_MOTION } from '../../config/look/motion';

/**
 * M4 A10/A11 render-side weather (design spec §5, §6): uniform-only anticipation of a wind shift and the eased
 * smoke that drives the veil. Per-kind numbers live in one table so M5 weathers are new rows.
 */
interface Anticipation {
  /** Extra tree/grass sway at the end of the 4 s warning (×(1 + sway)). */
  sway: number;
  /** Extra smoke shear at the end of the warning (×(1 + shear)): gusts lean the columns, lulls stand them up. */
  shear: number;
  /** Extra downwind tuft lean (rad) at the end of the warning and at the peak of the active shift. */
  leanWarn: number;
  leanActive: number;
}

export interface WeatherVisual {
  /** Signed wind for sway (trees, grass, backdrop, clouds): the effective wind, led by the warning. */
  windVis: number;
  /** Signed wind for smoke shear. */
  smokeWind: number;
  /** Extra downwind tuft lean (rad, unsigned). */
  grassLean: number;
  /** Eased visibility smoke 0..1 (fog veil). */
  smoke: number;
}

export function createWeatherVisual(): WeatherVisual {
  return { windVis: 1, smokeWind: 1, grassLean: 0, smoke: 0 };
}

const easeInOutSine = (x: number): number => 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, Math.max(0, x)));

/**
 * Anticipation weight 0..1 of the current shift: rises over the warning, then fades over the sim ramp so the
 * effective wind takes over without a dip (the ramp-out and settle come from the sim envelope itself).
 */
function anticipationW(w: WeatherState): number {
  const tr = windTrend(w);
  if (!tr) return 0;
  if (tr.phase === 'warning') return easeInOutSine(tr.t / WEATHER.WARN_S);
  return 1 - Math.min(1, tr.t / SHIFT_RULES[tr.kind].rampS);
}

/** Write this frame's weather visuals from the sim (`base` = director wind, `simSmoke` = snapshot smoke). */
export function applyWeather(out: WeatherVisual, w: WeatherState, base: number, simSmoke: number, dt: number, reducedFlash: boolean): void {
  const ratio = effectiveWind(1, w);
  const tr = windTrend(w);
  const a: Anticipation | null = tr ? WEATHER_MOTION.ANTICIPATION[tr.kind] : null;
  const k = anticipationW(w);
  if (a && tr) {
    const pick = a.sway >= 0 ? Math.max : Math.min;
    out.windVis = base * pick(ratio, 1 + a.sway * k);
    out.smokeWind = base * pick(ratio, 1 + a.shear * k);
    const mult: number = SHIFT_RULES[tr.kind].peak.wind;
    const progress = tr.phase === 'active' && mult !== 1 ? Math.min(1, Math.max(0, (ratio - 1) / (mult - 1))) : 0;
    out.grassLean = Math.max(a.leanWarn * k, a.leanActive * progress);
  } else {
    out.windVis = base * ratio;
    out.smokeWind = base * ratio;
    out.grassLean = 0;
  }
  const target = Math.min(1, Math.max(0, simSmoke));
  let next = out.smoke + (target - out.smoke) * (1 - Math.exp(-dt / WEATHER_MOTION.SMOKE_TAU));
  if (reducedFlash) next = out.smoke + Math.max(-WEATHER_MOTION.SMOKE_SLEW_RF * dt, Math.min(WEATHER_MOTION.SMOKE_SLEW_RF * dt, next - out.smoke));
  out.smoke = next;
}

/** Actor halo floor in smoke: on from s 0.35 to full at 0.6, even when the fire is far (design spec §6). */
export function smokeHaloAlpha(smoke: number): number {
  return smoothstep(0.35, 0.6, smoke);
}
