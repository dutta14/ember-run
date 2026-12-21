import { describe, expect, it } from 'vitest';
import { Color, Matrix4, Vector3 } from 'three';
import { ART, QUALITY } from '../../config';
import { World } from '../../sim/world';
import { atmosphere } from '../shared/palette';
import type { Frame } from './frame';
import { createFogUniforms } from './materials';
import { createWeatherVisual } from '../shared/weather';
import { SURF_ASH, SURF_BANK, SURF_BURN, SURF_GRASS, TerrainView, writeSurf, type SurfKind } from './terrain';

function frame(world: World, c0: number, c1: number): Frame {
  const c = (): Color => new Color(0x445544);
  return {
    world,
    title: true,
    time: 0,
    dt: 1 / 60,
    alpha: 1,
    n: 0,
    atm: atmosphere(0),
    flags: { reducedMotion: false, reducedFlash: false },
    caps: QUALITY.high,
    art: ART.TIER.high,
    c0,
    c1,
    viewL: c0,
    viewR: c1,
    wind: 0,
    weather: createWeatherVisual(),
    frontX: null,
    camY: 0,
    camX: (c0 + c1) / 2,
    camDist: 30,
    aspect: 16 / 9,
    tanHalf: Math.tan((15 * Math.PI) / 180),
    colors: {
      haze: c(),
      skyHorizon: c(),
      foliage: c(),
      trunk: c(),
      shrub: c(),
      grass: c(),
      groundBody: c(),
      water: c(),
    },
  };
}

function shrubColumns(view: TerrainView): Set<number> {
  const m = new Matrix4();
  const p = new Vector3();
  const cols = new Set<number>();
  for (let i = 0; i < view.shrubs.count; i++) {
    view.shrubs.getMatrixAt(i, m);
    p.setFromMatrixPosition(m);
    cols.add(Math.floor(p.x + 0.5));
  }
  return cols;
}

describe('TerrainView shrubs', () => {
  it('keeps the same shrubs in place when the visible range scrolls by one column', () => {
    const world = new World({ seed: 12345 });
    world.terrain.ensure(400);
    const view = new TerrainView(createFogUniforms());

    view.update(frame(world, 100, 220));
    const even = shrubColumns(view);
    view.update(frame(world, 101, 221));
    const shifted = shrubColumns(view);

    expect(even.size).toBeGreaterThan(5);
    for (const col of even) if (col > 102 && col < 218) expect(shifted.has(col)).toBe(true);
    view.dispose();
  });
});

describe('ground surface weights (M3.7)', () => {
  it('never gives a fragment between two surface kinds any weight of a third kind', () => {
    const kinds: SurfKind[] = [SURF_GRASS, SURF_ASH, SURF_BURN, SURF_BANK];
    const a = new Float32Array(6);
    for (const k0 of kinds) {
      for (const k1 of kinds) {
        writeSurf(a, 0, k0);
        writeSurf(a, 1, k1);
        for (const t of [0.25, 0.5, 0.75]) {
          for (let j = 0; j < 3; j++) {
            const w = (a[j] ?? 0) * (1 - t) + (a[3 + j] ?? 0) * t;
            if (j !== k0 && j !== k1) expect(w).toBe(0);
          }
        }
      }
    }
  });
});
