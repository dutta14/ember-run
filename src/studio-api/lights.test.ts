import { DirectionalLight, HemisphereLight } from 'three';
import { describe, expect, it } from 'vitest';
import { createFrame } from '../render/three/frame';
import { createFogUniforms } from '../render/three/materials';
import { LIGHT_IDS, TIERS, applyLight, lightInputs, lights } from './lights';

function rig(): { hemi: HemisphereLight; sun: DirectionalLight; fog: ReturnType<typeof createFogUniforms> } {
  return { hemi: new HemisphereLight(), sun: new DirectionalLight(), fog: createFogUniforms() };
}

describe('lights', () => {
  it('offers calm, fire-lit, rain and night, with only night approximate', () => {
    expect(lights()).toEqual([
      { id: 'calm', approximate: false },
      { id: 'fire', approximate: false },
      { id: 'rain', approximate: false },
      { id: 'night', approximate: true },
    ]);
    expect(TIERS).toEqual(['high', 'medium', 'low']);
  });

  it('sets the game fire nearness: calm at 0, fire-lit at 1', () => {
    const f = createFrame('high', { reducedMotion: false, reducedFlash: false });
    applyLight('calm', f, rig());
    expect(f.n).toBe(0);
    applyLight('fire', f, rig());
    expect(f.n).toBe(1);
  });

  it('gives rain a smoke veil, more wind and a wet coat', () => {
    const f = createFrame('high', { reducedMotion: false, reducedFlash: false });
    const r = rig();
    applyLight('rain', f, r);
    const calm = rig();
    applyLight('calm', createFrame('high', { reducedMotion: false, reducedFlash: false }), calm);
    expect(f.weather.smoke).toBeGreaterThan(0);
    expect(r.fog.uFogK.value).toBeGreaterThan(calm.fog.uFogK.value);
    expect(lightInputs('rain').soak).toBeGreaterThan(0);
    expect(lightInputs('rain').wind).toBeGreaterThan(lightInputs('calm').wind);
  });

  it('dims and cools night below calm', () => {
    const calm = rig();
    const night = rig();
    const e0 = applyLight('calm', createFrame('high', { reducedMotion: false, reducedFlash: false }), calm);
    const e1 = applyLight('night', createFrame('high', { reducedMotion: false, reducedFlash: false }), night);
    expect(e1).toBeLessThan(e0);
    expect(night.hemi.intensity).toBeLessThan(calm.hemi.intensity);
    expect(night.sun.intensity).toBeLessThan(calm.sun.intensity);
    expect(night.hemi.color.b / night.hemi.color.r).toBeGreaterThan(calm.hemi.color.b / calm.hemi.color.r);
  });

  it('gives finite lights for every preset and tier', () => {
    for (const tier of TIERS)
      for (const id of LIGHT_IDS) {
        const r = rig();
        const e = applyLight(id, createFrame(tier, { reducedMotion: false, reducedFlash: false }), r);
        expect([e, r.hemi.intensity, r.sun.intensity, r.fog.uFogK.value].every(Number.isFinite)).toBe(true);
      }
  });
});
