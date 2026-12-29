/** Refuge looks for the 3D renderer (from `render/three/refuge*.ts` and `refugeKinds/`, M9.97). */

/** From `render/three/refuge.ts` (M9.97). */
export const REFUGE_3D = {
  AHEAD: 120,
  BEHIND: 40,
  C_SPARK: 0xdff6f8,
  C_GLINT: 0xffc27a,
};

/** From `render/three/refugeGround.ts` (M9.97). */
export const REFUGE_GROUND_3D = {
  /** Build ahead / drop behind the camera window (m), like the light columns. */
  AHEAD: 160,
  BEHIND: 60,
};

/** From `render/three/refugeKinds/meadow.ts` (M9.97). */
export const MEADOW_3D = {
  C_LINE: 0xe6e0d6,
  C_WISP: 0xb8b0a4,
  /** design-spec §5: the outline spans z −2.2…+1.8 and draws on over 600 ms. */
  Z0: -2.2,
  Z1: 1.8,
  DRAW_ON: 0.6,
  /** 0.6 m dashes / 0.4 m gaps: one dash per metre of perimeter. */
  DASH_M: 1,
};

/** From `render/three/refugeKinds/rock.ts` (M9.97). */
export const ROCK_REFUGE_3D = {
  C_DUST: 0x9a968c,
};

/** From `render/three/refugeKinds/rockFit.ts` (M9.97). */
export const ROCK_FIT_3D = {
  /** Where the rock refuge sits in depth: from behind the animals' perch rows to in front of the fox. */
  Z_MID: -0.4,
  Z_HALF: 2.3,
};

/** From `render/three/refugeKinds/rockOutcrop.ts` (M9.97). */
export const ROCK_OUTCROP_3D = {
  /**
   * The rock clearing's outcrop (design-spec §4): one chunky low-poly granite block per sim boulder.
   * Each block's flat top IS the sim surface (`RockBoulder.top`), so the fox and the animals stand on
   * what is drawn. Facet jitter stays within ±0.05 m of it.
   */
  C_TOP: 0x4a4844,
  /** Weathered edge: a touch lighter and warmer than the top (catches the sky), never a pale stroke (audit W2). */
  C_LIP: 0x5a5750,
  C_SHOULDER: 0x6a6760,
  C_SIDE: 0x4a4843,
  C_FOOT: 0x34322e,
  /** Where the rock meets the ground: damp dark soil and a moss band (the skirt), and a crack colour for joints. */
  C_SOIL: 0x2e2a22,
  C_MOSS: 0x4f5a2a,
  C_CRACK: 0x26241f,
  /** Self-light per band, so the granite holds its value under the fire-near grade; the lip is the rim. */
  GLOW_TOP: 0.35,
  GLOW_LIP: 0.3,
  GLOW_SIDE: 0.22,
  /** The lip band drops this far below the top; the sides run below the lowest ground. */
  LIP_DROP: 0.14,
  BURY: 0.35,
  /** The shoulder ring sits this fraction of the way down the side and bulges out, so blocks read as boulders. */
  SHOULDER_AT: 0.45,
  SHOULDER_OUT: 1.16,
  FOOT_OUT: 1.3,
  /** The base ring sits just above the ground and the skirt spreads out onto it (moss, soil, grass). */
  BASE_OUT: 1.24,
  SKIRT_OUT: 1.55,
};

/** From `render/three/refugeKinds/stream.ts` (M9.97). */
export const STREAM_3D = {
  C_SPARK: 0xdff6f8,
  HUDDLE_Z: [-0.8, -0.3, 0.3, 0.8] as const,
};

/** Rock outcrop lichen and tuft colours (3D). */
export const ROCK_OUTCROP_COLORS_3D = {
  lichen: {
    yellow: 0xa4a868,
    ochre: 0xb89a52,
  },
  tuft: {
    olive: 0x7a8a3a,
    straw: 0xa09050,
  },
};
