import { PINE_PRESENTATION } from './pine/presentation';
import type { BiomeId } from './schedule';

type Rgb = number;
type Ramp3 = readonly [Rgb, Rgb, Rgb];
type Ramp2 = readonly [Rgb, Rgb];
type Ramp3N = readonly [number, number, number];
/** Species shares [pine, fir, aspen]. */
type Shares = readonly [number, number, number];

/**
 * A biome's presentation half (architecture §4.2): values the renderers and audio read per frame or per placed item
 * (decision 5). Colours are 0xRRGGBB in sRGB. `vegetation` is picked per tree, never mixed (§5.1 rule 3), so it is
 * reassignable on the mix scratch.
 */
export interface BiomePresentation {
  readonly SKY: {
    top: Ramp3;
    mid: Ramp3;
    horizon: Ramp3;
    sunDisc: Ramp3;
    sunDiscA: Ramp3N;
    sunR: Ramp3N;
    haloCol: Ramp3;
    haloA: Ramp3N;
    cloudLit: Ramp3;
    cloudShade: Ramp3;
    cloudA: Ramp3N;
  };
  readonly LIGHT: { sun: Ramp3; sunI: Ramp3N; hemiSky: Ramp3; hemiGround: Ramp3; hemiI: Ramp3N; exposure: Ramp3N };
  readonly FOG: { color: Ramp3; k: Ramp3N; max: Ramp3N; h0: Ramp3N; inscatter: Ramp3N; smoke: Rgb };
  readonly HAZE: { calm: Rgb; k: number; smokeKeep: number };
  readonly GROUND: { meadow: Rgb; patch: Rgb; grass: Ramp2; litter: Ramp2; soil: Ramp2; body: Rgb; ash: Rgb };
  readonly ATMOS: {
    readonly sky: { top: Ramp3; mid: Ramp3; horizon: Ramp3 };
    readonly parallax: readonly [Ramp3, Ramp3, Ramp3, Ramp3];
    haze: Ramp3;
    readonly terrain: {
      groundBody: Ramp2;
      groundTop: Ramp2;
      grass: Ramp2;
      water: Ramp2;
      waterLine: Ramp2;
      waterDash: Ramp2;
      foliage: Ramp2;
      trunk: Ramp2;
      shrub: Ramp2;
    };
    /** The 3D crown ramp (`lighting.writeColors`). */
    foliage: Ramp3;
  };
  /** `shares` rows: gameplay row, B1, B2, B3 (§B.1). */
  vegetation: { readonly shares: readonly [Shares, Shares, Shares, Shares]; readonly aspenRefugeM: number };
  readonly ambience: { windDb: number; windHz: number };
}

export const BIOME_PRESENTATION: Readonly<Record<BiomeId, BiomePresentation>> = { pine: PINE_PRESENTATION };

