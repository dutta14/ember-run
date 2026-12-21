/** Shared colour and easing helpers for the 3D renderer. Pure functions; no three.js objects. */

export type Rgb = [number, number, number];

export const clamp01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);

/** Hermite smoothstep between e0 and e1 (GLSL semantics). */
export function smoothstep(e0: number, e1: number, x: number): number {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
}

/** Smoothstep on an already-normalised 0..1 input. */
export const smooth01 = (t: number): number => {
  const k = clamp01(t);
  return k * k * (3 - 2 * k);
};

/** One sRGB channel (0..1) → linear. */
export const srgbToLinear = (c: number): number => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

/** sRGB hex → linear RGB. */
export function hexLin(hex: number, out: Rgb = [0, 0, 0]): Rgb {
  out[0] = srgbToLinear(((hex >> 16) & 255) / 255);
  out[1] = srgbToLinear(((hex >> 8) & 255) / 255);
  out[2] = srgbToLinear((hex & 255) / 255);
  return out;
}

/** Rec. 709 relative luminance of a linear RGB triple. */
export const luminance = (c: Readonly<Rgb>): number => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

/** GLSL: `float luma(vec3 c)` — Rec. 709 luminance of a linear colour. Prepend once per shader. */
export const LUMA_GLSL = /* glsl */ `
float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
`;
