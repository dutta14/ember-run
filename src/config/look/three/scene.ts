/** Scene-wide looks for the 3D renderer: framing, grade, lighting, overlay, rig, shadows, props (from `render/three/`, M9.97). */

/** From `render/three/frame.ts` (M9.97). */
export const FRAME_3D = {
  /** Foreground trunks never cover the fox: full width beyond CLEAR + RAMP (m on the strip), thinning to 0 inside CLEAR. */
  FG_FOX_CLEAR: 7,
  FG_FOX_RAMP: 6,
};

/** From `render/three/grade.ts` (M9.97). */
export const GRADE_3D = {
  // M4.5 T-fix: ash-neutral mask (see GRADE_FRAG). Below ASH_SAT_LO saturation the fire grade's
  // chroma is undone by ASH_NEUTRAL_K·g; above ASH_SAT_HI it applies in full.
  ASH_NEUTRAL_K: 0.8,
  ASH_SAT_LO: 0.1,
  ASH_SAT_HI: 0.28,
};

/** From `render/three/lighting.ts` (M9.97). */
export const LIGHTING_3D = {
  SUN_CAL: 0.42,
};

/** From `render/three/look/materials.ts` (M9.97). */
export const MATERIALS_3D = {
  /** The default for a builder that declares no `look` (a small, tan animal). */
  DEFAULT_LOOK_SPEC: { contour: 'small' as const, coat: 0x9a8064, length: 0.5 },
};

/** From `render/three/look/perimeter.ts` (M9.97). */
export const PERIMETER_3D = {
  /** Revised gate (art review 2 §2). */
  RULE: { lum: 3, de: 0.15, share: 0.9, median: 2.5, weakLum: 2, weakDe: 0.1, run: 6 } as const,
};

/** From `render/three/overlay.ts` (M9.97). */
export const OVERLAY_3D = {
  /** U5 countdown ring radius in the 40-unit marker frame (sits on the plate's dark backing ring). */
  ARC_R: 17.5,
};

/** From `render/three/props.ts` (M9.97). */
export const PROPS_3D = {
  C_EMBER: 0xff5a1e,
};

/** From `render/three/rig.ts` (M9.97). */
export const RIG_3D = {
  /** M4.5 M2: a handheld drift in calm framing only (fidelity audit M2). */
  DRIFT: { DEG: 0.04, HZ: 0.15, FADE_S: 1.2 } as const,
};

/** From `render/three/shadows.ts` (M9.97). */
export const SHADOWS_3D = {
  DIST: 120,
};
