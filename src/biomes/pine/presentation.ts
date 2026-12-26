/**
 * Pine's presentation half (was `ART.SKY`, `LIGHT` minus the sun direction, `FOG`, `HAZE`, `GROUND`, the `TREE`
 * species shares, the `palette.ts` M1 tables, the 3D foliage ramp and the wind bed literals), values unchanged.
 * Ramps are [calm, n = 0.5, n = 1] (§A.2); `ATMOS.terrain` pairs are [calm, fire-near at nt = 0.6].
 * Typed by its `BIOME_PRESENTATION` row (annotating it here would import `../presentation` back: a madge cycle).
 */
export const PINE_PRESENTATION = {
  // M4.94: calm stops are a clear afternoon (blue top → cream glow over the far crest); fire entries unchanged.
  SKY: {
    top: [0x6f9cc8, 0x3b3256, 0x2a1420],
    mid: [0xa9c8d8, 0xa88a7c, 0x6e3428],
    horizon: [0xf2e5c6, 0xf6b070, 0xff7a2e],
    sunDisc: [0xfff6e0, 0xffc89a, 0xff8a5a],
    sunDiscA: [0.95, 0.45, 0.35],
    /** M4.94: sun disc radius. Calm entry: fraction of min(width, height); n 0.5 and 1: fraction of height (as before). */
    sunR: [0.028, 0.045, 0.045],
    haloCol: [0xffe9c2, 0xffb070, 0xff6a3a],
    haloA: [0.12, 0.18, 0.24],
    cloudLit: [0xfbf3e4, 0xf6c49a, 0xc8704a],
    cloudShade: [0xa7b3c2, 0x8a6a70, 0x4a2a2a],
    cloudA: [0.8, 0.45, 0.2],
  },
  LIGHT: {
    sun: [0xffe2b8, 0xffb070, 0xff7848],
    sunI: [2.0, 1.25, 0.6], // M4.94 calm 1.8 → 2.0 (side light)
    hemiSky: [0xcfe0e4, 0xd6b0a0, 0x9a6a70],
    hemiGround: [0x34442f, 0x4a3226, 0x3a1c16],
    hemiI: [1.0, 0.75, 0.5],
    exposure: [1.04, 0.96, 0.9],
  },
  FOG: {
    color: [0x9fabb4, 0xc4c0b0, 0x7a5448], // M4.5 T-fix3 P0-1: calm fog blue-grey (was cream 0xdcdfcc)
    k: [0.009, 0.012, 0.017],
    max: [0.58, 0.76, 0.82], // M4.5 T-fix3 P0-1: calm 0.72 → 0.58
    /** Height-fog scale H0 (m) and sun in-scatter strength (§C.4). */
    h0: [14, 22, 40],
    inscatter: [0.3, 0.22, 0.1],
    /** Fog browns over the burning section (§C.4). */
    smoke: 0x5a3a34,
  },
  /** W13 calm haze: blue-grey aerial target; beige fog returns only once smoke > `smokeKeep`. */
  HAZE: { calm: 0x8a9aac, /* M4.5 T-fix3 P0-1 (= IMPOSTOR.aerialCalm) */ k: 0.7, smokeKeep: 0.2 },
  /** §C.6 ground litter [calm, n = 1]. */
  GROUND: { meadow: 0x6e6030, patch: 0x3c5a2c, grass: [0x3e5636, 0x3a2a22], litter: [0x4a3a26, 0x3e2a1e], soil: [0x2e241c, 0x241a14], body: 0x2a3c2c, ash: 0xc4beb4 },
  /** The M1 palette (`atmosphere()`, both backends) and the 3D crown ramp (darker, cooler crowns near the fire). */
  ATMOS: {
    sky: {
      top: [0x1d3b4a, 0x3a2f3a, 0x2a0f12],
      mid: [0x5f8a8b, 0xb0603a, 0x8a2a1c],
      horizon: [0xf2c28b, 0xffb05a, 0xff7a2e],
    },
    parallax: [
      [0x6f8f95, 0xa06a55, 0x7a3a30],
      [0x4f7076, 0x7d4a3c, 0x5e2a26],
      [0x35555a, 0x55342f, 0x431e1d],
      [0x24403f, 0x3a2622, 0x2e1414],
    ],
    haze: [0xcfd8cf, 0xe0a070, 0xb8583a],
    terrain: {
      groundBody: [0x2f4a3a, 0x3a2a20],
      groundTop: [0x5b7a4f, 0x7a5a36],
      grass: [0x6f8f5c, 0x93703f],
      water: [0x3f8fa0, 0x3f7f8f],
      waterLine: [0xbfeaf0, 0xd8d0c0],
      waterDash: [0xdff6f8, 0xffd9b0],
      foliage: [0x2b4a3c, 0x33241e],
      trunk: [0x3a2c22, 0x2a1c16],
      shrub: [0x3d5a3f, 0x4a3324],
    },
    foliage: [0x2f5a40, 0x3c4030, 0x2c1c18],
  },
  vegetation: {
    /** Content ids (M9): the trees `shares` weight, in order; the props and the scenery pieces the biome draws. */
    trees: ['pine', 'fir', 'aspen'],
    props: ['boulder', 'log', 'stump'],
    scenery: ['shrub', 'tuft', 'trunk'],
    /** Species shares [pine, fir, aspen] for the gameplay row, B1, B2, B3 (§B.1). */
    shares: [
      [0.55, 0.3, 0.15],
      [0.5, 0.35, 0.15],
      [0.45, 0.45, 0.1],
      [0.4, 0.6, 0],
    ],
    /** Aspen never within this many m of a refuge span (gameplay row). */
    aspenRefugeM: 8,
  },
  /** The wind bed's base level (dB) and centre frequency (Hz) in `updateScene`. */
  ambience: { windDb: -40, windHz: 320 },
} as const;
