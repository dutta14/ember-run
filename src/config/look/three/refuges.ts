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

/** From `render/three/refugeKinds/rockOutcrop.ts` (M9.97; M9.98 the granite tor, design-spec §2–3). */
export const ROCK_OUTCROP_3D = {
  /** Lit tops and upper faces: the ground props' stone (`GROUND_ART.PROPS.colors`), so tor and boulders are one geology. */
  C_TOP: 0x9a968c,
  C_SHOULDER: 0x6a6760,
  C_SIDE: 0x6a6862,
  /** The lowest 0.4 m of every block (ambient occlusion into the ground). */
  C_FOOT: 0x3a3834,
  /** Where the rock meets the ground: damp dark soil and a moss band (the skirt), and a crack colour for joints. */
  C_SOIL: 0x2e2a22,
  C_MOSS: 0x4f5a2a,
  C_CRACK: 0x26241f,
  /** The crack's interior beyond `MOUTH_DARK_AT`: the darkest value on the rock (≥ 3:1 against the face). */
  C_MOUTH: 0x15130f,
  /** Self-light per band, so the granite holds its value under the fire-near grade; the interior has none. */
  GLOW_TOP: 0.25,
  GLOW_SIDE: 0.15,
  GLOW_BASE: 0.05,
  /** Every block runs this far below the trail, so a sloping trail never shows its underside. */
  BURY: 0.6,
  /** The near face line (just outside the props run band) and its seeded undulation. */
  FACE_Z: -1.7,
  FACE_WOBBLE: 0.4,
  /** The face leans back this many metres per metre of height (8–15°), except under the lip. */
  BATTER: 0.18,
  /** Horizontal sheeting joints every ~SHEET_M of height; vertical joints every ~JOINT_M along x (±40 %). */
  SHEET_M: 1.6,
  JOINT_M: 3.2,
  /** A sheet overhangs the one below it by this much (the stacked read). */
  OVERHANG: 0.2,
  /** The ends nose down to this height over their last NOSE_M metres. */
  NOSE_H: 1.25,
  NOSE_M: 2.5,
  /** The near shoulder's height, the middle step's and the far step's share of `mass.height`. */
  SHOULDER_H: 1.6,
  MIDDLE_K: 0.55,
  FAR_K: 0.5,
  /** The summit is centred over the mouth, this far either side. */
  SUMMIT_HALF: 3,
  /** The mouth's drawn height: clamp(MOUTH_H_K · mass.height, MOUTH_H_MIN, MOUTH_H_MAX). */
  MOUTH_H_K: 0.3,
  MOUTH_H_MIN: 1.9,
  MOUTH_H_MAX: 2.5,
  /** The opening narrows to this width at its top (an inverted, rounded V). */
  MOUTH_TOP_W: 1.6,
  /** The interior runs this deep from `FACE_Z`, dark (`C_MOUTH`) from `MOUTH_DARK_AT` in. */
  CRACK_DEPTH: 2.4,
  MOUTH_DARK_AT: 1,
  /** Floor steps: ledge B and ledge C (depth from `FACE_Z`, rise above the trail; render only). */
  LEDGE_B_AT: 0.9,
  LEDGE_B_Y: 0.25,
  LEDGE_C_AT: 1.6,
  LEDGE_C_Y: 0.5,
  /** The owlets' side ledge at each jamb. */
  SIDE_LEDGE_Y: 0.75,
  SIDE_LEDGE_W: 0.45,
  /** The lip projects this far beyond the face; the jambs come forward this much; the sill is this tall. */
  LIP_OUT: 0.65,
  LIP_T: 0.9,
  JAMB_OUT: 0.2,
  SILL_H: 0.2,
  /** The sill's step reaches this far in front of the face. */
  SILL_D: 0.3,
  /** The lip's shadow band under it. */
  SHADOW_BAND: 0.4,
  /** Lichen on the upper 60 % and moss on the shaded lower faces: the share of vertices each covers. */
  LICHEN: 0.2,
  MOSS: 0.15,
  /** Ring segments per block on High, Medium and Low (D13: Low simplifies, never redesigns). */
  SEG_HIGH: 10,
  SEG_MEDIUM: 8,
  SEG_LOW: 6,
  /** Low satellite boulders at the ends, behind the face, on High and Medium. */
  SATELLITES_HIGH: 3,
  SATELLITES_MEDIUM: 2,
};

/** M9.98 design-spec §2.4: the rock apron's drawn ground and the low fire on it (render only). */
export const ROCK_APRON_3D = {
  /** Decomposed-granite gravel on the bare columns (not grass, not ash, not the faces). */
  C_GRUS: 0x7e7668,
  /** How far a bare column takes the grus colour, and how far a vegetated one leans to dry straw and soil. */
  BARE_K: 0.85,
  DRY_K: 0.35,
  /** Apron tufts are this share of the bed's height and lean this far to straw. */
  TUFT_H: 0.45,
  TUFT_STRAW: 0.6,
  /** Ground flames over the apron: at most FLAME_H_MAX m at FUEL_REF initial load (scaled by the column's load). */
  FLAME_H_MAX: 0.6,
  FUEL_REF: 0.4,
  /** A burning apron cell's flames stand at least this share of its fuel-scaled cap, fading with the cell (thin fuel's raw
   * height falls under the 0.2 m sliver cut, leaving only the bed's glow), as narrow tongues this wide rather than sheets. */
  FLAME_FLOOR_K: 0.85,
  TONGUE_W: 0.7,
  /** Ground sheets there sit in front of the face, from FACE_Z + SHEET_Z0 to SHEET_Z1. */
  SHEET_Z0: 0.3,
  SHEET_Z1: 0.8,
};

/** M9.98 design-spec §4: where sheltered animals settle in a rock's crack, and how they crawl in (render only). */
export const ROCK_SHELTER_3D = {
  /** Rows A, B, C: depth from `FACE_Z` and slots per row at ×1 scale. */
  ROW_DEPTH: [0.5, 1.1, 1.8] as const,
  ROW_CAP: [5, 4, 3] as const,
  /** The owlets' side ledges sit this deep. */
  LEDGE_DEPTH: 0.6,
  /** Slots keep this far inside the mouth's edges. */
  EDGE: 0.3,
  /** The crawl's phases (shares of `CRAWL_S`): turn in to the threshold, crawl to the slot, turn and settle. */
  TURN_END: 0.2,
  CRAWL_END: 0.75,
  /** The threshold sits this far in front of the face; the crawl runs at this share of the gait. */
  THRESHOLD: 0.4,
  CRAWL_GAIT: 0.5,
  /** Body lowered while crawling (vertical squash). */
  CRAWL_SQ: 0.82,
  /** Idle bob under the lip at this share of the open-air one; the cheer hop capped at this × the scale. */
  IDLE_K: 0.5,
  CHEER_MAX: 0.04,
  /** Escaping at a rock (until M9.99): ease this far deeper and fade over the last FADE_S seconds. */
  DEEPER: 0.6,
  FADE_S: 0.6,
  /** Ledge and sill rises ease over this much of the crawl's depth (small steps, never a hop arc). */
  STEP_W: 0.12,
  /** The world marker floats this far above the mouth's top, on the face. */
  MARKER_UP: 0.8,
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
