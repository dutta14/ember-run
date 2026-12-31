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
  /** Lit tops and upper faces: the ground props' stone (`GROUND_ART.PROPS.colors`), so the rock and boulders are one geology. */
  C_TOP: 0x9a968c,
  /** Mid value on the rock's flanks, between the lit top and the side. */
  C_SHOULDER: 0x6a6760,
  C_SIDE: 0x6a6862,
  /** Where the rock meets the ground and the deepest baked occlusion lean to this. */
  C_FOOT: 0x3a3834,
  /** Damp dark soil at the rock's foot and the worn patch at the mouth; a crevice tint for the baked occlusion. */
  C_SOIL: 0x2e2a22,
  C_MOSS: 0x4f5a2a,
  C_CRACK: 0x26241f,
  /** The crack's interior beyond `MOUTH_DARK_AT`: the darkest value on the rock (≥ 3:1 against the face). */
  C_MOUTH: 0x15130f,
  /** Self-light per band, so the granite holds its value under the fire-near grade; the interior has none. */
  GLOW_TOP: 0.25,
  GLOW_SIDE: 0.15,
  GLOW_BASE: 0.05,
  /** Every piece runs this far below the trail, so a sloping trail never shows its underside. */
  BURY: 0.6,
  /** The near face line: the front of the rock at trail level (just outside the props run band). */
  FACE_Z: -1.7,
  /** The crawl height the effects use (shimmer, anchor): clamp(MOUTH_H_K · mass.height, MOUTH_H_MIN, MOUTH_H_MAX). */
  MOUTH_H_K: 0.3,
  MOUTH_H_MIN: 1.9,
  MOUTH_H_MAX: 2.5,
  /** The interior runs this deep from `FACE_Z`, dark (`C_MOUTH`) from `MOUTH_DARK_AT` in. */
  CRACK_DEPTH: 3.2,
  MOUTH_DARK_AT: 0.8,
  /** Floor steps: ledge B and ledge C (depth from `FACE_Z`, rise above the trail; render only). */
  LEDGE_B_AT: 1.3,
  LEDGE_B_Y: 0.25,
  LEDGE_C_AT: 2,
  LEDGE_C_Y: 0.5,
  /** The owlets' side ledge at each side of the opening. */
  SIDE_LEDGE_Y: 0.6,
  SIDE_LEDGE_W: 0.45,
  /** Rock over the mouth may project this far beyond the face (above the run band). */
  LIP_OUT: 0.65,
  /** Along a rock's span, the understorey's tufts stay this far in front of the face. */
  TUFT_CLEAR: 0.3,
  /** The worn dirt patch at the mouth: this deep in front of the face, this much wider than the mouth each side. */
  WORN_D: 1.3,
  WORN_PAD: 0.7,
  /**
   * Decision 66, scale: the drawn fox is `FOX_M` × the actor scale tall (measured 1.50 m at ×1.9, 1.75 m at ×2.2);
   * the wide framing grows actors by up to `WIDE_MAX`. The pile's top stands `PILE_FOX` and the knoll's peak
   * `KNOLL_FOX` of the widest drawn fox, so a rock's height and depth are lifted (`LIFT_MAX` at most; depth
   * `DEPTH_LIFT_MAX`); the span along the trail and the mouth never change.
   */
  FOX_M: 0.79,
  WIDE_MAX: 1.25,
  PILE_FOX: 3.6,
  KNOLL_FOX: 4.1,
  LIFT_MAX: 2.2,
  DEPTH_LIFT_MAX: 1.5,
  /** The opening's apex: the pile's is `PILE_GAP_FOX` drawn (calm) fox heights, the knoll's `KNOLL_GAP_K` of its peak. */
  PILE_GAP_FOX: 1.55,
  KNOLL_GAP_K: 0.52,
  /** The opening covers the sim's mouth plus this each side at the floor; it narrows to `GAP_MID` (± `GAP_JITTER`) at half height. */
  GAP_PAD: 0.15,
  GAP_MID: 0.6,
  GAP_JITTER: 0.12,
  /** Decision 71: the pile's gap is this much wider each side at the floor and this much fuller at half height. */
  PILE_GAP_WIDEN: 0.25,
  PILE_GAP_MID_ADD: 0.08,
  /** Samples up each side of the opening's outline (the tunnel's rings). */
  RING_N: 7,
  /** The tunnel's rings start this far below the crack floor. */
  RING_DROP: 0.08,
  /**
   * Decision 74 (R2 row 18): the opening's sides stand at its full floor width (clear of the sim's mouth) up to share
   * `FOOT_T[0]` of the apex, then ease into the pointed profile by `FOOT_T[1]`.
   */
  FOOT_T: [0.14, 0.28] as const,
  /** The opening's apex sits up to this share of its half-width off the mouth's middle; its half-height share is clamped here. */
  AX_K: 0.35,
  OPEN_MID_MIN: 0.3,
  OPEN_MID_MAX: 0.85,
  /** Hash salts of the opening's profile (from `mass.seed`): left and right pointedness, their wobble phases, the apex's x. */
  OPEN_SALTS: [72, 76, 73, 77, 74] as const,
  /** Decision 74 (R2 row 19): nothing drawn, plants included, stands higher than this above the trail (= the manifest's heightM). */
  TOP_M: 9,
  /** The interior shrinks this much (share) from the face to its back wall. */
  TUNNEL_TAPER: 0.3,
  /** Dark veils across the interior at these depths, each this opaque: sheltered animals fade into the dark. */
  VEIL_AT: [0.3, 0.7, 1.25, 1.85] as const,
  VEIL_OPACITY: 0.8,
  /** Decision 71: the pile drops this many front veils, so the front row reads as a dim silhouette in the gap. */
  PILE_VEIL_SKIP: 1,
  /** Moss (pile) and turf (knoll rock tops) where the smooth normal's y passes from `MOSS_NY0` to `MOSS_NY1`. */
  MOSS_NY0: 0.45,
  MOSS_NY1: 0.8,
  /** Low-frequency noise per metre: rock value, moss patches, turf patches. */
  VALUE_FREQ: 0.35,
  MOSS_FREQ: 0.45,
  TURF_FREQ: 0.18,
  /** Radial noise of a boulder (share of its radius) and its frequency on the unit sphere: low, never spiky. */
  ROUGH: 0.12,
  ROUGH_FREQ: 1.4,
  /** Baked occlusion: probe distances along the normal (m), the darkest it gets, the ground contact band (m). */
  AO_NEAR: 0.5,
  AO_FAR: 1.3,
  AO_MIN: 0.35,
  AO_GROUND: 1.1,
  /** Shader detail (High and Medium): grain and speckle per metre and strength, lichen patches, the bump's strength. */
  GRAIN_FREQ: 3.2,
  GRAIN_K: 0.2,
  SPECK_K: 0.1,
  LICHEN_FREQ: 0.8,
  LICHEN_K: 0.4,
  BUMP_FREQ: 2.2,
  BUMP_K: 0.35,
  /** The face normal's share in the rock's shading (a facet hint over the smooth normal; 0 fully smooth). */
  FACET_K: 0.18,
  /** Every rock face takes at least this share of `C_TOP` (light granite flanks), more as it faces up. */
  TOP_LIFT: 0.3,
  /**
   * Icosphere subdivisions per tier (D13: Low simplifies, never redesigns): the hero boulders and the rest. Decision 71:
   * High's hero 3 → 2 (smooth normals carry the round silhouette).
   */
  HERO_SUB_HIGH: 2,
  HERO_SUB_MEDIUM: 2,
  HERO_SUB_LOW: 2,
  REST_SUB_HIGH: 2,
  REST_SUB_MEDIUM: 2,
  REST_SUB_LOW: 1,
  /** M9.98 decision 57: the share of rocks drawn as the boulder pile (A); the rest are the cave knoll (D). */
  PILE_SHARE: 0.5,
  PICK_SALT: 57,
  /** The pile's boulders trailing off at each end. */
  TRAIL_MAX: 4,
  /** The knoll's grid cell along the trail and its rows back from the face per tier. */
  KNOLL_CELL: 1.1,
  /** Rocks breaking through the knoll's turf up the slope, alternating sides. */
  SLOPE_ROCKS: 6,
  KNOLL_ROWS_HIGH: 8,
  KNOLL_ROWS_MEDIUM: 6,
  KNOLL_ROWS_LOW: 5,
  /** Plants per rock per tier (the forest's instanced tuft and shrub kits). Decision 71: shrubs 7/5/4 → 3/2/2. */
  TUFTS_HIGH: 36,
  TUFTS_MEDIUM: 26,
  TUFTS_LOW: 16,
  /** Decision 74 (R2 row 20): the pile plants at most this many tufts on High and Medium (decision 69's 2,352 plant triangles). */
  PILE_TUFTS: 24,
  SHRUBS_HIGH: 3,
  SHRUBS_MEDIUM: 2,
  SHRUBS_LOW: 2,
  /** The knoll's turf and its dry patches, and the plants' leaves. */
  C_GRASS: 0x4e6a36,
  C_GRASS_DRY: 0x7a7a3e,
  C_SHRUB: 0x56783c,
  /** Decision 71: the knoll's turf is pulled this share toward the biome's meadow ground colour (no putting green). */
  TURF_MEADOW_K: 0.5,
};

