import { describe, expect, it } from 'vitest';
import { ART, FRAMING, RENDER, RENDER3D } from '../../config';
import { basePpmFor, clusterFireLights, dollyDistance, haloAlpha, legAmplitude, nearness3d, outlineK, springStep, visibleWidth2d, visibleWidthAt, zoomRange3d, type LightSlot } from './view3d';

const DEG = Math.PI / 180;

describe('dollyDistance', () => {
  it.each([
    [1280, 720, FRAMING.ZOOM_CALM],
    [1920, 1080, 1],
    [1280, 720, 0.6],
    [844, 390, 1.3],
  ])('shows the same width as the 2D camera within 2%% at %ix%i zoom %f', (w, h, zoom) => {
    const width2d = visibleWidth2d(w, basePpmFor(h), zoom);
    const d = dollyDistance(width2d, w / h);
    const width3d = visibleWidthAt(d, w / h);
    expect(Math.abs(width3d - width2d) / width2d).toBeLessThan(0.02);
  });

  it('moves the camera further away to show a wider view', () => {
    expect(dollyDistance(80, 16 / 9)).toBeGreaterThan(dollyDistance(40, 16 / 9));
  });
});

describe('zoomRange3d', () => {
  it('keeps the 2D calm zoom on desktop-sized viewports', () => {
    expect(zoomRange3d(1280, 720, 1.1, 0.6)).toEqual({ calm: 1.1, min: 0.6 });
  });

  it('shows the phone calm width on small landscape viewports', () => {
    const h = RENDER.SMALL_VIEW_H - 10;
    const r = zoomRange3d(844, h, 1.1, 0.6);
    expect(visibleWidth2d(844, basePpmFor(h), r.calm)).toBeCloseTo(RENDER3D.CALM_W_SMALL, 5);
    expect(visibleWidth2d(844, basePpmFor(h), r.min)).toBeLessThanOrEqual(RENDER3D.MAX_W_SMALL + 1e-6);
  });
});

describe('clusterFireLights', () => {
  const scores = (map: Record<number, number>) => (c: number) => map[c] ?? 0;

  it('places one light at the score-weighted centre of a burning bin', () => {
    const out: LightSlot[] = [];
    const n = clusterFireLights(0, 9, scores({ 2: 1, 4: 3 }), 10, 4, out);
    expect(n).toBe(1);
    expect(out[0]?.x).toBeCloseTo((1 * 2.5 + 3 * 4.5) / 4);
    expect(out[0]?.score).toBe(4);
  });

  it('keeps only the strongest bins when there are more bins than lights, strongest first', () => {
    const out: LightSlot[] = [];
    const n = clusterFireLights(0, 39, scores({ 5: 1, 15: 5, 25: 3, 35: 2 }), 10, 2, out);
    expect(n).toBe(2);
    expect(out.slice(0, n).map((s) => s.score)).toEqual([5, 3]);
  });

  it('returns no lights when nothing is burning or no light slots are allowed', () => {
    const out: LightSlot[] = [];
    expect(clusterFireLights(0, 30, () => 0, 10, 4, out)).toBe(0);
    expect(clusterFireLights(0, 30, () => 1, 10, 0, out)).toBe(0);
  });

  it('reuses the output slots instead of allocating new ones on later frames', () => {
    const out: LightSlot[] = [];
    clusterFireLights(0, 19, () => 1, 10, 2, out);
    const first = out[0];
    clusterFireLights(0, 19, () => 2, 10, 2, out);
    expect(out[0]).toBe(first);
  });
});

describe('legAmplitude', () => {
  it('swings the legs 18 degrees at a walk and 38 degrees at a full run', () => {
    expect(legAmplitude(1) / DEG).toBeCloseTo(18);
    expect(legAmplitude(8) / DEG).toBeCloseTo(38);
  });

  it('uses the same swing running left as running right', () => {
    expect(legAmplitude(-4)).toBeCloseTo(legAmplitude(4));
  });
});

describe('springStep', () => {
  it('settles on the target without blowing up even with a long frame', () => {
    const s = { value: 0, vel: 0 };
    for (let i = 0; i < 60; i++) springStep(s, 1, 120, 0.4, 0.1);
    expect(s.value).toBeCloseTo(1, 3);
  });

  it('overshoots the target when under-damped, which gives the ears their bounce', () => {
    const s = { value: 0, vel: 0 };
    let peak = 0;
    for (let i = 0; i < 120; i++) peak = Math.max(peak, springStep(s, 1, 120, 0.3, 1 / 60));
    expect(peak).toBeGreaterThan(1.05);
  });
});

describe('nearness3d', () => {
  it('stays fully calm while the fire is 45 m or more behind', () => {
    expect(nearness3d(45)).toBe(0);
    expect(nearness3d(80)).toBe(0);
  });

  it('is only barely warm at 30 m and rises steeply after that', () => {
    expect(nearness3d(30)).toBeLessThan(0.2);
    expect(nearness3d(15)).toBeGreaterThan(0.45);
    expect(nearness3d(15)).toBeGreaterThan(nearness3d(30));
  });

  it('is fully near once the fire is within 3 m', () => {
    expect(nearness3d(3)).toBe(1);
    expect(nearness3d(-5)).toBe(1);
  });
});

describe('haloAlpha (M3.6 owner bug: no halo in calm)', () => {
  const [offM, fullM] = ART.HALO.rampM;

  it.each([0, nearness3d(45), nearness3d(offM)])('is fully off in calm (nearness %f)', (n) => {
    expect(haloAlpha(n)).toBe(0);
  });

  it('is fully on once the fire is within the full-ramp distance', () => {
    expect(haloAlpha(nearness3d(fullM))).toBe(1);
    expect(haloAlpha(nearness3d(3))).toBe(1);
  });

  it('ramps in partially and monotonically between the two distances', () => {
    let prev = 0;
    for (let gap = offM - 1; gap > fullM; gap -= 1) {
      const a = haloAlpha(nearness3d(gap));
      expect(a).toBeGreaterThan(0);
      expect(a).toBeLessThan(1);
      expect(a).toBeGreaterThanOrEqual(prev);
      prev = a;
    }
  });
});

describe('outlineK', () => {
  it('keeps the dark line at its thin calm setting with no fire and full by the time the halo is', () => {
    expect(outlineK(0)).toBe(0);
    expect(outlineK(nearness3d(ART.HALO.rampM[1]))).toBe(1);
  });
});
