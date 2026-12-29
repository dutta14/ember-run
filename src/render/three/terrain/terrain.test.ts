import { describe, expect, it } from 'vitest';
import { Color, Matrix4, Vector3 } from 'three';
import { PINE_PRESENTATION } from '../../../biomes/pine/presentation';
import { BIOME_PRESENTATION, mixPresentation } from '../../../biomes/presentation';
import { BiomeSampler } from '../../../biomes/sampler';
import { PINE_ONLY } from '../../../biomes/schedule';
import { GROUND_ART } from '../../../config/look/ground';
import { SKY_ART } from '../../../config/look/sky';
import { QUALITY } from '../../../config/look/quality';
import { World } from '../../../sim/world';
import { atmosphere } from '../../shared/palette';
import type { Frame } from '../frame';
import { shrubKit, tuftKit } from '../content/generators/scenery';
import { createFogUniforms } from '../materials';
import { createWeatherVisual } from '../../shared/weather';
import { REFUGE_RULES } from '../../../sim/refugeKinds';
import { hexLin, luminance } from '../colorMath';
import { ashWarmth, floorAerial, rowsZ } from './ground';
import { bankWeight, easeBank, SURF_ASH, SURF_BANK, SURF_BURN, SURF_GRASS, TerrainView, waterDepthK, writeSurf, type SurfKind } from '.';

const terrainView = (): TerrainView => new TerrainView(createFogUniforms(), { shrub: { ...shrubKit(), id: 'shrub', tier: 'high' }, tuft: { ...tuftKit(), id: 'tuft', tier: 'high' } });

