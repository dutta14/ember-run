import { ACTOR_ART } from '../../../config/look/actors/shared';
import { hexLin, luminance, smoothstep, type Rgb } from '../colorMath';
import type { LookMood, LookParams, LookSpec } from './types';

/**
 * Pure mood → look blend (actor-fidelity-spec §2). No three.js objects, so it is unit-tested directly.
 * Runs per family per frame: config colours are linearised once per change (`lins`) and per-spec values once per spec,
 * and `lookParams` writes into a caller-owned scratch, so the steady state allocates nothing.
 */

const L = ACTOR_ART.LOOK;

/** WCAG contrast ratio of two relative luminances. */
const contrast = (a: number, b: number): number => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
function mixRgbTo(out: Rgb, a: Readonly<Rgb>, b: Readonly<Rgb>, t: number): Rgb {
  out[0] = mix(a[0], b[0], t);
  out[1] = mix(a[1], b[1], t);
  out[2] = mix(a[2], b[2], t);
  return out;
}
type Row3 = readonly [number, number, number];
type ColRow = readonly [Rgb, Rgb, Rgb];
const linRow = (r: Row3): ColRow => [hexLin(r[0]), hexLin(r[1]), hexLin(r[2])];
/** The config colours, linearised; re-built only when one of their hexes changes (decision 28: live, no per-frame allocation). */
interface LinCols {
  warm: ColRow;
  cool: ColRow;
  smokeWarm: Rgb;
  smokeCool: Rgb;
  soakCool: Rgb;
  backlitL: number;
}
let linKey: readonly number[] = [];
let linCols: LinCols | null = null;
function lins(): LinCols {
  const w = L.warm.col;
  const c = L.cool.col;
  const k = linKey;
  if (!linCols || w[0] !== k[0] || w[1] !== k[1] || w[2] !== k[2] || c[0] !== k[3] || c[1] !== k[4] || c[2] !== k[5] || L.smoke.warm !== k[6] || L.smoke.cool !== k[7] || L.soak.cool !== k[8] || L.backlit.col !== k[9]) {
    linKey = [w[0], w[1], w[2], c[0], c[1], c[2], L.smoke.warm, L.smoke.cool, L.soak.cool, L.backlit.col];
    linCols = { warm: linRow(w), cool: linRow(c), smokeWarm: hexLin(L.smoke.warm), smokeCool: hexLin(L.smoke.cool), soakCool: hexLin(L.soak.cool), backlitL: luminance(hexLin(L.backlit.col)) };
  }
  return linCols;
}

/** Blend a [calm, approaching, crown] row by nearness: calm holds to 0.15, approach by 0.45, crown by 0.8. */
function row(r: Row3, n: number): number {
  return mix(mix(r[0], r[1], smoothstep(0.15, 0.45, n)), r[2], smoothstep(0.5, 0.8, n));
}
function rowColTo(out: Rgb, r: ColRow, n: number): Rgb {
  mixRgbTo(out, r[0], r[1], smoothstep(0.15, 0.45, n));
  return mixRgbTo(out, out, r[2], smoothstep(0.5, 0.8, n));
}

/**
 * R1 contour colour: the coat × k (linear), scaled down so its luminance never exceeds maxL. A white coat
 * gives a warm dark grey, never a white line or pure black ink.
 */
export function contourColor(coat: Readonly<Rgb>, k: number = L.contour.k[0], out: Rgb = [0, 0, 0]): Rgb {
  out[0] = coat[0] * k;
  out[1] = coat[1] * k;
  out[2] = coat[2] * k;
  const y = luminance(out);
  if (y <= L.contour.maxL || y <= 0) return out;
  const s = L.contour.maxL / y;
  out[0] *= s;
  out[1] *= s;
  out[2] *= s;
  return out;
}

/** Per-spec constants for the contrast prediction, computed on first use (specs are long-lived objects). */
interface SpecLums {
  coatL: number;
  lineL: number;
}
const SPEC_LUMS = new WeakMap<LookSpec, SpecLums>();
function specLums(spec: LookSpec): SpecLums {
  let v = SPEC_LUMS.get(spec);
  if (!v) {
    const coat = hexLin(spec.coat);
    v = { coatL: luminance(coat), lineL: luminance(contourColor(coat)) };
    SPEC_LUMS.set(spec, v);
  }
  return v;
}

/** Background luminance with no sensor reading (Low tier): the measured-curve fallback by n and s. */
function fallbackBgL(n: number, s: number): number {
  const [calm, fire, smoke] = L.fireBgL;
  return mix(mix(calm, fire, smoothstep(0.2, 0.9, n)), smoke, smoothstep(L.smoke.s[0], L.smoke.s[1], s) * 0.6);
}

