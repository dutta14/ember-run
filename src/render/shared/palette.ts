/** Colour maths and the fire-nearness atmosphere (design spec §A2). Pure: no Pixi. */
import type { BiomePresentation } from '../../biomes/presentation';
import { PALETTE } from '../../config/look/palette';

export type RGB = number; // 0xRRGGBB

export function mix(a: RGB, b: RGB, t: number): RGB {
  const k = t < 0 ? 0 : t > 1 ? 1 : t;
  const ar = (a >> 16) & 255,
    ag = (a >> 8) & 255,
    ab = a & 255;
  const br = (b >> 16) & 255,
    bg = (b >> 8) & 255,
    bb = b & 255;
  return (
    (Math.round(ar + (br - ar) * k) << 16) | (Math.round(ag + (bg - ag) * k) << 8) | Math.round(ab + (bb - ab) * k)
  );
}

/** a → b over n ∈ [0, 0.5], b → c over n ∈ [0.5, 1]. */
export function lerp3(a: RGB, b: RGB, c: RGB, n: number): RGB {
  return n <= 0.5 ? mix(a, b, n * 2) : mix(b, c, (n - 0.5) * 2);
}

export function smoothstep(e0: number, e1: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

export function cssHex(c: RGB): string {
  return `#${c.toString(16).padStart(6, '0')}`;
}

export interface Atmosphere {
  n: number;
  skyTop: RGB;
  skyMid: RGB;
  skyHorizon: RGB;
  layers: [RGB, RGB, RGB, RGB];
  haze: RGB;
  hazeAmount: number;
  hazeBackAlpha: number;
  hazeFrontAlpha: number;
  vignetteAlpha: number;
  groundBody: RGB;
  groundTop: RGB;
  grass: RGB;
  water: RGB;
  waterLine: RGB;
  waterDash: RGB;
  waterDashAlpha: number;
  foliage: RGB;
  trunk: RGB;
  shrub: RGB;
}

const tc = (pair: readonly [number, number], nt: number): RGB => mix(pair[0], pair[1], nt / 0.6);

/** The M1 palette tables of one biome (or the frame's mix). */
type AtmosPalette = BiomePresentation['ATMOS'];

/** All derived colours for a frame at nearness n from the biome palette `pal` (writes into `out` to avoid allocation). */
export function atmosphere(n: number, pal: AtmosPalette, out?: Atmosphere): Atmosphere {
  const H = pal.haze;
  const haze = lerp3(H[0], H[1], H[2], n);
  const hazeAmount = 0.15 + 0.45 * n;
  const layer = (i: 0 | 1 | 2 | 3): RGB => {
    const p = pal.parallax[i];
    return mix(lerp3(p[0], p[1], p[2], n), haze, hazeAmount * PALETTE.DEPTH_WEIGHT[i]);
  };
  const nt = n * 0.6;
  const S = pal.sky;
  const T = pal.terrain;
  const a: Atmosphere = out ?? ({ layers: [0, 0, 0, 0] } as unknown as Atmosphere);
  a.n = n;
  a.skyTop = lerp3(S.top[0], S.top[1], S.top[2], n);
  a.skyMid = lerp3(S.mid[0], S.mid[1], S.mid[2], n);
  a.skyHorizon = lerp3(S.horizon[0], S.horizon[1], S.horizon[2], n);
  a.layers[0] = layer(0);
  a.layers[1] = layer(1);
  a.layers[2] = layer(2);
  a.layers[3] = layer(3);
  a.haze = haze;
  a.hazeAmount = hazeAmount;
  a.hazeBackAlpha = 0.04 + 0.18 * n;
  a.hazeFrontAlpha = 0.1 * n;
  a.vignetteAlpha = smoothstep(0.3, 1.0, n) * 0.45;
  a.groundBody = tc(T.groundBody, nt);
  a.groundTop = tc(T.groundTop, nt);
  a.grass = tc(T.grass, nt);
  a.water = tc(T.water, nt);
  a.waterLine = tc(T.waterLine, nt);
  a.waterDash = tc(T.waterDash, nt);
  a.waterDashAlpha = 0.8 - (0.2 * nt) / 0.6;
  a.foliage = tc(T.foliage, nt);
  a.trunk = tc(T.trunk, nt);
  a.shrub = tc(T.shrub, nt);
  return a;
}

/** Fire-nearness from the gap between fox and front (before smoothing). */
export function nearnessFromGap(gap: number, range = 90): number {
  return Math.min(1, Math.max(0, 1 - gap / range));
}

export const LUT_SIZE = 64;
export const FLAME_LUT_COLOR = new Uint32Array(LUT_SIZE);
export const FLAME_LUT_ALPHA = new Float32Array(LUT_SIZE);
export const FLAME_LUT_SCALE = new Float32Array(LUT_SIZE);

(function buildFlameLut() {
  for (let i = 0; i < LUT_SIZE; i++) {
    const tt = i / (LUT_SIZE - 1);
    let k = 0;
    while (k < PALETTE.FLAME_KEYS.length - 2 && (PALETTE.FLAME_KEYS[k + 1]?.[0] ?? 1) < tt) k++;
    const a = PALETTE.FLAME_KEYS[k];
    const b = PALETTE.FLAME_KEYS[k + 1];
    if (!a || !b) continue;
    const u = (tt - a[0]) / (b[0] - a[0] || 1);
    FLAME_LUT_COLOR[i] = mix(a[1], b[1], u);
    FLAME_LUT_ALPHA[i] = a[2] + (b[2] - a[2]) * u;
    FLAME_LUT_SCALE[i] = a[3] + (b[3] - a[3]) * u;
  }
})();
