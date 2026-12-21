import { srgbToLinear } from '../colorMath';

/** Pure part of the contrast sensor (unit-tested): RGBA8 strips → median linear luminance. */

const LUT = Float32Array.from({ length: 256 }, (_, i) => srgbToLinear(i / 255));

/** Median relative luminance of the RGBA8 pixels in `parts` ([byte offset, byte length]); null if empty. */
export function bgFromStrips(data: Uint8Array, parts: readonly (readonly [number, number])[]): number | null {
  const ls: number[] = [];
  for (const [off, len] of parts)
    for (let i = off; i + 3 < off + len && i + 3 < data.length; i += 4)
      ls.push(0.2126 * (LUT[data[i] ?? 0] ?? 0) + 0.7152 * (LUT[data[i + 1] ?? 0] ?? 0) + 0.0722 * (LUT[data[i + 2] ?? 0] ?? 0));
  if (!ls.length) return null;
  ls.sort((a, b) => a - b);
  return ls[ls.length >> 1] ?? null;
}
