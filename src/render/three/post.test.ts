import { describe, expect, it, vi } from 'vitest';
import { WebGLRenderTarget } from 'three';
import { rayAirMask, rayGroundMask, rayVertMask, setSamples } from './post';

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
