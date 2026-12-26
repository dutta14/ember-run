import type { Rgb } from '../colorMath';
import type { Color, MeshBasicMaterial, MeshLambertMaterial, Vector2, Vector3 } from 'three';

/**
 * Actor look system (M4.5 A1, actor-fidelity-spec §2): readability from light and value, not a halo.
 * Species files declare only a `LookSpec` (form, colour and motion stay theirs); one `ActorLook` per
 * actor family owns the materials and uniforms, and `applyMood(look, mood)` drives them each frame.
 */

/** Contour width class (spec §2.1 table): `large` fox, deer, parent owl; `small` rabbit, owlet. */
export type ContourClass = 'large' | 'small';

/** What a species declares about its look. Optional on `ActorBuilder`; defaults to `DEFAULT_LOOK_SPEC`. */
export interface LookSpec {
  contour: ContourClass;
  /** Mid-coat albedo (sRGB hex): the CPU body-luminance estimate for the contrast sensor (R5). */
  coat: number;
  /** Body length in animal-local units (contact-shadow size, R4: 1.15 × by 0.45 ×). */
  length: number;
  /** Albedo lift for this species (ACTOR_ART.LOOK.liftBy): a constant or [calm, fire]; omitted → the mood-blended global lift. */
  lift?: number | readonly [number, number];
  /** Contrast-sensor box width as a fraction of the actor's on-screen height (ContrastSensor `wk`); omitted → 0.6. */
  senseW?: number;
}

/** The world facts one actor family's look responds to this frame. */
export interface LookMood {
  /** Smoothed fire nearness 0..1. */
  n: number;
  /** Smoke veil 0..1. */
  s: number;
  /** Soak 0..1. */
  soak: number;
  /** Sensed background luminance behind the family's most exposed actor (0..1); null when unknown (Low tier, title). */
  bgL: number | null;
  /** Seconds since the last frame (fades: backlit 250 ms, backdrop 300/600 ms). */
  dt: number;
}

/** Linear RGB triple (shared colour helper type; `LookParams` colours are written in place). */
export type { Rgb } from '../colorMath';

/** Resolved look for a mood: the pure output of `lookParams` (unit-tested), before smoothing. */
export interface LookParams {
  /** Contour width in CSS px (×DPR in the shader via the drawing-buffer size) and its colour mix. */
  contourPx: number;
  contourAlpha: number;
  warmCol: Rgb;
  warmPow: number;
  warmI: number;
  coolCol: Rgb;
  coolPow: number;
  coolI: number;
  /** Albedo lift, capped at ACTOR_ART.LOOK.liftMax (0.30). */
  lift: number;
  /** Contour darkness k (coat × k): 0.22 calm → 0.30 fire. */
  contourK: number;
  /** Lower-leg cool rim intensity (0 in calm, ACTOR_ART.LOOK.leg.i[1] in fire). */
  legI: number;
  /** R5a backlit-edge target intensity 0..1.6. */
  backlit: number;
  /** R5b local-backdrop target alpha 0..0.60 (0.3 calm → 0.6 fire/smoke). */
  backdrop: number;
  /** R4 contact-shadow peak alpha. */
  shadowA: number;
  /** Smoke-row weight 0..1 (the rims' blend toward ACTOR_ART.LOOK.smoke). */
  smokeK: number;
}

/** Shader uniforms one family shares between its lit and contour materials. */
export interface LookUniforms {
  uWarmCol: { value: Color };
  uWarmPow: { value: number };
  uWarmI: { value: number };
  uCoolCol: { value: Color };
  uCoolPow: { value: number };
  uCoolI: { value: number };
  /** View-space unit direction to the hottest fire light (default (−1, 0.2, 0)). */
  uFireDirV: { value: Vector3 };
  uBacklit: { value: number };
  uLift: { value: number };
  uSoak: { value: number };
  uContourPx: { value: number };
  uContourA: { value: number };
  uContourK: { value: number };
  uLegCol: { value: Color };
  uLegPow: { value: number };
  uLegI: { value: number };
  /** Lower-leg band [full, gone] in animal-local units above the feet. */
  uLegH: { value: Vector2 };
  /** Non-instanced actors (the skinned fox): world feet y and scale. Instanced parts use `aErFeet`. */
  uErFeet: { value: Vector2 };
}

/** One actor family's look: materials plus their uniforms and smoothed adaptive state. */
export interface ActorLook {
  readonly key: string;
  readonly spec: LookSpec;
  readonly uniforms: LookUniforms;
  /** Body material (flat Lambert, vertex colours, warm/cool/backlit rims). */
  readonly lit: MeshLambertMaterial;
  /** Coat-tinted screen-space contour (inverted hull); null for families with no line (parent owl). */
  readonly contour: MeshBasicMaterial | null;
  /** Smoothed R5b backdrop alpha after hysteresis (the renderer draws it). */
  backdropA: number;
  /** R5b hysteresis state (on below 3.5:1, off above 3.9:1). */
  backdropOn: boolean;
  /** Smoothed R5a backlit intensity. */
  backlit: number;
  /** Current R4 contact-shadow peak alpha. */
  shadowA: number;
  /** M5 diagnostics record: the smoke-row weight as last applied (`LookParams.smokeK`). */
  smokeK: number;
  dispose(): void;
}
