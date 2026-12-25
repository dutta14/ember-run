/**
 * Art direction (M3.5 design spec): ground, water, ash, grass, lanes, edges, props and char.
 * Render-side, never read by the sim. Colour triples are [calm, n = 0.5, n = 1] (§A.2).
 */
export const GROUND_ART = {
  /** §C.6 ground litter [calm, n = 1]. */
  GROUND: { meadow: 0x6e6030, patch: 0x3c5a2c, grass: [0x3e5636, 0x3a2a22], litter: [0x4a3a26, 0x3e2a1e], soil: [0x2e241c, 0x241a14], body: 0x2a3c2c, ash: 0xc4beb4},
  /** §C.7 props (props.ts): deterministic per `chunkM` chunk, never inside `runBand` (z, m). */
  PROPS: {
    chunkM: 64,
    cap: 160,
    runBand: [-1.5, 3.0] as readonly [number, number],
    refugeM: 6,
    logWaterM: 10,
    floorZFar: -20,
    boulder: { stripZ: [-2.6, -1.6], floorZ: [-20, -3], stripStep: [9, 16], floorStep: [6, 10], clusterStep: [30, 50], stripSize: [0.3, 0.9], floorSize: [0.6, 1.8] },
    log: { stripZ: [-3.0, -2.4], stripStep: [35, 60], floorStep: [20, 35], len: [2.2, 4.5], r: [0.18, 0.3], yawMax: (25 * Math.PI) / 180 },
    stump: { step: [25, 40], h: [0.3, 0.6], r: [0.15, 0.25] },
    colors: { top: 0x9a968c, side: 0x6a6862, base: 0x3a3834, moss: 0x4a5a3a, bark: 0x4a3326, ring: 0x6a4a36, stumpTop: 0x8a6a48, char: 0x2a1c14, fireTint: 0x9a8a80 },
  },
  /**
   * W1 streams: water colour by distance from the bank (`shallow` at the edge → `deep` at `deepM`),
   * Fresnel sky [calm] and fire reflection, two flow-normal octaves (m/s), the wet mud band on the bank.
   */
  WATER: {
    shallow: 0x5a7f72,
    deep: 0x1f4a4a,
    deepM: 0.8,
    reflCalm: 0xa8c0d0,
    reflFire: 0xff8a4a,
    foam: 0xdfe8e4,
    flow: [0.6, 0.25] as readonly [number, number],
    mud: 0x2a2018,
    /** Wet band height above the waterline (m) and its darkening at the waterline. */
    mudM: 0.4,
    mudDark: 0.2,
    /** Bank slope extension (m): the water plane reaches this far past the span so it meets the sloped bank. */
    bankM: 0.7,
    /** W1: render-only easing of the bank toward the water (0 = sim cliff, 1 = flat), so banks slope. */
    bankEase: 0.7,
    /** W1 fix: the ease fades out over this many m outward from the bank top. */
    bankEaseM: 2.5, // gate 3 P1: 1.5 → 2.5 with a smoothstep fall-off, so the ash slopes into the bank (no ledge)
    /** W1 fix: no easing on the run lane (|z| ≤ [0]), full beyond [1], so actors never float over the drawn bank. */
    bankLaneZ: [3, 5.5] as readonly [number, number],
    /** W1 fix (gate): Fresnel cap, fire-light additive cap, failed refuge = desaturate + darken (never grey). */
    fresMax: 0.35,
    fireMax: 0.35,
    failDesat: 0.3,
    failDim: 0.1,
    /** W fix2/3: in fire the sky reflection keeps this much saturation; the unlit body follows the smoke dimming by `lightFollow`. */
    fireSkySat: 0.25,
    lightFollow: 0.5,
    /** W fix3 fire glints: gain, fbm threshold lo/hi, noise scale [x, z] (1/m), final additive factor. */
    glint: { k: 1.1, lo: 0.5, hi: 0.8, scale: [1.6, 0.3] as readonly [number, number], fireK: 0.45 },
    /** Gate 3 P1: off the run lane the bank top tints toward dry bank dirt over `bankEaseM` m (max blend), so ash never ends in a pale ledge. */
    bankTint: 0.7,
  },
  /** W8 ash: neutral grey (sat ≤ 0.12), mottling at two scales (m), charcoal stubble and white flecks. */
  // M96-1: charcoal ash (base L* 25, was #9c9893 L* 63) with sparse mid-grey patches; flecks never lighter than a patch, ~70%
  // fewer (fleckK 0.55 → 0.15, threshold 0.82/0.93 → 0.90/0.97); low dark stubble; ember warmth within warmFar m of burning cells;
  // self-light fades with the fire grade (0 at n = 1).
  ASH: {
    base: 0x3f3c39,
    floor: 0x37342f,
    dark: 0x2c2a28,
    patch: 0x6e6a65,
    fleck: 0x6e6a65,
    char: 0x1d1b1a,
    ember: 0x6a2a14,
    mottle: [0.15, 0.6] as readonly [number, number],
    stubblePer: 3,
    fleckK: 0.15,
    fleckLo: 0.9,
    fleckHi: 0.97,
    patchFreq: 0.35,
    patchLo: 0.62,
    patchHi: 0.78,
    patchK: 0.6,
    stubble: 0x2a2725,
    stubbleH: [0.14, 0.3] as readonly [number, number],
    warmNear: 0.5,
    warmFar: 3.0,
    warmMix: 0.55,
    warmEmit: 0.1,
    /** Self-light at the front / back floor in calm; × (1 − n). */
    selfLight: [0.32, 0.12] as readonly [number, number],
  },
  /** M96-6: the back floor's aerial tint = sky horizon (calm → SKY_FIRE) × aerialK; albedo lerp toward body by bodyLerp[0] + [1]·depth. */
  FLOOR_FAR: { aerialK: 0.6, bodyLerp: [0.35, 0.45] as readonly [number, number] },
  /** M96-8: front apron rows (z, m) after +24, so the ground runs below every frame bottom. */
  GROUND_APRON_Z: [30, 40] as readonly number[],
  /** W6 grass blade clusters: base → tip (calm), blade count and height range (m). */
  GRASS: { base: 0x2a3a22, tip: 0x8aa04a, blades: [5, 9] as readonly [number, number], h: [0.15, 0.45] as readonly [number, number], rmSway: 0.3 },
  /** M4.5 W fix (gate): in fire, the ground under the actor lane is darkened (−k L) within |z| ≤ half m, feathered over `feather` m. */
  // W fix2: k 0.15 → 0.08, so with A1's 15% contact ellipse the darkest point is ≈ −22% L, not −28%.
  LANE: { k: 0.08, half: 0.75, feather: 0.5 },
  /** W fix2 ember bed under burning ground: dim base glow, sparse hot spots (noise threshold lo/hi), char diffuse. */
  // Shader shape: hot-patch noise scale [x, z] (1/m) and drift (m/s), patch diffuse lift, near-camera glow fade (k over z m).
  EMBER_BED: {
    base: 0.14,
    hotLo: 0.68,
    hotHi: 0.88,
    hotK: 1.25,
    char: 0.38,
    warm: 0.22,
    scale: [1.1, 1.9] as readonly [number, number],
    drift: [0.2, -0.12] as readonly [number, number],
    lift: 0.25,
    nearK: 0.45,
    nearZ: [2, 12] as readonly [number, number],
  },
  /** M4.5 W fix3 (P0-2): burnt/live boundary — depth jitter ±m, feather width m, ember glow factor on the edge. */
  // Shader breakup of the transition band: char blotch darkening and fbm threshold; edge glow floor + noise range.
  EDGE: { jitter: 1.2, feather: 1.5, emberK: 0.5, charK: 0.32, charLo: 0.4, charHi: 0.72, glowFloor: 0.25, glowRange: 0.9 },
  /** M4.5 W fix3 (P1-4): rocks near fire — heat cap and albedo blend toward a dark warm stone (fire lights then read as lit stone). */
  // M96-5: soot (#2a2522, was the salmon-prone #3a1a12), mix 0.75 → 0.85; rocks on burnt cells go to `soot`.
  ROCK_FIRE: { k: 0.3, mix: 0.85, tint: 0x2a2522, soot: 0x24211f },
  /**
   * M96-5 props in fire light: point-light diffuse gain, rim weighting smoothstep(rimLo, rimHi, N·L), lit-colour luminance cap
   * (linear, hue kept, under the 0.95 bloom threshold); log cracks: no floor, mask smoothstep(crackLo, crackHi), emissive gain.
   * shrubEm: burning shrub emissive = ember × (shrubEm[0] + shrubEm[1]·I) (was 1.2 + 2·I). The audit's salmon "hot rock" blobs
   * are burning shrubs (understorey 'crown' emissive over the whole mass), not boulders: see decisions.md.
   */
  PROP_FIRE: { lightK: 0.5, rimLo: 0.2, rimHi: 0.7, lumaCap: 0.8, shrubEm: [0.3, 0.5] as readonly [number, number], crackFloor: 0, crackLo: 0.62, crackHi: 0.8, crackGain: 1.1 },
  /** M96-7 stream foam: edge α [fire, calm], fleck α, fire tint (× uReflFire), size fade (px), grazing fade (view y), fleck distance fade (m), glints at n = 1. */
  WATER_FOAM: {
    edgeA: [0.25, 0.55] as readonly [number, number],
    fleckA: 0.22,
    fireTint: 0.55,
    sizePx: [24, 48] as readonly [number, number],
    graze: [0.08, 0.3] as readonly [number, number],
    dist: [20, 45] as readonly [number, number],
    glintFire: 0.5,
    /** M96-7 back slope: behind the strip (−z from backZ[0] to backZ[1] m) the sky Fresnel drops to backFres× and flecks fade,
     *  so a stream climbing the back slope stays a dark water line instead of a pale sky-mirror ribbon. */
    backZ: [4, 16] as readonly [number, number],
    backFres: 0.3,
    /** M96-7: body value × backDim at full backK (unlit water read ~45% brighter than the shaded slope). */
    backDim: 0.6,
    /** M96-7: fog colour × backFog on back-slope water (matches the far-floor aerial darkening of M96-6). */
    backFog: 0.6,
  },
  /** W4 charred trunks: char albedo, up-facing ash patina, crack coverage hot → cooled (fraction). */
  CHAR: { albedo: 0x1b1716, ash: 0x6a6560 },
} as const;
