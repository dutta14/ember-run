// M4.5 A2: type-only, so config stays import-free at runtime.
import type { Species } from './sim/model';
/**
 * Art direction for both renderers (`ART`). Split into `config/art/*` in M7 WP-B.
 */

/**
 * M3.5 visual fidelity (art direction, docs/milestones/m3.5/design-spec.md). 3D renderer only;
 * render-side, never read by the sim. Colour triples are [calm, n = 0.5, n = 1] (§A.2).
 */
export const ART = {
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
  /** §C.1–C.3 ridge layers, far → near. */
  RIDGES: [
    { z: -420, hMin: 60, hMax: 230, lambda: 340, oct: 4, gain: 0.5, lac: 2.1, dx: 10, kind: 'ridged', flat: 0x6a7e8c, rock: 0x7a8690, crest: 0x8494a0, shade: 0.78, desat: [0.2, 0.8], tint: [0.72, 0.9] },
    { z: -320, hMin: 40, hMax: 150, lambda: 260, oct: 4, gain: 0.48, lac: 2, dx: 8, kind: 'mixed', flat: 0x4e6670, rock: 0x5e6a72, crest: 0x667a80, shade: 0.74, desat: [0.2, 0.7], tint: [0.55, 0.78] },
    { z: -200, hMin: 40, hMax: 80, lambda: 160, oct: 4, gain: 0.45, lac: 2, dx: 6, kind: 'warped', flat: 0x34503e, rock: 0x4e5a5c, crest: 0x4a6448, shade: 0.7, desat: [0.2, 0.6], tint: [0.38, 0.65] },
    { z: -110, hMin: 18, hMax: 40, lambda: 90, oct: 3, gain: 0.45, lac: 2, dx: 4, kind: 'rolling', flat: 0x2a4432, rock: 0x4a4e4a, crest: 0x52683e, shade: 0.66, desat: [0.15, 0.5], tint: [0.22, 0.5] },
  ],
  /** Ridges and slopes brown toward this near the fire (§C.2). */
  RIDGE_NEAR: 0x3a2a22,
  /** §C.6 ground litter [calm, n = 1]. */
  GROUND: { meadow: 0x6e6030, patch: 0x3c5a2c, grass: [0x3e5636, 0x3a2a22], litter: [0x4a3a26, 0x3e2a1e], soil: [0x2e241c, 0x241a14], body: 0x2a3c2c, ash: 0xc4beb4},
  /** §D.1 flame ramps (T = 1 → 0) and alphas. */
  FLAME: {
    wild: [0xffe68a, 0xffd668, 0xffb846, 0xff9a32, 0xff7a24, 0xe2462a, 0x9a2a1c, 0x3a2a28],
    wildT: [1, 0.85, 0.7, 0.55, 0.4, 0.25, 0.12, 0],
    wildA: [1, 1, 0.95, 0.9, 0.85, 0.7, 0.4, 0],
    back: [0xffd890, 0xffb560, 0xf08a3a, 0xc25a26, 0x7a3a20, 0xb8b0a4],
    backT: [1, 0.8, 0.6, 0.4, 0.2, 0],
    backA: [0.85, 0.85, 0.8, 0.65, 0.35, 0],
    blueRoot: 0x7fb8d8,
    /** Backburn card height factor (§D.1 "× 0.45") and wildfire height boost. */
    backH: 0.45,
    wildH: 1.1,
    /**
     * Owner feedback (choppy fire): the front creeps through each 1 m cell instead of popping.
     * `creepMin/Max` (s) bound the sub-cell creep, tied to the time between neighbour ignitions;
     * `growMin` is the floor of the 0.4–0.8 s height ramp; `fadeOut` (s) the burn-out release;
     * `tailFuel` the fuel fraction below which flames shrink; `preheat` the heat ratio that starts the pre-glow;
     * `maxDelay` (s) caps how far the creeping edge may trail the sim (readability beats smoothness).
     */
    front: { creepMin: 0.15, creepMax: 0.8, growMin: 0.4, fadeOut: 0.4, tailFuel: 0.3, preheat: 0.3, maxDelay: 0.5 },
  },
  /** §D.4 two-tone smoke [calm, n = 1]. */
  SMOKE: { top: [0xb8b4ae, 0x6a5452], shade: [0x5a5250, 0x2b2224], back: 0xc8c0b4 },
  /** §D.5 firelight. */
  FIRELIGHT: { distance: 32, intensityK: 1.15, back: 0xffb060 },
  /** §E.3 grade LUTs. */
  GRADE: {
    size: 32,
    calm: { shadow: 0x2a4a5a, sStr: 0.35, mid: 0xf6efe4, mStr: 0.15, hi: 0xffe6c0, hStr: 0.25, lift: 0.03, contrast: 1.06, sat: 0.92 },
    fire: { shadow: 0x3a1a2a, sStr: 0.45, mid: 0xffcfa8, mStr: 0.3, hi: 0xffc890, hStr: 0.35, lift: 0.04, contrast: 1.12, sat: 1.04 },
    hueProtect: 0.7,
  },
  /** §E.2 shadows. */
  SHADOW: { mapSize: 1024, halfX: 32, top: 24, strength: [0.55, 0.3] },
  /**
   * §G fox/rabbit outlines and the refuge ring backing. M3.6 owner bug: the dark line is thin and soft in calm
   * (≈1 px at 1×, colour `*Soft`) and thickens to the full width and ink colour only as the fire nears (`fox`/`rabbit`
   * are [calm, fire] widths in local units). Parts smaller than `minPart` (eyes, nose) get no hull of their own.
   */
  OUTLINE: { fox: [0.01, 0.03], rabbit: [0.01, 0.028], minPart: 0.03 },
  /**
   * Dual outline (fire-scene contrast): warm-white outer halo beyond the dark line, ≈2 px at 1× when full.
   * M3.6 owner bug: fully off in calm; ramps in from `rampM[0]` metres of fire gap to full at `rampM[1]`.
   */
  HALO: { color: 0xfff1dc, fox: 0.065, rabbit: 0.06, rampM: [30, 15] },
  // ── M4.5 A1: actor look (actor-fidelity-spec §2, R1–R5) ──
  /**
   * The actor look that replaces the halo. Rows are [calm n<0.15, approaching n≈0.45, crown n≥0.8], blended
   * with grade.ts smoothstep; `smoke` and `soak` rows override by s and soak. Colours sRGB hex.
   */
  LOOK: {
    /** k [calm, fire]: the contour darkens toward 0.30 × coat in fire (art review §3.6). */
    contour: { px: [1.0, 1.25], pxSmall: [0.85, 1.1], k: [0.22, 0.3], maxL: 0.03, alpha: [0.85, 1] },
    /** Spec §2.2 table, tuned by the A1 probe and the art review §3.2 (warm rim wider and stronger in fire). */
    warm: { col: [0xffcf9a, 0xffb36b, 0xffa04d], pow: [2.4, 2.0, 1.8], i: [0.4, 1.2, 1.6] },
    cool: { col: [0xbcd6f2, 0xb0c4dc, 0x9fb2c8], pow: [2.0, 2.4, 3.0], i: [0.65, 0.35, 0.14] },
    smoke: { warm: 0xff9a5a, warmPow: 2.6, warmI: 0.55, cool: 0xc8b8a8, coolPow: 3.0, coolI: 0.12, s: [0.35, 0.6] },
    /** Cool rim on the lower legs, ramped in by fire nearness so legs separate from orange ground (A1-16).
     *  `h`: the band fades out between h[0] and h[1] × body length above the feet. */
    leg: { col: 0xa8c6e4, pow: 1.8, i: [0, 0.6], h: [0.2, 0.36] },
    /** Soak: cool-rim blend (coolPow/coolI) plus an always-on wet sheen (`sheenPow`/`sheenI`, not gated by facing). */
    soak: { warmK: 0.6, cool: 0x8fd3dc, coolPow: 3.0, coolI: 0.45, sheenPow: 3.0, sheenI: 0.45 },
    /** Carried-ember glow on the fox body: radius (m) and peak intensity. */
    ember: { r: 0.6, i: 0.9 },
    /** Albedo lift [calm, fire] for a family with no row in `liftBy`, capped at liftMax. */
    lift: [0.2, 0.25],
    /** Per-species body lift (art review §3.3): mid-brown coats sit at the ground value, so they lift more. */
    /** A [calm, fire] pair blends with fire nearness (art review 2 §2: fox 0.20 → 0.24 in fire). */
    // M4.5 A2 code review: keyed by actor family (no `as Record<string, …>`), so a missing species fails tsc.
    liftBy: { fox: [0.2, 0.24], rabbit: 0.28, deer: 0.28, owlet: 0.3 } as const satisfies Record<Species | 'fox', number | readonly [number, number]>,
    /** Parent owl (decorative, no follower row): mid-coat for its look. */
    parentCoat: 0x6e5440,
    liftMax: 0.3,
    /** R5a: backlit edge colour, ramp bgL 0.12 → 0.30 to intensity 0 → max, 250 ms fade. */
    backlit: { col: 0xffe2bf, bgL: [0.12, 0.3], max: 1.6, fadeS: 0.25 },
    /** R5b: local backdrop in every mood (art review §3.4): on below `on`, off above `off`, α [calm, fire/smoke] (art review 2: fire 0.6). */
    backdrop: { col: 0x0d0a08, on: 3.5, off: 3.9, a: [0.3, 0.6], inS: 0.3, outS: 0.6, size: 1.8, push: 0.6 },
    /** R4: contact shadow peak α [calm, fire], size × body length, colour. */
    shadow: { a: [0.55, 0.4], w: 1.15, h: 0.45, col: 0x0b0806 },
    /** Contact-zone stage: a wide feathered ellipse that darkens the ground under each actor by α (≈ 15% L). */
    stage: { a: 0.15, w: 3.0, h: 1.5 },
    /** CPU body-luminance light factor [calm, fire] and the no-sensor background curve [calm, fire, smoke]. */
    bodyLight: [0.9, 0.7],
    fireBgL: [0.06, 0.16, 0.12],
    /** Contrast sensor: async framebuffer readback every `every` frames, ≤ `cap` device px per side per actor. */
    sensor: { every: 10, cap: 96, timeout: 8 },
  },
  /** Foreground trunks (owner bug): pine bark, haze toward fog (soft focus), fire rim strength × n. */
  FG: { plate: 0x4a3326, litPlate: 0x6a4a36, groove: 0x2a1c14, haze: 0.1, rim: 0xff7a2a, rimK: 0.9 },
  /** §F.1 per-tier art features. */
  TIER: {
    high: { lod: [0, 1, 2], density: 1, swayZ: true, gusts: true, flutter: true, bark: 2, translucency: 2, ridges: 4, mist: true, clouds: 2, litter: 2, props: 1, flameOct: 3, tear: true, streaks: true, shadows: 'map', godRays: true, lut: true },
    medium: { lod: [0, 1, 2], density: 0.85, swayZ: false, gusts: true, flutter: true, bark: 1, translucency: 1, ridges: 4, mist: true, clouds: 2, litter: 1, props: 0.7, flameOct: 2, tear: false, streaks: true, shadows: 'blob', godRays: false, lut: true },
    low: { lod: [1, 2, 2], density: 0.6, swayZ: false, gusts: false, flutter: false, bark: 0, translucency: 0, ridges: 3, mist: false, clouds: 1, litter: 0, props: 0.4, flameOct: 1, tear: false, streaks: false, shadows: 'actors', godRays: false, lut: false },
  },
  // ── M3.7 Engineer B: world detail (props, smoke volumes, spot-fire ramp, ground glow) ──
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
  /** §D.4 smoke volumes: column life/growth/rise/shear and per-puff roll (rad/s); fire underlight colour [calm, n = 1]. */
  SMOKE2: { fire: [0xff8a3d, 0xff7a2a], roll: 0.1, growth: 2.2, riseK: 45, shear: 25 },
  /** Spot fires grow in (visual only): a small flare to `flare` over `flareS`, then a `rampS` smoothstep ramp to full. */
  SPOT: { flare: 0.42, flareS: 0.18, dipS: 0.22, dip: 0.28, rampS: 1.4 },
  // ── M4.5 track W: ground and water (fidelity audit W1, W6–W8, W10, W13, #8) ──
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
  /** W13 calm haze: blue-grey aerial target; beige fog returns only once smoke > `smokeKeep`. */
  HAZE: { calm: 0x8a9aac, /* M4.5 T-fix3 P0-1 (= IMPOSTOR.aerialCalm) */ k: 0.7, smokeKeep: 0.2 },
  /** #8 god-ray mask: no shafts below the horizon − `below` (fraction of view height); ground cap (HDR). */
  RAYS: { below: 0.05 },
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
  /** M96-9 foreground trunk: opacity 0 at cullScale → 1 at fadeTo (width scale), culled below cullScale or minPx css px wide (fades to minPx·2). */
  FG_TRUNK: { cullScale: 0.35, fadeTo: 0.65, minPx: 8 },
  /**
   * M96-4 carried ember: halo side = r·haloK (r = 0.35·S fresh, 0.2·S fading), α fresh/fading (reduced flash fading: haloARfFade),
   * drawn behind the head (z + haloZ); the core at the mouth (side × S). The face light keeps its old formula.
   */
  EMBER_CARRY: { haloK: 0.8, haloA: 0.42, haloAFade: 0.3, haloARfFade: 0.25, haloZ: -0.1, core: 0.08, coreFade: 0.06 },
  /** M96-10 owlet read at 12 px (render only): scale ×, facial disc, disc radii (y, z), rim ramp [lo, width], pupils, eye spacing, ear tufts (r, h), colour, splay (°), ride seat scale. */
  OWLET_LOOK: {
    scale: 1.3,
    disc: 0xe2d6c2,
    discR: [0.08, 0.09] as readonly [number, number],
    rim: [0.2, 0.2] as readonly [number, number],
    pupilR: 0.042,
    eyeZ: 0.041,
    tuft: [0.026, 0.07] as readonly [number, number],
    tuftCol: 0x2e2419,
    tuftSplay: 26,
    /** Tuft centre height (× head scale; was 0.105): raised so the taller, splayed tips clear the crown by ≥ 0.05·s. */
    tuftY: 0.124,
    ride: 0.8,
  },
  /** M96-10 owl swoop wings: dark leading edge, primaries and their tips, fan (° start, step), primary width, flap-0 hold either side of the pickup (s). */
  OWL_WING: { edge: 0x241a12, primary: 0x3b2e24, tip: 0x5a4a3c, fan: [-10, 16] as readonly [number, number], primaryW: 0.02, holdS: 0.15 },
  /** M96-1 follow-up: the refuge-banked burst rings were tuned for pale ash; on charcoal ash they out-shouted the fox.
   *  Peak α (reduced-flash α), ring width as a fraction of radius, and the inner mote ring's α share (was 0.85 / 0.45, 0.08, 0.6). */
  BANK_BURST: { a: 0.4, aReduced: 0.25, width: 0.05, moteK: 0.45 },
  // ── M4.5 track T: trees, sky and fire (fidelity audit W3, W4, W5, W9, W11, F1, F2) ──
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
    backlight: { k: { high: 0.3, medium: 0.22, low: 0 }, backZ: -0.35, cap: 0.30 }, // colour = ART.ASPEN.backlit; k per tier
    flutter: {
      aspen: { amp: 0.04, hz: 3.2, hzJit: 0.25, up: 0.35, wind: [0.5, 0.1, 1.2] },
      conifer: { amp: 0.008, hz: 1.4, hzJit: 0.15 },
    },
    burn: { leafDrop: [0.05, 0.80], brown: 0.25, curl: 0.35, survShrink: 0.7, scorchK: 0.5 },
    coverage: { discard: 0.02, hard: 0.5, dilate: 0.5, shadow: 0.5 },
    rimMask: [0.35, 0.65],      // card rim × (a + b·tipT)
  },
  /** W4 charred trunks: char albedo, up-facing ash patina, crack coverage hot → cooled (fraction). */
  CHAR: { albedo: 0x1b1716, ash: 0x6a6560 },
  /** W5 far-forest impostors: aerial targets [calm, fire], value steps per row, ridge fbm ±; crest tip band (× |z|), empty-cell and 1.5× spire rates. */
  IMPOSTOR: { aerialCalm: 0x8a9aac, aerialFire: 0x5a3a40, aerialK: 0.55, valueStep: 0.08, tipBand: 0.016, tipGap: 0.2, tipSpire: 0.1 },
  /** W11 sky cloud layer: fbm coverage, drift scale, fire structure (smoke-lit undersides). */
  SKY_CLOUD: { cover: 0.55, /* M4.94 (was 0.52) */ scale: 2.2, lit: 0xf4ece0, shade: 0x8e98aa, fireLit: 0xd86a3a, fireShade: 0x3a2228 },
  /** F1/F2 flames: core → mid → tip ramp, rise speed (m/s), crown-tongue wind lean. */
  FLAME2: { core: 0xffe7a8, mid: 0xff7a2a, tip: 0xb0301a, rise: 1.2, lean: 0.25 },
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
  /**
   * M4.5 T-cr F2 crown flame body (fractions of tree height H unless noted): main/side tongue width,
   * height and base; side offset; height cap; presence → size/α gains; shader lick freq (rad/m-ish),
   * lick notch depth and side taper exponent.
   */
  CROWN_TONGUE: {
    mainW: 0.52, sideW: 0.4, mainH: 0.78, sideH: 0.6, mainBase: 0.3, sideBase: 0.44, sideOffset: 0.09, cap: 0.85,
    presenceK: 1.6, alphaK: 2.2, lickFreq: 7.5, notch: 0.3, taper: 0.95,
  },
  /** M4.5 T-cr sparks: streak length clamp (× size), lightning-arc segments, widths (m) and chord overlap. */
  SPARK_STREAK: { lenMin: 3, lenMax: 5, arcSegJump: 14, arcSegHop: 4, arcWJump: 0.34, arcWHop: 0.16, arcOverlap: 1.35 },
  /** M4.5 T-cr god-ray air mask: warm-ground rejection (sat/L smoothstep edges), horizon feather, source drop, fallback horizon (uv y). */
  RAY_AIR: { satLo: 0.25, satHi: 0.45, lLo: 0.22, lHi: 0.4, feather: 0.06, srcDrop: 0.04, horizonFallback: 0.55 },
  /** M4.9 Track P (physics audit §8): gait and landing, driven by the actual ground speed (m/s), never by MOVE constants. */
  MOTION: {
    /**
     * Fox gallop. Cadence (Hz) = hz0 + perV·v, soft-capped at hzMax (knee width hzKnee): above the trot→gallop
     * transition, stride length carries the speed (Heglund 1974, ≈ 3.5 Hz for a 6 kg fox). Duty factor falls
     * walk → trot → fast gallop over dutyV. `suspension` is the gallop's centre-of-mass lift (fox-local units),
     * blended in over gallopV; `swingLift` the swing paw's lift (× leg reach); `crouchMax` caps the run crouch
     * that keeps every stance paw on the ground.
     */
    fox: {
      hz0: 1.1, perV: 0.3, hzMax: 3.8, hzKnee: 0.5,
      duty: [0.62, 0.32, 0.2] as readonly [number, number, number], dutyV: [0, 4, 12] as readonly [number, number, number],
      suspension: 0.022, suspensionU: 0.875, trotBob: 0.0125, gallopV: [6, 10] as readonly [number, number], swingLift: 0.3, crouchMax: 0.075,
      /** Body-bob shape: trot low point (cycle phase) and the gallop's 2nd/1st harmonic weights. */
      trotLowU: 0.05, galH2: 0.6, galH1: 0.4,
      /** Body pitch nod and haunch (spine) flex amplitudes (rad) and their cycle phases; trot bob gain per carried animal. */
      nod: (3 * Math.PI) / 180, nodU: 0.2, flex: (6 * Math.PI) / 180, flexU: 0.82, trotLoadK: 0.2,
      /** Swing fraction over which a fore leg's elbow flips to fold the carpus back. */
      kneeFlip: 0.25,
    },
    /** Landing squash = base + perImpact·clamp((impact − i0) / range) (audit §8.3), held then eased back (s). */
    land: { base: 0.06, perImpact: 0.12, i0: 6, range: 10, holdS: 0.09, recoverS: 0.14, loadK: 0.12 },
    /**
     * Follower leg-cycle cadence (Hz, one 2π gait phase; hoppers bounce twice per cycle) = hz0 + perV·v ≤ max.
     * Rabbits hop at 2× this (≈ 4.1 Hz at 7.5 m/s); deer stride ≈ 2.7 Hz. `strideMax` caps the leg swing
     * scale a jointed follower may take to keep its hooves planted; hoppers ramp to full swing by `hopRampV` m/s.
     */
    cadence: {
      rabbit: { hz0: 1.5, perV: 0.075, max: 2.6 },
      deer: { hz0: 1.6, perV: 0.15, max: 3.4 },
      owlet: { hz0: 1, perV: 0.17, max: 3 },
    },
    strideMax: 2.4,
    hopRampV: 2.5,
    /**
     * Gate P1-2 (stream bank exit): within `margin` m of the water the fox's slope/air body pitch is clamped to
     * ±pitchMax rad (23°), eased in and out over easeS s, so climbing a bank reads as stepping out, not sitting up.
     */
    wade: { pitchMax: 0.4, margin: 1, easeS: 0.15 },
    /**
     * Owner bug (M4.9): an airborne pose instead of the gait clock. `jump` phase 0 take-off … 0.5 apex … 1 landing is
     * read from the vertical speed (0.5 − 0.5·vy / vRef); the gait phase holds in the air and the pose blends in/out
     * over blendS. Animals count as airborne `airH` m above the ground. Keys are [take-off, apex, landing] angles
     * (rad, bone-local, + swings forward / nose up); `legs` only where the rig has jointed legs. Landing: the body
     * dips landDip × its height (and squashes, if it squashes) by the impact speed, over MOTION.land's hold/recover.
     */
    air: {
      blendS: 0.1, airH: 0.12, vRef: 6, jumpTau: 0.04, earBack: -0.35, landDip: 0.06,
      fox: {
        pitch: [0, 0, 0] as Key3,
        legs: { foreUp: [0.75, 0.6, 0.62] as Key3, foreLo: [-1.5, -1.7, -0.15] as Key3, hindUp: [-1, -0.85, -0.12] as Key3, hindLo: [0.2, 0.32, 0.95] as Key3 },
      },
      deer: {
        pitch: [0.18, 0, -0.14] as Key3,
        legs: { foreUp: [0.9, 0.75, 0.75] as Key3, foreLo: [-1.9, -2.3, 0.05] as Key3, hindUp: [-0.8, -1, 0.4] as Key3, hindLo: [0.15, 0.08, 0.7] as Key3 },
      },
      rabbit: { pitch: [0.3, 0.05, -0.25] as Key3 },
      owlet: { pitch: [0.15, 0, -0.1] as Key3 },
    },
  },
  /**
   * M4.9 Track P (audit §7): the smoke column as advected parcels. Each puff integrates a wind history (histStep s ×
   * histN slots, longer than the longest puff life), low-passed with `tau` s, at a drift speed of
   * (calm + k·wMax·tanh(w / wMax))·max(floor, (h / hRef)^shearExp): buoyant and upright near the source, bending with
   * height, lagging gusts aloft. `steps` integration samples per puff. Short-lived puffs (crowns, wisps) bend as
   * age^bendExp instead.
   */
  PLUME: {
    histStep: 0.25, histN: 96, tau: 1.5, calm: 0.6, k: 1.7, wMax: 5, hRef: 30, shearExp: 0.3, floor: 0.25, steps: 10, bendExp: 1.6,
    /** Column puff life (s) ± variance, its decelerating rise rate, the trunk's rise speed (m/s) and the wisp lean per unit wind. */
    life: 16, lifeVar: 6, riseK: 2.4, trunkRise: 20, wispLean: 2.4,
  },
  /** M4.9 Track P: sparks and embers relax toward the wind (×k) at `rate` (1/s), the way light embers are carried; ground dust toward the slower near-ground wind (×dustK). */
  EMBER_DRIFT: { k: 0.9, rate: 1.6, dustK: 0.35, dustRate: 3 },
  /** M4.9 Track P (audit §3.5): afterglow. Burnt crowns smoulder for `crownS` s (glow `crownK`, eased out); trunk cracks cool over FIRE_FX.CRACK_COOL_S. */
  AFTERGLOW: { crownS: 10, crownK: 0.8 },
} as const;

/** Airborne-pose keyframes [take-off, apex, landing]. */
type Key3 = readonly [number, number, number];
