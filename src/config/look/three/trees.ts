/** Tree, backdrop and foreground-trunk looks for the 3D renderer (from `render/three/`, M9.97). */

/** From `render/three/backdrop.ts` (M9.97). */
export const BACKDROP_3D = {
  C_EMIT: 0xff6a20,
};

/** From `render/three/backdropRows.ts` (M9.97). */
export const BACKDROP_ROWS_3D = {
  DENSE: 0.65,
  FINE: 0.7,
  /** Keep rates on the fine lattice: dense stands, normal forest, thin stretch next to a clearing value. */
  KEEP_DENSE: 1,
  KEEP: 0.62,
  KEEP_THIN: 0.4,
  THIN_BAND: 0.12,
  EDGE_BAND: 0.08,
  WARM: 8,
  /** Clearings keep this margin (m) inside their cell, so two neighbouring clearings never merge. */
  CELL_MARGIN: 3,
  /** Longest run (× spacing, ÷ tier density) thinning may leave between two trees outside a clearing. */
  MAX_GAP: 2.2,
  /**
   * Instance budget (decision 18): at most BLOCK_MAX of every world-fixed BLOCK lattice slots stand, so no
   * stretch is denser than one tree per `spacing` (the old even row) and a window never needs edge trimming.
   */
  BLOCK: 6,
  BLOCK_MAX: 4,
  TWIN_UP: 1.11,
  TWIN_DOWN: 0.9,
};

/** From `render/three/fgTrunk.ts` (M9.97). */
export const FG_TRUNK_3D = {
  /**
   * Foreground trunks (owner bug, M3.5): near trees framing the shot, never a slab across it.
   *
   * Clearance is in SCREEN space: a trunk may only live in the outer band at each side of the
   * frame (|NDC x| ≥ FG_BAND), thinning smoothly to nothing as its inner edge approaches the
   * central band, and it also clears the fox wherever the fox is on screen.
   */

  /** Inner edge of the central keep-out band in NDC (|x| < 0.64 = the central 64% of the width). */
  FG_BAND: 0.66,
  /** NDC over which a trunk grows from nothing to full width outside the band. */
  FG_BAND_RAMP: 0.12,
  /** Fox keep-out (NDC from the fox's screen x to the trunk's near edge) and its ramp. */
  FG_FOX_NDC: 0.14,
  FG_FOX_NDC_RAMP: 0.1,
  /** Narrow/portrait frames (aspect < 1) have no room for edge framing: trunks fade out by aspect 1.0. */
  FG_ASPECT_OFF: 1.0,
  FG_ASPECT_FULL: 1.15,
  /**
   * Trunk height above its ground point (m) and the root run below it (m). The root run sinks far below
   * any pulled-back frame bottom, so a trunk never ends in mid-air over lower visible ground (owner bug).
   */
  FG_TRUNK_H: 70,
  FG_TRUNK_ROOT: 45,
  /** Trunk anchors sit this far below the floor; the visible base is where the floor (drawn nearer) covers it. */
  FG_SINK: 0.5,
  /** The ground contact must project at least this far below the frame bottom (NDC). */
  FG_BASE_MARGIN: 0.04,
};

/** From `render/three/fgTrunkGeometry.ts` (M9.97). */
export const FG_TRUNK_GEOMETRY_3D = {
  /** Branch stubs (local +x, so the trunk is yawed to point them away from the screen centre). */
  BRANCHES: [
    { y: 5.2, len: 2.4, r: 0.085, up: 0.35, yaw: 0.25 },
    { y: 8.4, len: 1.8, r: 0.07, up: 0.2, yaw: -0.35 },
    { y: 3.1, len: 0.7, r: 0.06, up: 0.5, yaw: 0.6 },
  ] as const,
};

/** From `render/three/flora/builder.ts` (M9.97). */
export const BUILDER_3D = {
  /** Trunk diameter as a fraction of tree height (sim trunkW ≈ 0.22 + 0.025·H → ≈ 0.047 at 10 m). */
  TRUNK_W: 0.05,
};

/** From `render/three/flora/conifer.ts` (M9.97). */
export const CONIFER_3D = {
  SPIRE: { rMax: 0.115, yWide: 0.2, y0: 0.09, yLeader: 0.9, taper: 0.9, w0: 12, w1: 7, bias: 0.85, droopLo: 0.55, droopHi: 0.2, trunkTop: 0.82, stubs: [0.4, 0.55, 0.7] },
  SKIRT: { rMax: 0.145, yWide: 0.16, y0: 0.095, yLeader: 0.9, taper: 0.85, w0: 12, w1: 7, bias: 0.9, droopLo: 0.7, droopHi: 0.25, trunkTop: 0.8, stubs: [0.3, 0.48, 0.66] },
};

/** From `render/three/treeMaterial.ts` (M9.97). */
export const TREE_MATERIAL_3D = {
  /** Share of depth fog removed from tree rows beyond ~62 m (value stays below the ridges). */
  TREE_FAR_FOG_CUT: 0.6,
};

/** From `render/three/treeSpecies.ts` (M9.97). */
export const TREE_SPECIES_3D = {
  /** Crown band (id = floor(y·7)) that "gap" pines (1 in 3) hide, so sky shows through (§B.2). */
  GAP_WHORL: 4,
};

/** From `render/three/trees.ts` (M9.97). */
export const TREES_3D = {
  IGNITE_S: 1.2,
  COLLAPSE_S: 0.9,
  C_EM_IGNITE: 0xff7a2e,
  C_EM_BURN: 0xff6a20,
  C_CRACK_HOT: 0xffb060,
  C_CRACK_MID: 0xff5a1e,
  C_CRACK_COLD: 0x8a1a10,
};

/** Backdrop pine rows (3D): depth, spacing and height range per row. */
export const BACKDROP_PINE_ROWS_3D = {
  far: {
    z: -60,
    spacing: 2.6,
    hMin: 7,
    hMax: 12,
  },
  mid: {
    z: -30,
    spacing: 2.4,
    hMin: 6,
    hMax: 11,
  },
  near: {
    z: -12,
    spacing: 3.4,
    hMin: 7,
    hMax: 13,
  },
};

/**
 * Aspen fork layouts (3D), per fork `[height on the trunk, azimuth (rad), length, upward angle (°)]`. The second fork of
 * each tree points back across the trunk: 0.3 + 0.95π and 0.3 + π.
 */
export const ASPEN_FORKS_3D = {
  young: [
    [0.48, 0.3, 0.2, 40],
    [0.55, 3.2845130209103033, 0.19, 44],
    [0.63, 1.9, 0.16, 36],
    [0.7, 4.4, 0.14, 34],
    [0.76, 2.9, 0.1, 22],
    [0.78, 5.6, 0.09, 26],
  ],
  old: [
    [0.52, 0.3, 0.2, 42],
    [0.62, 3.441592653589793, 0.18, 40],
    [0.72, 1.9, 0.13, 32],
  ],
} as const;
