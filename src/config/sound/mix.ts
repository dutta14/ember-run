/** Procedural audio: voices, fades, bus trims and the mix (from `config/audio.ts`, M9.97). */

/** Procedural audio (design spec D/E). Levels in dBFS unless noted. */
export const AUDIO = {
  MAX_VOICES: 24,
  MAX_STARTS_PER_FRAME: 8,
  SAME_ID_MS: 50,
  STEAL_FADE_S: 0.02,
  /** Gain ramps (setTargetAtTime τ). */
  SLIDER_TAU: 0.03,
  MUTE_FADE_S: 0.12,
  UNMUTE_FADE_S: 0.25,
  PAUSE_FADE_S: 0.15,
  RESUME_FADE_S: 0.3,
  /** Suspend the context after this long paused (s). */
  PAUSE_SUSPEND_S: 30,
  RUN_OVER_FADE_S: 2.4,
  QUIT_FADE_S: 0.3,
  BED_TAU: 0.15,
  /** Bus trims (dB). */
  UI_TRIM: -6,
  /** M4.5 S3: −4 → +4. Beds measured ~40 dB under the banked chime (design: calm ≈ 10 dB under banked). */
  AMB_TRIM: 4,
  LIMIT_THRESHOLD: -3,
  LIMIT_RATIO: 20,
  /** Footsteps are gait-phase driven; minimum speed for a step. */
  STEP_MIN_V: 0.5,
  WATER_NEAR_M: 40,
  FIRE_SILENT_M: 80,
  PAN_MAX: 0.7,
  /** Default slider values 0..100. */
  VOL_MASTER: 80,
  VOL_EFFECTS: 80,
  VOL_AMBIENCE: 60,
} as const;

/** From `audio/synth.ts` (M9.97): the FDN reverb. */
export const REVERB = {
  /** Line lengths (s): mutually prime-ish so the echoes never line up into a pitch. */
  FDN_LINES: [0.0531, 0.0673, 0.0797, 0.0919] as const,
};
