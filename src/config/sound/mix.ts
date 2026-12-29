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

/** Inline values from `audio/AudioEngine.ts` (M9.97 completion pass). */
export const ENGINE_MIX = {
  buildChain: {
    filt: {
      q: 0.7,
    },
    hpFiltF: 30,
    shelf: 7000,
    value: -3,
    runOverLp: 20000,
    value2: 0.002,
    value3: 0.1,
    value4: -20,
    value5: 3,
    value6: 6,
    value7: 0.01,
    value8: 0.2,
    tunnel: 18000,
  },
  duckMusic: {
    targetTimeConstant: 3,
    targetTimeConstant2: 3,
  },
  setVolumes: {
    tau: 3,
  },
  preview: {
    musicPreviewUntil: 1.2,
    rampSeconds: 0.1,
    ambPreviewUntil: 1.2,
    rampSeconds2: 0.1,
  },
  startRun: {
    rampTo: 20000,
    rampSeconds: 0.05,
  },
  fadeVoice: {
    maxValues: 0.002,
    maxValues2: 4,
    end: 0.01,
  },
  duck: {
    dMaxValues: -9,
    maxValues: 0.005,
    maxValues2: 3,
    maxValues3: 0.01,
    maxValues4: 3,
  },
  play: {
    end: 0.05,
  },
  update: {
    nextBeat: 0.05,
    n: 0.1,
  },
  reap: {
    n: 0.05,
  },
};
