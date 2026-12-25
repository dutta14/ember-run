/**
 * Art direction (M3.5 design spec): sky, light, fog, grade, shadows, ridges, impostors and the per-tier art features.
 * Render-side, never read by the sim. Colour triples are [calm, n = 0.5, n = 1] (§A.2).
 */
export const SKY_ART = {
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
    /** M4.94: side light from the upper right (≈30° up, ≈61° right of the camera axis); was (0.55, 0.42, 0.72). */
    dir: [0.76, 0.5, 0.42] as readonly [number, number, number],
    /** Tree sun response divisor: held at the pre-M4.94 calm sunI so crown values don't shift. */
    treeSunRef: 1.8,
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
  VIGNETTE: { calm: 0x0d1a1e, fire: 0x1a0806, a: [0.1, 0.22, 0.4] },
  /** §C.1–C.3 ridge layers, far → near. */
  RIDGES: [
    { z: -420, hMin: 60, hMax: 230, lambda: 340, oct: 4, gain: 0.5, lac: 2.1, dx: 10, kind: 'ridged', flat: 0x6a7e8c, rock: 0x7a8690, crest: 0x8494a0, shade: 0.78, desat: [0.2, 0.8], tint: [0.72, 0.9] },
    { z: -320, hMin: 40, hMax: 150, lambda: 260, oct: 4, gain: 0.48, lac: 2, dx: 8, kind: 'mixed', flat: 0x4e6670, rock: 0x5e6a72, crest: 0x667a80, shade: 0.74, desat: [0.2, 0.7], tint: [0.55, 0.78] },
    { z: -200, hMin: 40, hMax: 80, lambda: 160, oct: 4, gain: 0.45, lac: 2, dx: 6, kind: 'warped', flat: 0x34503e, rock: 0x4e5a5c, crest: 0x4a6448, shade: 0.7, desat: [0.2, 0.6], tint: [0.38, 0.65] },
    { z: -110, hMin: 18, hMax: 40, lambda: 90, oct: 3, gain: 0.45, lac: 2, dx: 4, kind: 'rolling', flat: 0x2a4432, rock: 0x4a4e4a, crest: 0x52683e, shade: 0.66, desat: [0.15, 0.5], tint: [0.22, 0.5] },
  ],
  /** Ridges and slopes brown toward this near the fire (§C.2). */
  RIDGE_NEAR: 0x3a2a22,
  /** §E.3 grade LUTs. */
  GRADE: {
    size: 32,
    calm: { shadow: 0x2a4a5a, sStr: 0.35, mid: 0xf6efe4, mStr: 0.15, hi: 0xffe6c0, hStr: 0.25, lift: 0.03, contrast: 1.06, sat: 0.92 },
    fire: { shadow: 0x3a1a2a, sStr: 0.45, mid: 0xffcfa8, mStr: 0.3, hi: 0xffc890, hStr: 0.35, lift: 0.04, contrast: 1.12, sat: 1.04 },
    hueProtect: 0.7,
  },
  /** §E.2 shadows. */
  SHADOW: { mapSize: 1024, halfX: 32, top: 24, strength: [0.55, 0.3] },
  /** §F.1 per-tier art features. */
  TIER: {
    high: { lod: [0, 1, 2], density: 1, swayZ: true, gusts: true, flutter: true, bark: 2, translucency: 2, ridges: 4, mist: true, clouds: 2, litter: 2, props: 1, flameOct: 3, tear: true, streaks: true, shadows: 'map', godRays: true, lut: true },
    medium: { lod: [0, 1, 2], density: 0.85, swayZ: false, gusts: true, flutter: true, bark: 1, translucency: 1, ridges: 4, mist: true, clouds: 2, litter: 1, props: 0.7, flameOct: 2, tear: false, streaks: true, shadows: 'blob', godRays: false, lut: true },
    low: { lod: [1, 2, 2], density: 0.6, swayZ: false, gusts: false, flutter: false, bark: 0, translucency: 0, ridges: 3, mist: false, clouds: 1, litter: 0, props: 0.4, flameOct: 1, tear: false, streaks: false, shadows: 'actors', godRays: false, lut: false },
  },
  /** W13 calm haze: blue-grey aerial target; beige fog returns only once smoke > `smokeKeep`. */
  HAZE: { calm: 0x8a9aac, /* M4.5 T-fix3 P0-1 (= IMPOSTOR.aerialCalm) */ k: 0.7, smokeKeep: 0.2 },
  /** #8 god-ray mask: no shafts below the horizon − `below` (fraction of view height); ground cap (HDR). */
  RAYS: { below: 0.05 },
  /** W5 far-forest impostors: aerial targets [calm, fire], value steps per row, ridge fbm ±; crest tip band (× |z|), empty-cell and 1.5× spire rates. */
  IMPOSTOR: { aerialCalm: 0x8a9aac, aerialFire: 0x5a3a40, aerialK: 0.55, valueStep: 0.08, tipBand: 0.016, tipGap: 0.2, tipSpire: 0.1 },
  /** W11 sky cloud layer: fbm coverage, drift scale, fire structure (smoke-lit undersides). */
  SKY_CLOUD: { cover: 0.55, /* M4.94 (was 0.52) */ scale: 2.2, lit: 0xf4ece0, shade: 0x8e98aa, fireLit: 0xd86a3a, fireShade: 0x3a2228 },
  /** M4.5 T-fix W11 fire sky: 3 stops (zenith → mid → horizon), hue ≤ 345° (no magenta); cloud α in fire. */
  SKY_FIRE: { top: 0x2a0d18, mid: 0x6b1e1a, horizon: 0xc0461e, cloudA: 0.35, mix: 0.85 },
  /** M4.5 T-fix W5: calm far-forest impostor value (−25% L). */
  IMPOSTOR_CALM_L: 0.75,
  /**
   * M4.94 calm-scene fidelity (docs/milestones/m4.94/design-spec.md §10): the sky gradient is anchored to the
   * projected crest of the farthest drawn ridge (+ `glowBelow`, clamped to the band), ridge/impostor haze and the
   * calm fog take the sky's colour, a soft 2:1 cloud field, the sun placed in the visible band, a sun-side rim on
   * near trees. All fractions are of the frame height unless noted.
   */
  SKY_ANCHOR: {
    glowBelow: 0.015,
    bandMin: 0.06,
    bandMax: 0.6,
    /** Inset fallback when the far ridge is outside the inset frame. */
    insetFallback: 0.35,
    aerialT: 0.62,
    horizonBias: 0.2,
    fogToHorizon: 0.4,
    sunBandY: 0.45,
    sunYMax: 0.22,
    /**
     * Sun x [landscape, portrait (aspect < 1)]. Portrait: under the right-docked distance chip, between the meters
     * plate (≤ 0.5 W) and the stats column (≥ 0.73 W), with the disc top at least `sunTopPx` css px down.
     */
    sunX: [0.74, 0.62] as readonly [number, number],
    sunTopPx: 56,
    /** Calm haze holds below n `hazeN[0]` and joins the old fire path (factor n) by `hazeN[1]`. */
    hazeN: [0.2, 0.5] as readonly [number, number],
    /** Low (no far range, mist, bloom or LUT): calm ridge tint + [0] (capped at [1]) on top of the shifted ladder. */
    lowTint: [0.12, 0.8] as readonly [number, number],
    /** The disc stays while the mean crest covers ≤ `sunCover` of its diameter, then fades out over `sunFadeW` (H). */
    sunCover: 0.4,
    sunFadeW: 0.02,
    cloud: { freq: 6.0, aspect: 2.0, warp: 0.35, soft: 0.2, fade: [0.15, 0.62, 0.9] as readonly [number, number, number], drift: 0.0025, oct: { high: 5, medium: 4, low: 3 } },
    rim: { col: 0xffd9a0, k: { high: 0.28, medium: 0.18, low: 0 }, pow: 3.0, cap: 0.15, capVsSun: 0.6 },
  },
  /** M4.5 T-cr god-ray air mask: warm-ground rejection (sat/L smoothstep edges), horizon feather, source drop, fallback horizon (uv y). */
  RAY_AIR: { satLo: 0.25, satHi: 0.45, lLo: 0.22, lHi: 0.4, feather: 0.06, srcDrop: 0.04, horizonFallback: 0.55 },
} as const;