/**
 * M9.982 (architecture §3, decisions 5–11): the authored rock kit's assembly (`refugeKinds/rockKit.ts`). A core's
 * mouth sockets land on the sim's mouth, its wings fill each side out to the rock's ends; heights and depths follow
 * `ROCK_OUTCROP_3D` (`TOP_M`, `FACE_Z`, `DEPTH_LIFT_MAX`, the tuft caps).
 */
export const ROCK_KIT_3D = {
  /** The core's x scale (set by its sockets) may differ from 1 by at most this. */
  CORE_S_TOL: 0.15,
  /** A wing's x scale range (design-spec §2.4). */
  WING_S_MIN: 0.85,
  WING_S_MAX: 1.15,
  /** A piece's y and z scale stay within this share of its x scale (±20%). */
  ASPECT_MIN: 0.8,
  ASPECT_MAX: 1.2,
  /** Neighbouring pieces overlap this much in x (design-spec §2.3). */
  OVERLAP_MIN: 0.5,
  OVERLAP_MAX: 1,
  /** The wings end at most this far past the rock's end (x0, x1), and aim this far past it. */
  OVERHANG_M: 3,
  AIM_PAST: 1,
  /**
   * Where a side has less to fill than its smallest wing reaches, the first wing tucks this much further into the core
   * at most, in steps of `TUCK_STEP`, and its inner end stays `MOUTH_CLEAR` outside the mouth's socket.
   */
  TUCK_MAX: 3,
  TUCK_STEP: 0.25,
  MOUTH_CLEAR: 1,
  /** The most wing pieces on one side. */
  MAX_WINGS: 5,
  /** A wing's seeded scale wobble around the side's common scale (share of it). */
  WING_JITTER: 0.06,
  /** The core's front may stand this far in front of `FACE_Z` (else the core moves back): `FACE_Z` + this is the run band's near edge (decision 34). */
  FRONT_OUT: 0.2,
  /** Every piece sits this far into the ground. */
  SINK: 0.05,
  /** A wing taller than its inner neighbour at its smallest y scale sinks, by at most this share of its height. */
  WING_BURY: 0.3,
  /**
   * The pile's staircase (design-spec §2.1): a wing's top within `END_M` of its inner end stays within `STAIR_RISE` times
   * its inner neighbour's top within `END_M` of its outer end (over the ground), scaled down then sunk as above.
   */
  STAIR_RISE: 1.1,
  END_M: 1.5,
  /** Salts for the wing sequence, the knoll's first cap, the wing scale wobble and the plants. */
  SEQ_SALT: 611,
  CAP_SALT: 613,
  JITTER_SALT: 617,
  PLANT_SALT: 619,
  /** Tufts at each piece's foot and join, spread this far in x either side, this far in behind the face at most. */
  FOOT_TUFTS: 3,
  TUFT_SPREAD: 0.9,
  PLANT_Z_IN: 0.4,
  /** Tuft and shrub height scales: base plus a seeded share of `_ADD`. */
  TUFT_S: 1.4,
  TUFT_S_ADD: 0.6,
  SHRUB_S: 1,
  SHRUB_S_ADD: 0.6,
  /** Plants stay within this of the rock's ends. */
  PLANT_PAD: 2.5,
  /**
   * The core's crack as authored (`rockInterior.ts`, decision 37), measured at load: every `INTERIOR_STEP` m in from the
   * sockets to `INTERIOR_MAX`, at `INTERIOR_N` + 1 heights; it ends where it is lower than `INTERIOR_MIN`. The veils fit
   * it and reach `VEIL_INTO` m into the walls and the roof, so no lit seam shows round them. Where a wall stands more
   * than `INTERIOR_WIDE` m outside its socket, the mouth flares into the face there: no veil.
   */
  INTERIOR_STEP: 0.25,
  INTERIOR_MAX: 6,
  INTERIOR_N: 10,
  INTERIOR_MIN: 0.4,
  VEIL_INTO: 0.15,
  /** A veil also hangs `START_VEIL_IN` m in from the crack's start when that lies `START_VEIL_GAP` m in front of the first `VEIL_AT` veil (decision 44). */
  START_VEIL_IN: 0.1,
  START_VEIL_GAP: 0.1,
  INTERIOR_WIDE: 0.6,
  /** Decision 51: the knoll kit's turf texels are pulled this share toward the meadow ground (M9.98's `TURF_MEADOW_K`)… */
  TURF_MEADOW_K: 0.5,
  /** …a texel counting as turf from its green's lead over red and blue (share of green) `TURF_GREEN[0]` to fully at `[1]`. */
  TURF_GREEN: [0.1, 0.35] as const,
  /** …its albedo lifted by this (full turf)… */
  TURF_LIFT: 1.25,
  /** …and its sky (indirect) light by this, so the shade-side shoulders read near the lit meadow, not olive. */
  TURF_FILL: 2,
  /** The knoll's veils are dark to M9.98's pointed opening, `ARCH_INSET` m in from the crack's walls, and fade out to the walls (decision 50). */
  ARCH_INSET: 0.4,
  /** The veil fan's centre stands at this share of the crack's height, as M9.98's veils. */
  VEIL_CY: 0.35,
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
  ROW_DEPTH: [0.9, 1.6, 2.3] as const,
  ROW_CAP: [5, 4, 3] as const,
  /** The owlets' side ledges sit this deep. */
  LEDGE_DEPTH: 1,
  /** Slots keep this far inside the mouth's edges. */
  EDGE: 0.3,
  /**
   * Decision 74 (R2 row 21): each row's slots fit the opening's width at that row's depth, so the camera sees every
   * sheltered head through the mouth and the veils: a head stands `HEAD` × the scale over its floor, seen along a line
   * rising `VIEW_RISE` per metre toward the camera, kept `FIT_PAD` inside the opening, checked at `FIT_STEPS` + 1 depths.
   */
  HEAD: { rabbit: 0.3, deer: 0.9, owlet: 0.25 },
  VIEW_RISE: 0.3,
  FIT_PAD: 0.12,
  FIT_STEPS: 6,
  /** An owlet's side-ledge slot sits this far in from the mouth's end, or further in to fit the opening. */
  OWLET_IN: 0.5,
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
  /** Ledge rises ease over this much of the crawl's depth (small steps, never a hop arc). */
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