/** sRGB byte → linear, built once. */
const TO_LINEAR = new Float64Array(256);
for (let i = 0; i < 256; i++) {
  const c = i / 255;
  TO_LINEAR[i] = c < 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function toSrgbByte(l: number): number {
  const c = l < 0.0031308 ? l * 12.92 : 1.055 * Math.pow(l, 1 / 2.4) - 0.055;
  return Math.round(Math.min(1, Math.max(0, c)) * 255);
}

function lerp(a: number, b: number, t: number): number {
  return a * (1 - t) + b * t;
}

function mixByte(a: number, b: number, t: number): number {
  return toSrgbByte(lerp(TO_LINEAR[a & 255] ?? 0, TO_LINEAR[b & 255] ?? 0, t));
}

/** Two 0xRRGGBB colours mixed in linear light, rounded back to 8-bit sRGB; exact at t = 0 and t = 1. */
export function mixRgbLinear(a: Rgb, b: Rgb, t: number): Rgb {
  if (t <= 0) return a;
  if (t >= 1) return b;
  return (mixByte(a >> 16, b >> 16, t) << 16) | (mixByte(a >> 8, b >> 8, t) << 8) | mixByte(a, b, t);
}

/** The scratch's tuples are plain arrays (structuredClone); the readonly types guard the registry, not the scratch. */
type Writable = number[];

function rgbs(out: readonly number[], a: readonly number[], b: readonly number[], t: number): void {
  const o = out as Writable;
  for (let i = 0; i < o.length; i++) o[i] = mixRgbLinear(a[i] ?? 0, b[i] ?? 0, t);
}

function nums(out: readonly number[], a: readonly number[], b: readonly number[], t: number): void {
  const o = out as Writable;
  for (let i = 0; i < o.length; i++) o[i] = lerp(a[i] ?? 0, b[i] ?? 0, t);
}

/**
 * Writes the a → b mix into `out`: colours in linear light, scalars linearly; `vegetation` is copied from a (trees
 * pick a side per tree, §5.1 rule 3). Field by field on purpose: a field added to the type but not here fails P5b.
 */
export function mixPresentation(a: BiomePresentation, b: BiomePresentation, t: number, out: BiomePresentation): void {
  const s = out.SKY;
  rgbs(s.top, a.SKY.top, b.SKY.top, t);
  rgbs(s.mid, a.SKY.mid, b.SKY.mid, t);
  rgbs(s.horizon, a.SKY.horizon, b.SKY.horizon, t);
  rgbs(s.sunDisc, a.SKY.sunDisc, b.SKY.sunDisc, t);
  nums(s.sunDiscA, a.SKY.sunDiscA, b.SKY.sunDiscA, t);
  nums(s.sunR, a.SKY.sunR, b.SKY.sunR, t);
  rgbs(s.haloCol, a.SKY.haloCol, b.SKY.haloCol, t);
  nums(s.haloA, a.SKY.haloA, b.SKY.haloA, t);
  rgbs(s.cloudLit, a.SKY.cloudLit, b.SKY.cloudLit, t);
  rgbs(s.cloudShade, a.SKY.cloudShade, b.SKY.cloudShade, t);
  nums(s.cloudA, a.SKY.cloudA, b.SKY.cloudA, t);

  const l = out.LIGHT;
  rgbs(l.sun, a.LIGHT.sun, b.LIGHT.sun, t);
  nums(l.sunI, a.LIGHT.sunI, b.LIGHT.sunI, t);
  rgbs(l.hemiSky, a.LIGHT.hemiSky, b.LIGHT.hemiSky, t);
  rgbs(l.hemiGround, a.LIGHT.hemiGround, b.LIGHT.hemiGround, t);
  nums(l.hemiI, a.LIGHT.hemiI, b.LIGHT.hemiI, t);
  nums(l.exposure, a.LIGHT.exposure, b.LIGHT.exposure, t);

  const f = out.FOG;
  rgbs(f.color, a.FOG.color, b.FOG.color, t);
  nums(f.k, a.FOG.k, b.FOG.k, t);
  nums(f.max, a.FOG.max, b.FOG.max, t);
  nums(f.h0, a.FOG.h0, b.FOG.h0, t);
  nums(f.inscatter, a.FOG.inscatter, b.FOG.inscatter, t);
  f.smoke = mixRgbLinear(a.FOG.smoke, b.FOG.smoke, t);

  out.HAZE.calm = mixRgbLinear(a.HAZE.calm, b.HAZE.calm, t);
  out.HAZE.k = lerp(a.HAZE.k, b.HAZE.k, t);
  out.HAZE.smokeKeep = lerp(a.HAZE.smokeKeep, b.HAZE.smokeKeep, t);

  const g = out.GROUND;
  const ga = a.GROUND;
  const gb = b.GROUND;
  g.meadow = mixRgbLinear(ga.meadow, gb.meadow, t);
  g.patch = mixRgbLinear(ga.patch, gb.patch, t);
  rgbs(g.grass, ga.grass, gb.grass, t);
  rgbs(g.litter, ga.litter, gb.litter, t);
  rgbs(g.soil, ga.soil, gb.soil, t);
  g.body = mixRgbLinear(ga.body, gb.body, t);
  g.ash = mixRgbLinear(ga.ash, gb.ash, t);

  const m = out.ATMOS;
  const ma = a.ATMOS;
  const mb = b.ATMOS;
  rgbs(m.sky.top, ma.sky.top, mb.sky.top, t);
  rgbs(m.sky.mid, ma.sky.mid, mb.sky.mid, t);
  rgbs(m.sky.horizon, ma.sky.horizon, mb.sky.horizon, t);
  for (let i = 0; i < 4; i++) {
    const p = i as 0 | 1 | 2 | 3;
    rgbs(m.parallax[p], ma.parallax[p], mb.parallax[p], t);
  }
  rgbs(m.haze, ma.haze, mb.haze, t);
  const r = m.terrain;
  const ra = ma.terrain;
  const rb = mb.terrain;
  rgbs(r.groundBody, ra.groundBody, rb.groundBody, t);
  rgbs(r.groundTop, ra.groundTop, rb.groundTop, t);
  rgbs(r.grass, ra.grass, rb.grass, t);
  rgbs(r.water, ra.water, rb.water, t);
  rgbs(r.waterLine, ra.waterLine, rb.waterLine, t);
  rgbs(r.waterDash, ra.waterDash, rb.waterDash, t);
  rgbs(r.foliage, ra.foliage, rb.foliage, t);
  rgbs(r.trunk, ra.trunk, rb.trunk, t);
  rgbs(r.shrub, ra.shrub, rb.shrub, t);
  rgbs(m.foliage, ma.foliage, mb.foliage, t);

  out.vegetation = a.vegetation;
  out.ambience.windDb = lerp(a.ambience.windDb, b.ambience.windDb, t);
  out.ambience.windHz = lerp(a.ambience.windHz, b.ambience.windHz, t);
}
