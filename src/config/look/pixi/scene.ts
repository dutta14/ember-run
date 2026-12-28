/** Scene looks for the 2D renderer: parallax, smoke veil, terrain tufts and refuge colours (from `render/pixi/`, M9.97). */

/** From `render/pixi/parallax.ts` (M9.97). */
export const PARALLAX_2D = {
  /** How far each layer polygon extends below its baseline (base px). */
  DEPTH: 1400,
  /** Design spec §A3. */
  LAYERS: [
    { baseline: 0.58, amp: 70, wavelength: 900, octaves: 3, gain: 0.45, factor: 0.05, reducedFactor: 0.05, trees: null },
    { baseline: 0.64, amp: 55, wavelength: 600, octaves: 3, gain: 0.5, factor: 0.15, reducedFactor: 0.15, trees: { gapMin: 40, gapMax: 90, hMin: 10, hMax: 18, kind: 'tip' as const } },
    { baseline: 0.7, amp: 30, wavelength: 420, octaves: 2, gain: 0.5, factor: 0.3, reducedFactor: 0.3, trees: { gapMin: 10, gapMax: 22, hMin: 24, hMax: 48, kind: 'single' as const } },
    { baseline: 0.76, amp: 18, wavelength: 300, octaves: 2, gain: 0.5, factor: 0.5, reducedFactor: 0.3, trees: { gapMin: 18, gapMax: 40, hMin: 50, hMax: 110, kind: 'double' as const } },
  ],
};

/** From `render/pixi/smokeVeil.ts` (M9.97). */
export const SMOKE_VEIL_2D = {
  RAMP_M: 6,
  MAX_ALPHA: 0.45,
};

/** From `render/pixi/terrainView.ts` (M9.97). */
export const TERRAIN_VIEW_2D = {
  TRAMPLE_FLAT: 0.35,
  TRAMPLE_TINT: 0.35,
  TUFT_LEANS: [-0.27, 0, 0.21] as const,
  /** Trampled tufts lie over ~55° toward +x (design spec §1). */
  TRAMPLE_LEANS: [0.85, 0.96, 1.05] as const,
};

/** From `render/pixi/refugeKinds.ts` (M9.97). */
export const REFUGE_KINDS_2D = {
  ROCK_TOP: 0x4a4844,
  ROCK_LIP: 0xa8a398,
  ROCK_SIDE: 0x3a3834,
  ROCK_LICHEN: [0xa4a868, 0xb89a52] as const,
  ROCK_TUFT: 0x7a8a3a,
  MEADOW_LINE: 0xe6e0d6,
};
