/**
 * Art direction (M3.5 design spec): tree species ramps, aspen, tree cards, foreground, backdrop and afterglow.
 * Render-side, never read by the sim. Colour triples are [calm, n = 0.5, n = 1] (§A.2).
 */
export const TREE_ART = {
  /** §B.3 crown ramps and §B.7 scorch per species: pine, fir, aspen. */
  TREE: {
    pine: { base: 0x1e4a2c, inner: 0x10281a, tip: 0x2f5f35, sunlit: 0xb4bc5a, nearBase: 0x1e1a16, nearTip: 0x3a2a20, scorch0: 0x4a3c24, scorch1: 0x5e3a20, groove: 0x2a1c14, plate: 0x4a3326, litPlate: 0x6a4a36, sway: 0.03, freq: 0.32 },
    fir: { base: 0x1f3a2a, inner: 0x0f2219, tip: 0x2c4a30, sunlit: 0x9bb04a, nearBase: 0x191716, nearTip: 0x302622, scorch0: 0x423624, scorch1: 0x56341e, groove: 0x22191a, plate: 0x3a302c, litPlate: 0x56463e, sway: 0.022, freq: 0.38 },
    aspen: { base: 0x4f7f3a, inner: 0x34582a, tip: 0x6f9a4a, sunlit: 0xc8c870, nearBase: 0x2a2418, nearTip: 0x4a3a26, scorch0: 0x5e4a24, scorch1: 0x6a3e1e, groove: 0x2a2420, plate: 0xcfc8b8, litPlate: 0xe6e0d2, sway: 0.04, freq: 0.45 },
    /** Species shares [pine, fir, aspen] for the gameplay row, B1, B2, B3 (§B.1). */
    shares: [
      [0.55, 0.3, 0.15],
      [0.5, 0.35, 0.15],
      [0.45, 0.45, 0.1],
      [0.4, 0.6, 0],
    ],
    /** Aspen never within this many m of a refuge span (gameplay row). */
    aspenRefugeM: 8,
    /** Scorch eases up with this time constant (s) and never decreases (§B.7). */
    scorchTau: 1.5,
    char: 0x1b1716,
  },
  /** Foreground trunks (owner bug): pine bark, haze toward fog (soft focus), fire rim strength × n. */
  FG: { plate: 0x4a3326, litPlate: 0x6a4a36, groove: 0x2a1c14, haze: 0.1, rim: 0xff7a2a, rimK: 0.9 },
  /** M96-9 foreground trunk: opacity 0 at cullScale → 1 at fadeTo (width scale), culled below cullScale or minPx css px wide (fades to minPx·2). */
  FG_TRUNK: { cullScale: 0.35, fadeTo: 0.65, minPx: 8 },
  /** W3 aspen: survivor clump (burnt), sun backlight gain, leaf-edge erosion; W9 scorch saturation cap. */
  ASPEN: { burnt: 0x2a1c14, backlit: 0xd8e070, backK: 1.6, edge: 0.35, scorchSat: 0.55 },
  /** M4.95 tree cards: needle sprays and leaf clusters (design-spec §1–§11). */
  TREE_CARDS: {
    needle: {
      aspect: 0.62,             // card width ÷ length (fixed; the shader assumes it)
      rows: 11,                 // needle rows per side per card length
      angle: 48,                // degrees forward from the twig
      w: [0.060, 0.016],        // needle full width base → tip (card lengths)
      lenJit: 0.25,             // ±length jitter: the ragged edge
      drop: [0.08, 0.45],       // fraction of needles cut short, and to what length
      thin: [0.7, 1.0, 0.4],    // tip thinning: v range, max fraction dropped
      env: [0.55, 0.25, 0.55, 0.85], // envelope: root width, full-width from v, taper from v, taper depth
      twigW: [0.045, 0.014],    // twig full width root → tip
      valJit: 0.14,             // ±value per needle
      rootShade: 0.82,          // value at a needle's base (× toward 1 at its tip)
      tipLift: 0.18,            // × tipT² toward the species tip ramp
      twig: 0x2c2418, twigK: 0.65,
      under: 0.78,              // back-face value
      fallback: { a2c: [0.35, 0.75], hard: [0.25, 0.55] }, // rows/px where needles fade to envelope
      farFallback: [22, 34],    // m of view depth over which backdrop rows fade to the envelope (M4.95 review: dark silhouettes)
      // Fallback silhouette (M4.95 art review 2: a petiole-rooted lens with 3 coarse teeth read as a fern frond):
      // a root-wide tapering wedge (width at root, taper depth) with fine swept serration sized to `px` per tooth
      // (octave-blended, clamped to `n` teeth per card length), depth `amp` × envelope.
      fallbackEnv: [0.95, 0.8],
      fallbackTeeth: { px: [3, 4], n: [4, 22], amp: 0.5 },
      bold: 1.35,               // needle/twig width × on the hard-test path
      burnShrink: [0.6, 0.7],   // needle length loss: ignition, collapse
      glowBase: 0.55,           // glow × (glowBase + (1 − glowBase)·(1 − tipT))
    },
    leaf: {
      count: [3, 6],
      R: 0.15,                  // blade radius × slot size (card units)
      tip: [0.22, 12],          // pointed tip: amount, sharpness
      base: 0.08,               // flattened base
      teeth: [26, 0.035],       // sin frequency (13 teeth a side), depth × R
      teethPx: [4, 8],          // leaf radius in px where teeth fade in
      petiole: [0.010, 0.11],   // half-width, length
      stem: [0.014, 0.55],      // half-width, top v
      jitA: 12, jitS: 0.10,     // ±degrees, ±size
      valJit: [0.85, 0.30],     // × (a + b·hash)
      yellow: [0.12, 0xb8b44a, 0.45], // fraction, colour, mix
      dark: [0.10, 0.85],       // fraction, value
      petioleCol: 0x5a5a32, petioleK: 0.6,
      under: 0xa8b48a, underK: 0.35,
      hardR: 1.15,              // blade × on the hard-test path
    },
    conifer: {
      floorY: 0.065,            // soft floor for every card vertex (fox band)
      shortT: 0.75,             // crown fraction above which sprays are short
      short: { roll: 38, minLen: 0.06 }, // short sprays: upper-card roll deg + vertical pendant, min length (M4.95 review: edge-on top read as a bare spike; art review 2: 0.08 stuck out as flat whorls)
      upper: { t: 0.6, m: 5, extra: [0.74, 0.78, 0.82, 0.855, 0.885, 0.915], len: [1.0, 0.5], tierR: 0.6 }, // LOD0 upper crown (art review 2): sprays per whorl above crown fraction t, extra short-spray whorl heights, their length × R (base + rng), tier radius × above t
      tubeR: [0.008, 0.005, 0.0025],
      u: { lift: 0.03, roll: [8, 10] },               // LOD0 upper card: lift × L, roll deg base + rng
      s: { root: [0.15, 0.10, -0.02], tip: [0.80, 0.40, -0.10], w: 0.45, roll: 40, maxT: 0.5 }, // S± side shoots only on whorls t ≤ maxT (perf cut 1, art review 2)
      t: { from: 0.70, to: 1.15, drop: -0.10, roll: 15 },
      lod1: { scale: 1.2, roll: 45 },                  // one tilted spray per branch (art review 2: the vertical T pendant read as a frond)
      tuft: [0.91, 1.0],        // leader tuft card spine y (M4.95 review: spec 0.88; shorter reads as a spire)
      tuftW: 0.55,              // tuft width × the needle aspect (narrower than a spray: no arrowhead at the tip)
      // M4.95 art review 2: camera-facing crown tiers (card kind 3), one per whorl: a serrated, drooping
      // trapezoid whose union is the conical layered spruce mass (the ridge impostor spire, in 3D rows).
      crown: {
        r: [0.62, 0.9, 1.12],   // tier radius × spruceR per LOD (LOD0: inner mass behind the sprays)
        topW: 0.18,             // tier half-width at its attach point × radius
        shape: 0.7,             // half-width profile exponent (< 1 = flares fast under the attach point)
        drop: [1.7, 0.55],      // tier height: × whorl spacing, + × radius (the drooping tips)
        tiers: [9, 10, 8],      // tiers per LOD (attach y0 → top; LOD0 9: perf, the mass sits behind the sprays)
        top: [0.92, 0.95, 0.97], // highest tier attach y per LOD (the tip tier ends in a point; LOD0 under the tuft)
        rimK: [0.1, 0.6, 0.75], // tier rimK per LOD: inner → base colour, tip lift (LOD0: the dark mass behind the sprays)
        teethPx: [3, 4],        // side serration: target px per tooth (a2c, hard)
        teeth: [3, 16],         // side teeth per tier: min, max
        amp: 0.4,               // tooth depth × half-width
        fringe: [0.1, 5],       // hanging tip fringe on the lower edge: depth (tier v), pendants per side
        shade: [0.55, 0.45],    // value under the tier above (v 1) → 1 by v shade[1]
        inner: 0.72,            // value at the trunk axis (× toward 1 at the tier edge)
        rim: 0.25,              // sun rim × (silhouette mass: no pale edge)
        normalUp: 0.3,          // cone normal up-tilt (view y) before normalising
        burnShrink: [0.3, 0.6], // tier width loss: ignition, collapse
        push: 0.04,             // offset toward the camera (local units; > the trunk's flared base radius 0.034)
        id: 7,                  // whorl id: never a gap whorl (the gap stays a subtle notch in the sprays)
      },
    },
    aspen: {
      twigs: { len: [0.5, 0.2, 0.045, 0.11], yaw: [35, 20], elev: [15, 10], sag: 0.15, r: [0.0022, 0.5] },
      lod0: { clusters: 30, rc: [0.042, 0.8, 0.4], cards: [4, 7], size: [0.050, 0.85, 0.3], push: 0.55 }, // M4.95 review: rc 0.036, size 0.040 read as a sapling
      lod1: { clusters: 9, rc: 0.055, cards: 5, size: 0.068 },
      lod2: { clusters: 4, cards: 2, size: 0.13 },
      minY: 0.54,               // cluster centre floor (cards stay ≥ 0.47)
      centre: 0.72,             // crown centre y for crownOut
    },
    normal: {                   // [crown, face] conifer; [cluster, crown, face] aspen; per LOD
      conifer: [[0.70, 0.30], [0.80, 0.20], [0.85, 0.15]],
      aspen: [[0.45, 0.35, 0.20], [0.40, 0.45, 0.15], [0.20, 0.70, 0.10]],
    },
    backlight: { k: { high: 0.3, medium: 0.22, low: 0 }, backZ: -0.35, cap: 0.30 }, // colour = TREE_ART.ASPEN.backlit; k per tier
    flutter: {
      aspen: { amp: 0.04, hz: 3.2, hzJit: 0.25, up: 0.35, wind: [0.5, 0.1, 1.2] },
      conifer: { amp: 0.008, hz: 1.4, hzJit: 0.15 },
    },
    burn: { leafDrop: [0.05, 0.80], brown: 0.25, curl: 0.35, survShrink: 0.7, scorchK: 0.5 },
    coverage: { discard: 0.02, hard: 0.5, dilate: 0.5, shadow: 0.5 },
    rimMask: [0.35, 0.65],      // card rim × (a + b·tipT)
  },
  /**
   * M4.94 W16 backdrop rows B3, B2, B1 (far → near, as `backdrop.ts` ROWS): clump-field wavelength (m), clearing
   * threshold of the field (thinner stands just above it), clearing width range (m) and the chance a clearing
   * cell holds one, spacing jitter (± fraction), tall-tree rate and height (× hMax).
   */
  BACKDROP: [
    { wave: 60, clear: 0.34, clearW: [10, 24] as readonly [number, number], clearP: 0.53, jitter: 0.35, tall: 1 / 12, tallH: 1.35 },
    { wave: 40, clear: 0.32, clearW: [6, 16] as readonly [number, number], clearP: 0.44, jitter: 0.35, tall: 1 / 12, tallH: 1.35 },
    { wave: 28, clear: 0.3, clearW: [4, 10] as readonly [number, number], clearP: 0.32, jitter: 0.35, tall: 1 / 16, tallH: 1.25 },
  ],
  /** M4.9 Track P (audit §3.5): afterglow. Burnt crowns smoulder for `crownS` s (glow `crownK`, eased out); trunk cracks cool over FIRE_FX.CRACK_COOL_S. */
  AFTERGLOW: { crownS: 10, crownK: 0.8 },
} as const;
