import { describe, expect, it, vi } from 'vitest';
import { WebGLRenderTarget } from 'three';
import { FIRE_FX } from '../../config/look/fire';
import { rayAirMask, rayGroundMask, rayVertMask, setSamples, shimmerWeight } from './post';

describe('setSamples', () => {
  it('disposes the target when the sample count changes so the new MSAA level is reallocated', () => {
    const rt = new WebGLRenderTarget(4, 4, { samples: 4 });
    const onDispose = vi.fn();
    rt.addEventListener('dispose', onDispose);
    expect(setSamples(rt, 0)).toBe(true);
    expect(rt.samples).toBe(0);
    expect(onDispose).toHaveBeenCalledTimes(1);
  });

  it('leaves the target allocated when the sample count is unchanged', () => {
    const rt = new WebGLRenderTarget(4, 4, { samples: 2 });
    const onDispose = vi.fn();
    rt.addEventListener('dispose', onDispose);
    expect(setSamples(rt, 2)).toBe(false);
    expect(onDispose).not.toHaveBeenCalled();
  });
});

describe('god-ray air mask (M4.5 T-fix)', () => {
  it('gives no ray at all on the ground below horizon + 5%, not even a capped one', () => {
    expect(rayGroundMask(0.8, 0.3, 0.6, 0.05)).toBe(0);
    expect(rayGroundMask(0.8, 0.6, 0.6, 0.05)).toBe(0);
    expect(rayGroundMask(0.8, 0.65, 0.6, 0.05)).toBe(0);
  });

  it('keeps full rays in the sky well above the horizon', () => {
    expect(rayGroundMask(0.8, 0.9, 0.6, 0.05)).toBeCloseTo(0.8);
  });

  it('falls back to a lower-screen horizon when none is known, so the floor never gets shafts', () => {
    expect(rayVertMask(0.1, -1)).toBe(0);
    expect(rayVertMask(0.4, -1)).toBe(0);
    expect(rayVertMask(0.9, -1)).toBe(1);
  });

  it('never lets a low source (fire) throw shafts down below itself onto rising slopes', () => {
    expect(rayVertMask(0.5, 0.3, 0.05, 0.6)).toBe(0);
    expect(rayVertMask(0.75, 0.3, 0.05, 0.6)).toBe(1);
  });

  it('treats blue sky, grey smoke and pale haze as air', () => {
    expect(rayAirMask(0.55, 0.7, 0.85)).toBe(1);
    expect(rayAirMask(0.5, 0.5, 0.5)).toBe(1);
    expect(rayAirMask(0.85, 0.8, 0.72)).toBeGreaterThan(0.95);
  });

  it('rejects dark warm ground (soil, char, ember bed) as a receiver', () => {
    expect(rayAirMask(0.25, 0.14, 0.06)).toBeLessThan(0.05);
    expect(rayAirMask(0.18, 0.08, 0.03)).toBeLessThan(0.05);
  });
});

describe('shimmerWeight (M96-2: shimmer only on the flame tongues)', () => {
  const x0 = 0.3, x1 = 0.7, top = 0.5;

  it('wobbles bright flame pixels just around the flame tops', () => {
    expect(shimmerWeight(0.5, 0.51, 1, x0, x1, top)).toBeGreaterThan(0.9);
  });

  it('leaves dark pixels (trees, terrain) in the band untouched', () => {
    expect(shimmerWeight(0.5, 0.51, 0.3, x0, x1, top)).toBe(0);
  });

  it('leaves bright pixels well above or below the flame tops untouched', () => {
    expect(shimmerWeight(0.5, top + 0.06, 1, x0, x1, top)).toBe(0);
    expect(shimmerWeight(0.5, top - 0.04, 1, x0, x1, top)).toBe(0);
  });

  it('leaves bright pixels outside the fire front x range untouched', () => {
    expect(shimmerWeight(0.2, 0.51, 1, x0, x1, top)).toBe(0);
    expect(shimmerWeight(0.8, 0.51, 1, x0, x1, top)).toBe(0);
  });
});

describe('shimmer limits (M4.96 QA: M96-2)', () => {
  const x0 = 0.3, x1 = 0.7, top = 0.5;

  it('uses a per-term amplitude of at most 0.0006 UV at about 3× the baseline frequency', () => {
    expect(FIRE_FX.SHIMMER_AMP).toBeLessThanOrEqual(0.0006);
    expect(FIRE_FX.SHIMMER_FREQ).toBeGreaterThanOrEqual(2.5);
  });

  it('limits the x band to ±4 m of the burning front and 4 m above it', () => {
    expect(FIRE_FX.SHIMMER_AHEAD).toBeLessThanOrEqual(4);
    expect(FIRE_FX.SHIMMER_BEHIND).toBeLessThanOrEqual(4);
    expect(FIRE_FX.SHIMMER_TOP_M).toBeLessThanOrEqual(4);
  });

  it('gives zero weight to any pixel just beyond the feathered band edges, however bright', () => {
    const f = FIRE_FX.SHIMMER_FEATHER;
    expect(shimmerWeight(x0 - f - 1e-4, 0.51, 1, x0, x1, top)).toBe(0);
    expect(shimmerWeight(x1 + f + 1e-4, 0.51, 1, x0, x1, top)).toBe(0);
    expect(shimmerWeight(0.5, top + FIRE_FX.SHIMMER_BAND[1] + f + 1e-4, 1, x0, x1, top)).toBe(0);
    expect(shimmerWeight(0.5, top + FIRE_FX.SHIMMER_BAND[0] - f - 1e-4, 1, x0, x1, top)).toBe(0);
  });

  it('gives a pixel at the dark luminance threshold zero weight', () => {
    expect(shimmerWeight(0.5, 0.51, FIRE_FX.SHIMMER_LUMA[0], x0, x1, top)).toBe(0);
  });
});
