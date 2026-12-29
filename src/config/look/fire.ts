/**
 * Art direction (M3.5 design spec): flames, smoke, fire light, spot fires, sparks, plumes and embers.
 * Render-side, never read by the sim. Colour triples are [calm, n = 0.5, n = 1] (§A.2).
 */
export const FIRE_ART = {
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
  /** §D.4 smoke volumes: column life/growth/rise/shear and per-puff roll (rad/s); fire underlight colour [calm, n = 1]. */
  SMOKE2: { fire: [0xff8a3d, 0xff7a2a], roll: 0.1, growth: 2.2, riseK: 45, shear: 25 },
  /** Spot fires grow in (visual only): a small flare to `flare` over `flareS`, then a `rampS` smoothstep ramp to full. */
  SPOT: { flare: 0.42, flareS: 0.18, dipS: 0.22, dip: 0.28, rampS: 1.4 },
  /**
   * M96-4 carried ember: halo side = r·haloK (r = 0.35·S fresh, 0.2·S fading), α fresh/fading (reduced flash fading: haloARfFade),
   * drawn behind the head (z + haloZ); the core at the mouth (side × S). The face light keeps its old formula.
   */
  EMBER_CARRY: { haloK: 0.8, haloA: 0.42, haloAFade: 0.3, haloARfFade: 0.25, haloZ: -0.1, core: 0.08, coreFade: 0.06 },
  /** M96-1 follow-up: the refuge-banked burst rings were tuned for pale ash; on charcoal ash they out-shouted the fox.
   *  Peak α (reduced-flash α), ring width as a fraction of radius, and the inner mote ring's α share (was 0.85 / 0.45, 0.08, 0.6). */
  BANK_BURST: { a: 0.4, aReduced: 0.25, width: 0.05, moteK: 0.45 },
  /** F1/F2 flames: core → mid → tip ramp, rise speed (m/s), crown-tongue wind lean. */
  FLAME2: { core: 0xffe7a8, mid: 0xff7a2a, tip: 0xb0301a, rise: 1.2, lean: 0.25 },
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
} as const;

/** Fire spectacle budget and look (M1.5). Particle caps are per view (main / inset). */
export const FIRE_FX = {
  FLAME_CAP: 520,
  WALL_CAP: 240,
  SPARK_CAP: 220,
  SMOKE_CAP: 170,
  INSET_SCALE: 0.35,
  /** Towering plume: puffs cycling up a wind-bent column above the main fire. */
  PLUME_PUFFS: 18,
  PLUME_HEIGHT: 70,
  PLUME_RISE: 5,
  /** Burnt trees' glowing cracks cool over this many seconds (M4.9 Track P: 14 → 30, audit §3.5: trunks smoulder 15–40 s). */
  CRACK_COOL_S: 30,
  /** Heat shimmer strength (px at 720 p) and reach ahead of / behind the front (m). M96-2: 8 / 16 → 4 / 4. */
  SHIMMER_PX: 9,
  SHIMMER_AHEAD: 4,
  SHIMMER_BEHIND: 4,
  /** M96-2: flame-top height above the ground used to project the band (m), UV amplitude at full strength, spatial frequency ×. */
  SHIMMER_TOP_M: 4,
  SHIMMER_AMP: 0.0006,
  SHIMMER_FREQ: 3,
  /** M96-2: vertical band around the projected flame tops (screen UV, below / above), feather (UV), luminance gate [lo, hi]. */
  SHIMMER_BAND: [-0.03, 0.05] as readonly [number, number],
  SHIMMER_FEATHER: 0.015,
  SHIMMER_LUMA: [0.5, 1.0] as readonly [number, number],
  /** M96-3: sheet-card base erosion (bottom `band` of the card ± `erode`, noise freq across x) and stable per-card jitter (± m). */
  SHEET_BASE: { band: 0.18, erode: 0.1, noiseFreq: 5, jitterY: 0.15, jitterZ: 0.3 },
  /** M96-3: steady additive ember strip under odd burning ground columns (in the glows batch): size, height, z, α·(aI[0] + aI[1]·I). */
  GLOW_STRIP: { col: 0xff6a2a, w: 2.8, h: 0.45, y: 0.08, z: -0.3, a: 0.3, aI: [0.6, 0.4] as readonly [number, number] },
  /** M96-3: glows batch capacity (was 80; one strip per odd burning column). */
  GLOWS_CAP: 120,
} as const;
