/** Colour maths and the fire-nearness atmosphere (design spec §A2). Pure: no Pixi. */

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

export const SKY = {
  top: [0x1d3b4a, 0x3a2f3a, 0x2a0f12],
  mid: [0x5f8a8b, 0xb0603a, 0x8a2a1c],
  horizon: [0xf2c28b, 0xffb05a, 0xff7a2e],
} as const;

export const PARALLAX = [
  [0x6f8f95, 0xa06a55, 0x7a3a30],
  [0x4f7076, 0x7d4a3c, 0x5e2a26],
  [0x35555a, 0x55342f, 0x431e1d],
  [0x24403f, 0x3a2622, 0x2e1414],
] as const;

export const HAZE = [0xcfd8cf, 0xe0a070, 0xb8583a] as const;
export const DEPTH_WEIGHT = [1.0, 0.75, 0.5, 0.3] as const;

/** Terrain colours: [calm, fire-near at nt = 0.6]. */
export const TERRAIN_COLORS = {
  groundBody: [0x2f4a3a, 0x3a2a20],
  groundTop: [0x5b7a4f, 0x7a5a36],
  grass: [0x6f8f5c, 0x93703f],
  water: [0x3f8fa0, 0x3f7f8f],
  waterLine: [0xbfeaf0, 0xd8d0c0],
  waterDash: [0xdff6f8, 0xffd9b0],
  foliage: [0x2b4a3c, 0x33241e],
  trunk: [0x3a2c22, 0x2a1c16],
  shrub: [0x3d5a3f, 0x4a3324],
} as const;

export const FIXED = {
  ashBody: 0x1c1a1b,
  /** §4.1b: burnt ground reads as grey-white ash (was near-black, which read as "no ash"). */
  ashTop: 0xb6afa5,
  ashFloor: 0x8c857c,
  stubble: 0x141110,
  ashSpeck: 0x8a837c,
  smolder: 0xff7a2e,
  charcoal: 0x1b1716,
  burnTint: 0xff8a3d,
  fox: 0xe07a3a,
  foxCream: 0xf6e6d2,
  foxDark: 0x3a241a,
  foxTailTip: 0xfbf3e8,
  ink: 0x1a120d,
  rim: 0xffb36b,
  soak: 0x8fd3dc,
  droplet: 0xbfe9ef,
  rabbit: 0xd8c8b0,
  rabbitBelly: 0xefe6d8,
  rabbitEar: 0xe7b7a8,
  rabbitTail: 0xfbf6ee,
  emberCore: 0xfff1c2,
  emberGlow: 0xff9a3d,
  emberFade: 0xc2562a,
  driftCore: 0xffd27a,
  driftLine: 0xfff3d6,
  driftGlow: 0xff8a3d,
  plate: 0x0d161c,
  plateInk: 0xf5efe4,
  coolRing: 0x8fd3dc,
  hotRing: 0xffb36b,
  dangerRing: 0xff6a3d,
  failedRing: 0x9a948c,
  sweep: 0xfff3d6,
  spark0: 0xffd27a,
  spark1: 0xff6a2a,
  smokeDark: 0x2b2224,
  smokeWarm: 0x6b4a3e,
  smolderSmoke: 0x8a837c,
  frontGlow: 0xff6a2a,
  frontCore: 0xffd27a,
  vignette: 0x1a0806,
  waterSparkle: 0xdff6f8,
  // M4 T1 (design spec §1, §2): the deer coat and the parent owl's back are the only new actor colours.
  deerCoat: 0xbc9a72,
  owlBack: 0x6a4a36,
} as const;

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

/** All derived colours for a frame at nearness n (writes into `out` to avoid allocation). */
export function atmosphere(n: number, out?: Atmosphere): Atmosphere {
  const haze = lerp3(HAZE[0], HAZE[1], HAZE[2], n);
  const hazeAmount = 0.15 + 0.45 * n;
  const layer = (i: 0 | 1 | 2 | 3): RGB => {
    const p = PARALLAX[i];
    return mix(lerp3(p[0], p[1], p[2], n), haze, hazeAmount * DEPTH_WEIGHT[i]);
  };
  const nt = n * 0.6;
  const a: Atmosphere = out ?? ({ layers: [0, 0, 0, 0] } as unknown as Atmosphere);
  a.n = n;
  a.skyTop = lerp3(SKY.top[0], SKY.top[1], SKY.top[2], n);
  a.skyMid = lerp3(SKY.mid[0], SKY.mid[1], SKY.mid[2], n);
  a.skyHorizon = lerp3(SKY.horizon[0], SKY.horizon[1], SKY.horizon[2], n);
  a.layers[0] = layer(0);
  a.layers[1] = layer(1);
  a.layers[2] = layer(2);
  a.layers[3] = layer(3);
  a.haze = haze;
  a.hazeAmount = hazeAmount;
  a.hazeBackAlpha = 0.04 + 0.18 * n;
  a.hazeFrontAlpha = 0.1 * n;
  a.vignetteAlpha = smoothstep(0.3, 1.0, n) * 0.45;
  a.groundBody = tc(TERRAIN_COLORS.groundBody, nt);
  a.groundTop = tc(TERRAIN_COLORS.groundTop, nt);
  a.grass = tc(TERRAIN_COLORS.grass, nt);
  a.water = tc(TERRAIN_COLORS.water, nt);
  a.waterLine = tc(TERRAIN_COLORS.waterLine, nt);
  a.waterDash = tc(TERRAIN_COLORS.waterDash, nt);
  a.waterDashAlpha = 0.8 - (0.2 * nt) / 0.6;
  a.foliage = tc(TERRAIN_COLORS.foliage, nt);
  a.trunk = tc(TERRAIN_COLORS.trunk, nt);
  a.shrub = tc(TERRAIN_COLORS.shrub, nt);
  return a;
}

/** Fire-nearness from the gap between fox and front (before smoothing). */
export function nearnessFromGap(gap: number, range = 90): number {
  return Math.min(1, Math.max(0, 1 - gap / range));
}

/** Flame colour/alpha/scale over particle life (§A5.1), baked into a 64-entry LUT. */
const FLAME_KEYS: readonly (readonly [number, RGB, number, number])[] = [
  [0.0, 0xfff6d5, 0.0, 0.6],
  [0.08, 0xffeaa8, 0.9, 0.75],
  [0.25, 0xffd36b, 0.9, 1.0],
  [0.55, 0xff9a3d, 0.75, 0.9],
  [0.8, 0xe2462a, 0.4, 0.7],
  [1.0, 0x7a1f1a, 0.0, 0.5],
];

export const LUT_SIZE = 64;
export const FLAME_LUT_COLOR = new Uint32Array(LUT_SIZE);
export const FLAME_LUT_ALPHA = new Float32Array(LUT_SIZE);
export const FLAME_LUT_SCALE = new Float32Array(LUT_SIZE);

(function buildFlameLut() {
  for (let i = 0; i < LUT_SIZE; i++) {
    const tt = i / (LUT_SIZE - 1);
    let k = 0;
    while (k < FLAME_KEYS.length - 2 && (FLAME_KEYS[k + 1]?.[0] ?? 1) < tt) k++;
    const a = FLAME_KEYS[k];
    const b = FLAME_KEYS[k + 1];
    if (!a || !b) continue;
    const u = (tt - a[0]) / (b[0] - a[0] || 1);
    FLAME_LUT_COLOR[i] = mix(a[1], b[1], u);
    FLAME_LUT_ALPHA[i] = a[2] + (b[2] - a[2]) * u;
    FLAME_LUT_SCALE[i] = a[3] + (b[3] - a[3]) * u;
  }
})();
