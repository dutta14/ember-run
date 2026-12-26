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
  /** Content ids by kind (`trees` in `shares` order); `shares` rows: gameplay row, B1, B2, B3 (§B.1). */
  vegetation: {
    readonly trees: readonly [string, string, string];
    readonly props: readonly string[];
    readonly scenery: readonly string[];
    readonly shares: readonly [Shares, Shares, Shares, Shares];
    readonly aspenRefugeM: number;
  };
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

/**
 * Keys whose numbers (or tuples) are scalars, mixed linearly. Every mixed numeric leaf's nearest key is in exactly one
 * of `SCALARS` and `COLOURS` (enforced by `registry.test.ts`), so a new field can't be mixed as the wrong kind;
 * `mixNode` reads only `SCALARS` and mixes the rest as colours.
 */
export const SCALARS: ReadonlySet<string> = new Set(['sunDiscA', 'sunR', 'haloA', 'cloudA', 'sunI', 'hemiI', 'exposure', 'k', 'max', 'h0', 'inscatter', 'smokeKeep', 'windDb', 'windHz']);
/** Keys whose numbers (or tuples) are 0xRRGGBB colours, mixed in linear light. */
export const COLOURS: ReadonlySet<string> = new Set([
  'top', 'mid', 'horizon', 'sunDisc', 'haloCol', 'cloudLit', 'cloudShade', 'sun', 'hemiSky', 'hemiGround', 'color', 'smoke',
  'calm', 'meadow', 'patch', 'grass', 'litter', 'soil', 'body', 'ash', 'parallax', 'haze', 'groundBody', 'groundTop', 'water',
  'waterLine', 'waterDash', 'foliage', 'trunk', 'shrub',
]);

/** A presentation group or tuple as the walker sees it. The scratch's tuples are plain arrays (structuredClone). */
type Node = Record<string, unknown>;

function mixLeaf(a: unknown, b: unknown, t: number, scalar: boolean): number {
  return scalar ? lerp(a as number, b as number, t) : mixRgbLinear(a as Rgb, b as Rgb, t);
}

function mixNode(out: Node, a: Node, b: Node, t: number, scalar: boolean): void {
  if (Array.isArray(out)) {
    for (let i = 0; i < out.length; i++) {
      const v: unknown = out[i];
      if (typeof v === 'number') out[i] = mixLeaf(a[i], b[i], t, scalar);
      else mixNode(v as Node, a[i] as Node, b[i] as Node, t, scalar);
    }
    return;
  }
  for (const k in out) {
    const s = scalar || SCALARS.has(k);
    if (typeof out[k] === 'number') out[k] = mixLeaf(a[k], b[k], t, s);
    else mixNode(out[k] as Node, a[k] as Node, b[k] as Node, t, s);
  }
}

/**
 * Writes the a → b mix into `out`: colours in linear light, scalars (`SCALARS`) linearly, by walking the scratch, so
 * a new field is mixed without touching this; `vegetation` is copied from a (trees pick a side per tree, §5.1 rule 3).
 * Runs only in a transition, once per frame; allocates nothing.
 */
export function mixPresentation(a: BiomePresentation, b: BiomePresentation, t: number, out: BiomePresentation): void {
  const o = out as unknown as Node;
  for (const k in o) {
    if (k !== 'vegetation') mixNode(o[k] as Node, (a as unknown as Node)[k] as Node, (b as unknown as Node)[k] as Node, t, false);
  }
  out.vegetation = a.vegetation;
}
