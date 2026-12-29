import { describe, expect, it } from 'vitest';
import { sheetJitter } from './fire';
import { FLAME_RAMP_GLSL, flameHdr, flameRamp } from './flame';
import { QUALITY } from '../../config/look/quality';
import { FLAME_3D } from '../../config/look/three/fire';

const lum = (c: { r: number; g: number; b: number }): number => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;

describe('flame colour ramps (§D.1)', () => {
  it('gets brighter with temperature along the wildfire ramp', () => {
    let prev = -1;
    for (let T = 0.12; T <= 1.0001; T += 0.02) {
      const l = lum(flameRamp('wild', T)) * flameHdr('wild', T);
      expect(l).toBeGreaterThanOrEqual(prev - 1e-6);
      prev = l;
    }
  });

  it('fades to transparent soot at T = 0 and is opaque at the core', () => {
    expect(flameRamp('wild', 0).a).toBe(0);
    expect(flameRamp('back', 0).a).toBe(0);
    expect(flameRamp('wild', 1).a).toBe(1);
  });

  it('blooms wildfire cores but never a backburn, at every tier that blooms', () => {
    const thresholds = [QUALITY.high, QUALITY.medium, QUALITY.low].filter((q) => q.bloom > 0).map((q) => q.bloomThreshold);
    const lo = Math.min(...thresholds);
    const hi = Math.max(...thresholds);
    expect(lum(flameRamp('wild', 1)) * flameHdr('wild', 1)).toBeGreaterThan(hi);
    expect(lum(flameRamp('wild', 0.55)) * flameHdr('wild', 0.55)).toBeLessThan(lo);
    for (let T = 0; T <= 1.0001; T += 0.05) expect(lum(flameRamp('back', T)) * flameHdr('back', T) * FLAME_3D.BACK_GAIN).toBeLessThan(lo);
  });

  it('never has a white core: yellow core, orange body, red tips (blue stays well below red)', () => {
    for (const k of ['wild', 'back'] as const) {
      const core = flameRamp(k, 1);
      expect(core.b, k).toBeLessThan(core.r * 0.4);
    }
    const body = flameRamp('wild', 0.45);
    const tip = flameRamp('wild', 0.2);
    expect(body.g / body.r).toBeLessThan(flameRamp('wild', 1).g / flameRamp('wild', 1).r);
    expect(tip.g / tip.r).toBeLessThan(body.g / body.r);
  });

  it('clamps T outside 0..1 and emits both GLSL lookups', () => {
    expect(flameRamp('wild', 2)).toEqual(flameRamp('wild', 1));
    expect(flameRamp('back', -1)).toEqual(flameRamp('back', 0));
    expect(FLAME_RAMP_GLSL).toContain('vec4 wildRamp(float T)');
    expect(FLAME_RAMP_GLSL).toContain('vec4 backRamp(float T)');
  });
});

describe('flame sheet base jitter (M96-3)', () => {
  it('is stable per card and stays within ± amp', () => {
    for (let cell = -40; cell < 40; cell++) {
      const j = sheetJitter(cell, 90, 0.15);
      expect(Math.abs(j)).toBeLessThanOrEqual(0.15);
      expect(sheetJitter(cell, 90, 0.15)).toBe(j);
    }
  });

  it('breaks the row: neighbouring cards are offset differently', () => {
    const js = Array.from({ length: 20 }, (_, i) => sheetJitter(i, 90, 0.15));
    expect(Math.max(...js) - Math.min(...js)).toBeGreaterThan(0.15);
  });
});
