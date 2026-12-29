/** Colour palette shared by both renderers (from `render/shared/palette.ts`, M9.97). */

/** From `render/shared/palette.ts` (M9.97). */
export const PALETTE = {
  DEPTH_WEIGHT: [1.0, 0.75, 0.5, 0.3] as const,
  FIXED: {
    /** §4.1b: burnt ground reads as grey-white ash (was near-black, which read as "no ash"). */
    ashTop: 0xb6afa5,
    stubble: 0x141110,
    smolder: 0xff7a2e,
    charcoal: 0x1b1716,
    fox: 0xe07a3a,
    foxCream: 0xf6e6d2,
    ink: 0x1a120d,
    rim: 0xffb36b,
    soak: 0x8fd3dc,
    droplet: 0xbfe9ef,
    rabbit: 0xd8c8b0,
    rabbitBelly: 0xefe6d8,
    rabbitTail: 0xfbf6ee,
    emberCore: 0xfff1c2,
    emberGlow: 0xff9a3d,
    emberFade: 0xc2562a,
    driftCore: 0xffd27a,
    driftGlow: 0xff8a3d,
    plate: 0x0d161c,
    plateInk: 0xf5efe4,
    coolRing: 0x8fd3dc,
    hotRing: 0xffb36b,
    dangerRing: 0xff6a3d,
    failedRing: 0x9a948c,
    sweep: 0xfff3d6,
    smokeDark: 0x2b2224,
    smokeWarm: 0x6b4a3e,
    smolderSmoke: 0x8a837c,
    frontGlow: 0xff6a2a,
    vignette: 0x1a0806,
    // M4 T1 (design spec §1, §2): the parent owl's back (the deer coat, 2D only, went with the 2D view at M9.975).
    owlBack: 0x6a4a36,
  } as const,
};
