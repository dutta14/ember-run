import type { BiomeGameplay, FireTable } from './gameplay';
import { PINE_PRESENTATION as P } from './pine/presentation';
import type { BiomePresentation } from './presentation';
import type { BiomeSchedule } from './schedule';

/**
 * Test-only biome (architecture §7, PM criterion 35): added the way a real biome will be, as a registry row that the
 * tests inject with `vi.mock`. Every value is deliberately far from pine so a blend is visible in every output.
 * Never imported by production code.
 */

/** Pine 0–800, pine→test 800–1040, test 1040–1600, test→pine 1600–1840, pine from 1840 (production transition width). */
export const TEST_SCHEDULE: BiomeSchedule = { cycle: ['pine', 'test'], lengthM: 800, transitionM: 240 };

/** Every number differs from `PINE_FIRE` (never read in a pine-first world: the fire table comes from biome 0). */
const TEST_FIRE: FireTable = {
  BURN_RATE: [0.3, 0.25, 0.2],
  EMIT: 4.4,
  SPREAD_WEIGHT: [0.9, 1.05, 1.3],
  INTENSITY_WEIGHT: [0.45, 0.7, 1.1],
  FALLOFF: [0.95, 0.38, 0.12],
  UP_ONE: 1.4,
  UP_TWO: 0.3,
  DOWN: 0.25,
  IGNITION_HEAT: 1.1,
  HEAT_DECAY: 1.8,
  SPOT_RATE: 0.05,
  EXPOSURE_LEAN: 0.3,
  WIND: {
    HEAD: [[0.1, 0.5], [0.8, 0.75], [1.2, 0.9], [2.4, 1.9], [4.2, 2.4], [6.5, 2.9], [9.5, 3.0]],
    UPWIND: [[0.1, 0.5], [0.6, 0.4]],
  },
  SPREAD_CAP: 3.0,
  SLOPE: { K_UP: 2.6, K_DN: 2.2, MIN: 0.35, MAX: 2.5 },
  BACKING: { ROS_MAX: 0.5, PER_WIND: 0.07, ROS_MIN: 0.12, MOISTURE_REF: 0.65, MOISTURE_EXT: 0.95, DAMP_MAX: 1.2 },
  BACKBURN: { EMIT: 0.5, ROS_RATIO: 0.45 },
};

export const TEST_GAMEPLAY: BiomeGameplay = {
  shape: { HILL_AMP: 0, HILL_WAVELENGTH: 60, HILL_OCTAVES: 2, BUMP_AMP: 0.3, BUMP_WAVELENGTH: 5 },
  fuel: {
    GRASS_MIN: 0.5,
    GRASS_MAX: 0.8,
    SHRUB_CHANCE: 0.5,
    SHRUB_MIN: 0.3,
    SHRUB_MAX: 0.9,
    CANOPY_MIN: 0.5,
    CANOPY_MAX: 0.9,
    TREE_H_MIN: 4,
    TREE_H_MAX: 9,
    TREE_GAP_MIN: 2,
    TREE_GAP_MAX: 6,
    BANK_TREE_GAP_MIN: 3,
    BANK_TREE_GAP_MAX: 5,
  },
  moisture: { MOISTURE_MIN: 0.6, MOISTURE_MAX: 0.8, RIPARIAN_MOISTURE: 0.9 },
  refuges: { STREAM_GAP_MIN: 150, STREAM_GAP_MAX: 250, STREAM_W_MIN: 4, STREAM_W_MAX: 7, ROCK_CHANCE: 1 },
  wildlife: { RABBIT_GAP_MIN: 100, RABBIT_GAP_MAX: 180 },
  wind: { MULT: 0.5 },
  fire: TEST_FIRE,
};

type R3 = readonly [number, number, number];
type R2 = readonly [number, number];
/** Each channel moved by 0x80, so every colour differs from pine by ≥ 0x30 per channel. */
const far = (c: number): number => c ^ 0x808080;
const far3 = (r: R3): R3 => [far(r[0]), far(r[1]), far(r[2])];
const far2 = (r: R2): R2 => [far(r[0]), far(r[1])];
const S = P.SKY;
const L = P.LIGHT;
const F = P.FOG;
const G = P.GROUND;
const A = P.ATMOS;
const T = A.terrain;

export const TEST_PRESENTATION: BiomePresentation = {
  SKY: {
    top: far3(S.top),
    mid: far3(S.mid),
    horizon: far3(S.horizon),
    sunDisc: far3(S.sunDisc),
    sunDiscA: [0.7, 0.35, 0.25],
    sunR: [0.034, 0.05, 0.05],
    haloCol: far3(S.haloCol),
    haloA: [0.2, 0.25, 0.3],
    cloudLit: far3(S.cloudLit),
    cloudShade: far3(S.cloudShade),
    cloudA: [0.6, 0.35, 0.15],
  },
  LIGHT: { sun: far3(L.sun), sunI: [1.6, 1.0, 0.5], hemiSky: far3(L.hemiSky), hemiGround: far3(L.hemiGround), hemiI: [0.8, 0.6, 0.4], exposure: [0.9, 0.85, 0.8] },
  FOG: { color: far3(F.color), k: [0.012, 0.015, 0.02], max: [0.5, 0.7, 0.78], h0: [18, 26, 44], inscatter: [0.2, 0.15, 0.08], smoke: far(F.smoke) },
  HAZE: { calm: far(P.HAZE.calm), k: 0.5, smokeKeep: 0.3 },
  GROUND: { meadow: far(G.meadow), patch: far(G.patch), grass: far2(G.grass), litter: far2(G.litter), soil: far2(G.soil), body: far(G.body), ash: far(G.ash) },
  ATMOS: {
    sky: { top: far3(A.sky.top), mid: far3(A.sky.mid), horizon: far3(A.sky.horizon) },
    parallax: [far3(A.parallax[0]), far3(A.parallax[1]), far3(A.parallax[2]), far3(A.parallax[3])],
    haze: far3(A.haze),
    terrain: {
      groundBody: far2(T.groundBody),
      groundTop: far2(T.groundTop),
      grass: far2(T.grass),
      water: far2(T.water),
      waterLine: far2(T.waterLine),
      waterDash: far2(T.waterDash),
      foliage: far2(T.foliage),
      trunk: far2(T.trunk),
      shrub: far2(T.shrub),
    },
    foliage: far3(A.foliage),
  },
  // All aspen in every row; no refuge clearance, so every gameplay-row tree in a pure test stretch is aspen.
  vegetation: {
    trees: ['pine', 'fir', 'aspen'],
    props: ['boulder', 'log', 'stump'],
    scenery: ['shrub', 'tuft', 'trunk'],
    shares: [
      [0, 0, 1],
      [0, 0, 1],
      [0, 0, 1],
      [0, 0, 1],
    ],
    aspenRefugeM: 0,
  },
  ambience: { windDb: -30, windHz: 480 },
};