/** Best predicted contrast of body, contour and backlit edge against `bgL` (R5b trigger). */
function predictedContrast(spec: LookSpec, n: number, bgL: number, backlit: number, lift = 0): number {
  const { coatL, lineL } = specLums(spec);
  const bodyL = coatL * (mix(L.bodyLight[0], L.bodyLight[1], smoothstep(0.2, 0.9, n)) + lift);
  const edgeL = Math.min(1, lins().backlitL * (backlit / L.backlit.max) * 0.6);
  return Math.max(contrast(bodyL, bgL), contrast(lineL, bgL), backlit > 0 ? contrast(edgeL, bgL) : 0);
}

/** R5b with hysteresis: switches on below `on`, off above `off`, and holds its state in between. */
export function backdropWanted(c: number, wasOn: boolean): boolean {
  if (c < L.backdrop.on) return true;
  if (c > L.backdrop.off) return false;
  return wasOn;
}

/** A fresh `LookParams` to use as `lookParams`' scratch output. */
export function newLookParams(): LookParams {
  return { contourPx: 0, contourAlpha: 0, warmCol: [0, 0, 0], warmPow: 1, warmI: 0, coolCol: [0, 0, 0], coolPow: 1, coolI: 0, lift: 0, contourK: 0, legI: 0, backlit: 0, backdrop: 0, shadowA: 0, smokeK: 0 };
}

/** Resolve the look for one mood into `out` (a fresh object by default). `backdropOn` is the previous hysteresis state. */
export function lookParams(spec: LookSpec, mood: LookMood, backdropOn = false, out: LookParams = newLookParams()): LookParams {
  const { n, s, soak } = mood;
  const sk = smoothstep(L.smoke.s[0], L.smoke.s[1], s);
  const px = spec.contour === 'large' ? L.contour.px : L.contour.pxSmall;
  const fireK = smoothstep(0.15, 0.5, n);

  const lc = lins();
  mixRgbTo(out.warmCol, rowColTo(out.warmCol, lc.warm, n), lc.smokeWarm, sk);
  const warmPow = Math.max(1, mix(row(L.warm.pow, n), L.smoke.warmPow, sk));
  let warmI = mix(row(L.warm.i, n), Math.max(row(L.warm.i, n), L.smoke.warmI * fireK), sk);
  mixRgbTo(out.coolCol, rowColTo(out.coolCol, lc.cool, n), lc.smokeCool, sk);
  let coolPow = mix(row(L.cool.pow, n), L.smoke.coolPow, sk);
  let coolI = mix(row(L.cool.i, n), L.smoke.coolI, sk);
  if (soak > 0) {
    warmI *= mix(1, L.soak.warmK, soak);
    mixRgbTo(out.coolCol, out.coolCol, lc.soakCool, soak);
    coolPow = mix(coolPow, L.soak.coolPow, soak);
    coolI = mix(coolI, L.soak.coolI, soak);
  }

  const bgL = mood.bgL ?? fallbackBgL(n, s);
  const backlit = L.backlit.max * smoothstep(L.backlit.bgL[0], L.backlit.bgL[1], bgL);
  const sl = spec.lift ?? L.lift;
  const lift = Math.min(L.liftMax, typeof sl === 'number' ? sl : mix(sl[0], sl[1], fireK));
  // Every mood (art review §3.4 overrides spec §2.4's "never in calm"): α 0.3 in calm up to 0.6 in fire/smoke.
  const stakes = Math.max(fireK, sk);
  const on = backdropWanted(predictedContrast(spec, n, bgL, backlit, lift), backdropOn);

  out.contourPx = mix(px[0], px[1], fireK);
  out.contourAlpha = mix(L.contour.alpha[0], L.contour.alpha[1], smoothstep(0, 0.5, n));
  out.warmPow = warmPow;
  out.warmI = warmI;
  out.coolPow = coolPow;
  out.coolI = coolI;
  out.lift = lift;
  out.contourK = mix(L.contour.k[0], L.contour.k[1], fireK);
  out.legI = mix(L.leg.i[0], L.leg.i[1], fireK);
  out.backlit = backlit;
  out.backdrop = on ? mix(L.backdrop.a[0], L.backdrop.a[1], stakes) : 0;
  out.shadowA = mix(L.shadow.a[0], L.shadow.a[1], fireK);
  out.smokeK = sk;
  return out;
}

/** Exponential approach with separate rise and fall times (seconds); never pops. */
export function fade(cur: number, target: number, dt: number, upS: number, downS: number): number {
  const tau = target > cur ? upS : downS;
  if (tau <= 0) return target;
  return cur + (target - cur) * (1 - Math.exp(-dt / (tau / 3)));
}

/** R4: contact shadow scale and α multipliers for an airborne actor `h` units above the ground. */
export function airborneShadow(h: number, out: { scale: number; alpha: number } = { scale: 1, alpha: 1 }): { scale: number; alpha: number } {
  const k = Math.max(0, h);
  // `out`: a caller-owned scratch so the per-actor, per-frame call allocates nothing (M4.5 A2 code review).
  out.scale = 1 / (1 + 1.5 * k);
  out.alpha = 1 / (1 + 3 * k);
  return out;
}
