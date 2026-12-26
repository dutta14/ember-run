/** Procedural audio and the music bed. */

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

/** M3.5 music bed (design spec I, PM §3.9). Times in seconds, levels in dB, slider 0..100. */
export const MUSIC = {
  VOL_DEFAULT: 40,
  /** Bus trim after the slider: places the bed ≈ 6 dB under the calm ambience at defaults (offline RMS, m3-qa).
   *  M4.5 S3: −16.5 → −8.5, moved with AUDIO.AMB_TRIM. */
  TRIM: -8.5,
  MAX_VOICES: 8,
  /** Pad chords alive at once (the old one releasing under the new one). */
  PAD_VOICES: 2,
  SEED: 0xd1a0,
  /** Look-ahead scheduling window on the AudioContext clock; events later than SKIP_S are dropped, not replayed. */
  LOOKAHEAD_S: 0.6,
  SKIP_S: 0.25,
  CHORD_MIN_S: 8,
  CHORD_MAX_S: 16,
  /** The old chord starts releasing this long after the new one starts (3–5 s audible overlap). */
  OVERLAP_S: 1.2,
  PAD_ATTACK_MIN_S: 3,
  PAD_ATTACK_MAX_S: 4,
  PAD_RELEASE_S: 6,
  PAD_DETUNE_CENTS: 6,
  PAD_SAW_DB: -12,
  PAD_TONE_DB: -40,
  PAD_PAN: 0.3,
  PAD_LP_HZ: 900,
  PAD_LP_Q: 0.5,
  PAD_LP_SWING_HZ: 200,
  PAD_BREATH_MIN_S: 20,
  PAD_BREATH_MAX_S: 30,
  BELL_PEAK_DB: -28,
  BELL_PARTIAL: 2.76,
  BELL_PARTIAL_DB: -14,
  BELL_DECAY_MIN_S: 2.5,
  BELL_DECAY_MAX_S: 5,
  BELL_LP_HZ: 3500,
  /** Note density: Poisson rate (per s), minimum gap, figures, rests and the 3-in-4-s cap. */
  NOTE_RATE: 0.18,
  NOTE_MIN_GAP_S: 0.8,
  FIGURE_P: 0.15,
  REST_P: 0.2,
  REST_MIN_S: 6,
  REST_MAX_S: 12,
  NOTES_PER_WINDOW: 3,
  NOTE_WINDOW_S: 4,
  /** Feedback-delay-network reverb: RT60, predelay, damping and sends. */
  VERB_RT60_S: 4.5,
  VERB_PREDELAY_S: 0.03,
  VERB_DAMP_HZ: 4000,
  VERB_SEND_PAD: 0.2,
  VERB_SEND_BELL: 0.35,
  /** Lifecycle fades. */
  START_FADE_S: 3,
  GATE_FADE_S: 2,
  PAUSE_DB: -6,
  PAUSE_FADE_S: 0.3,
  IDLE_FADE_S: 2,
  HIDE_FADE_S: 0.08,
  SHOW_FADE_S: 2,
  /** Big-cue duck (PM AC 45): depth, attack, hold, release. */
  DUCK_DB: -4,
  DUCK_ATTACK_S: 0.2,
  DUCK_HOLD_S: 1.5,
  DUCK_RELEASE_S: 2,
} as const;
