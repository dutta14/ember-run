import { describe, expect, it } from 'vitest';
import { SKY_ART } from '../../config/look/sky';
import { type Rgb } from './colorMath';
import { ashNeutralK, buildLut, gradeBlend, gradeColor, vignetteAlpha } from './grade';

const G = SKY_ART.GRADE;
const luma = (c: Rgb | Uint8Array, i = 0): number => 0.2126 * (c[i] ?? 0) + 0.7152 * (c[i + 1] ?? 0) + 0.0722 * (c[i + 2] ?? 0);

describe('grade LUT', () => {
  const N = G.size;
  const calm = buildLut(G.calm, N, G.hueProtect, false);
  const fire = buildLut(G.fire, N, G.hueProtect, true);

  it('bakes a 32³ RGBA table with every entry inside 0..255', () => {
    expect(calm.length).toBe(N * N * N * 4);
    let lo = 255;
    let hi = 0;
    for (const v of fire) {
      lo = Math.min(lo, v);
      hi = Math.max(hi, v);
    }
    expect(lo).toBeGreaterThanOrEqual(0);
    expect(hi).toBeLessThanOrEqual(255);
    expect(hi - lo).toBeGreaterThan(200);
  });

  it('is monotonic in luma along every hue row (scaling a colour up never darkens it)', () => {
    const hues: Rgb[] = [];
    for (let i = 0; i < 24; i++) {
      const h = (i / 24) * 6;
      const x = 1 - Math.abs((h % 2) - 1);
      const s = Math.floor(h);
      const rgb: Rgb = s === 0 ? [1, x, 0] : s === 1 ? [x, 1, 0] : s === 2 ? [0, 1, x] : s === 3 ? [0, x, 1] : s === 4 ? [x, 0, 1] : [1, 0, x];
      hues.push(rgb, [0.5 + 0.5 * rgb[0], 0.5 + 0.5 * rgb[1], 0.5 + 0.5 * rgb[2]]);
    }
    hues.push([1, 1, 1]);
    for (const p of [G.calm, G.fire]) {
      for (const hue of hues) {
        let prev = -1;
        for (let k = 0; k <= 64; k++) {
          const t = k / 64;
          const l = luma(gradeColor([hue[0] * t, hue[1] * t, hue[2] * t], p, G.hueProtect, p === G.fire));
          expect(l).toBeGreaterThanOrEqual(prev - 1e-3);
          prev = l;
        }
      }
    }
  });

  it('keeps mid grey within ±0.04 under the calm grade', () => {
    const o = gradeColor([0.5, 0.5, 0.5], G.calm, G.hueProtect, false);
    for (const v of o) expect(Math.abs(v - 0.5)).toBeLessThanOrEqual(0.04);
  });

  it('keeps cool water mostly cool under the warm fire grade', () => {
    const water: Rgb = [0.2, 0.55, 0.6];
    const o = gradeColor(water, G.fire, G.hueProtect, true);
    expect(o[2]).toBeGreaterThan(o[0]);
  });

  it('keeps pale ash ≥ 70% neutral under the fire grade', () => {
    const ash: Rgb = [0.77, 0.75, 0.71];
    const o = gradeColor(ash, G.fire, G.hueProtect, true);
    const plain = gradeColor(ash, G.fire, G.hueProtect, false);
    const spread = (c: Rgb): number => Math.max(...c) - Math.min(...c);
    expect(spread(o) - spread(ash)).toBeLessThanOrEqual(0.3 * (spread(plain) - spread(ash)) + 0.005);
  });
});

describe('grade blend and vignette', () => {
  it('holds the calm grade at n ≤ 0.1 and reaches the fire grade at n ≥ 0.9', () => {
    expect(gradeBlend(0)).toBe(0);
    expect(gradeBlend(0.1)).toBe(0);
    expect(gradeBlend(0.5)).toBeCloseTo(0.5, 5);
    expect(gradeBlend(0.9)).toBe(1);
    expect(gradeBlend(1)).toBe(1);
  });

  it('runs the vignette from 0.10 calm to 0.40 under smoke', () => {
    expect(vignetteAlpha(0)).toBeCloseTo(0.1, 5);
    expect(vignetteAlpha(1)).toBeCloseTo(0.4, 5);
  });
});

describe('ash-neutral grade mask (M4.5 T-fix)', () => {
  it('undoes most of the fire tint on grey ash under full fire', () => {
    expect(ashNeutralK(0.03, 1)).toBeCloseTo(0.8, 5);
  });
  it('leaves saturated colours (flames, foliage) fully graded', () => {
    expect(ashNeutralK(0.5, 1)).toBe(0);
  });
  it('does nothing in calm', () => {
    expect(ashNeutralK(0.03, 0)).toBe(0);
  });
});