function frame(world: World, c0: number, c1: number): Frame {
  const c = (): Color => new Color(0x445544);
  return {
    world,
    title: true,
    time: 0,
    dt: 1 / 60,
    alpha: 1,
    n: 0,
    look: PINE_PRESENTATION,
    biomes: new BiomeSampler(PINE_ONLY, BIOME_PRESENTATION, mixPresentation),
    atm: atmosphere(0, PINE_PRESENTATION.ATMOS),
    flags: { reducedMotion: false, reducedFlash: false },
    caps: QUALITY.high,
    art: SKY_ART.TIER.high,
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
    const view = terrainView();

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

describe('stream water (M4.5 W1)', () => {
  it('shades from shallow at the waterline to deep mid-channel, monotonically', () => {
    expect(waterDepthK(0)).toBe(0);
    expect(waterDepthK(GROUND_ART.WATER.deepM)).toBe(1);
    expect(waterDepthK(0.4)).toBeLessThan(waterDepthK(0.9));
  });

  it('keeps the water surface at the sim waterY on the gameplay strip and spans past both waterlines', () => {
    const world = new World({ seed: 1 });
    world.terrain.ensure(400);
    const stream = [...world.refuges].map((r) => r.def).find((d) => REFUGE_RULES[d.kind].soaks && d.x0 > 20 && d.x1 < 380);
    expect(stream).toBeDefined();
    if (!stream) return;
    const view = terrainView();
    view.update(frame(world, stream.x0 - 40, stream.x1 + 40));
    const pos = view.water.geometry.getAttribute('position');
    let near = 0;
    let xmin = Infinity;
    let xmax = -Infinity;
    for (let i = 0; i < pos.count; i++) {
      if (Math.abs(pos.getZ(i)) > 3 || Math.abs(pos.getX(i) - (stream.x0 + stream.x1) / 2) > 20) continue;
      near++;
      expect(pos.getY(i)).toBeCloseTo(stream.waterY, 5);
      xmin = Math.min(xmin, pos.getX(i));
      xmax = Math.max(xmax, pos.getX(i));
    }
    expect(near).toBeGreaterThan(0);
    // No dry gap between the bed and the water: the plane reaches into both sloped banks.
    expect(xmin).toBeLessThan(stream.x0 - 0.5);
    expect(xmax).toBeGreaterThan(stream.x1 - 0.5);
    view.dispose();
  });
});

describe('render-only bank easing (M4.5 W1 fix)', () => {
  const st = [{ x0: 10, x1: 16, waterY: 1 }];
  it('never moves the ground on the run lane, where actors stand on the sim height', () => {
    expect(easeBank(3, 9, 0, 0, st)).toBe(3);
    expect(easeBank(3, 16, -2.5, 0, st)).toBe(3);
  });

  it('slopes the bank top toward the water off the lane, fading out with distance from the bank', () => {
    const top = easeBank(3, 9, -20, 0, st);
    expect(top).toBeCloseTo(3 - 2 * GROUND_ART.WATER.bankEase, 5);
    expect(easeBank(3, 9 - GROUND_ART.WATER.bankEaseM, -20, 0, st)).toBe(3);
    // Continuous in x: no step between neighbouring samples (no per-row notches).
    expect(Math.abs(easeBank(3, 8.99, -20, 0, st) - top)).toBeLessThan(0.02);
  });

  it('meets the unlowered ground with zero slope, so the eased bank ends without a crease', () => {
    const edge = 9 - GROUND_ART.WATER.bankEaseM;
    expect(3 - easeBank(3, edge + 0.05, -20, 0, st)).toBeLessThan(0.01);
    expect(bankWeight(edge + 0.05, -20, st)).toBeLessThan(0.01);
    expect(bankWeight(9, 0, st)).toBe(0);
  });
});

const lStar = (hex: number): number => {
  const y = luminance(hexLin(hex));
  return y > 0.008856 ? 116 * Math.cbrt(y) - 16 : 903.3 * y;
};

describe('ash ground (M96-1: dark charcoal, not pale concrete)', () => {
  it('keeps the ash body between L* 15 and 30', () => {
    for (const hex of [GROUND_ART.ASH.base, GROUND_ART.ASH.floor, GROUND_ART.ASH.dark]) {
      expect(lStar(hex)).toBeGreaterThanOrEqual(15);
      expect(lStar(hex)).toBeLessThanOrEqual(30);
    }
  });

  it('keeps char darker than the darkest ash', () => {
    expect(lStar(GROUND_ART.ASH.char)).toBeLessThan(lStar(GROUND_ART.ASH.dark));
  });

  it('warms ash fully next to a burning cell and not at all past warmFar', () => {
    expect(ashWarmth(0)).toBe(1);
    expect(ashWarmth(GROUND_ART.ASH.warmFar)).toBe(0);
    expect(ashWarmth(1.5)).toBeGreaterThan(0);
    expect(ashWarmth(1.5)).toBeLessThan(1);
  });
});

describe('far floor aerial tint (M96-6: the floor recedes below the crowns)', () => {
  it('is darker than the tree impostor aerial colour in calm and fire', () => {
    const c = new Color();
    const calm = new Color(SKY_ART.IMPOSTOR.aerialCalm);
    const fire = new Color(SKY_ART.IMPOSTOR.aerialFire);
    expect(luminance([...floorAerial(0, c).toArray()] as [number, number, number])).toBeLessThan(luminance([calm.r, calm.g, calm.b]));
    expect(luminance([...floorAerial(1, c).toArray()] as [number, number, number])).toBeLessThan(luminance([fire.r, fire.g, fire.b]));
  });
});

describe('ash and apron limits (M4.96 QA: M96-1, M96-8)', () => {
  it('keeps the mid-grey ash patch below L* 55 and the fleck no lighter than the patch', () => {
    expect(lStar(GROUND_ART.ASH.patch)).toBeLessThan(55);
    expect(lStar(GROUND_ART.ASH.fleck)).toBeLessThanOrEqual(lStar(GROUND_ART.ASH.patch));
  });

  it('cuts the pale fleck density by at least 65% from the 0.55 baseline', () => {
    expect(GROUND_ART.ASH.fleckK).toBeLessThanOrEqual(0.55 * 0.35);
  });

  it('extends the ground rows to at least +40 m in front of the camera', () => {
    expect(Math.max(...rowsZ())).toBeGreaterThanOrEqual(40);
    expect([...rowsZ()]).toEqual([...rowsZ()].sort((a, b) => a - b));
  });
});
