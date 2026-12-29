/** The music bed (from `config/audio.ts`, M9.97). */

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

/** From `audio/music.ts` (M9.97): design spec I palette. MIDI note numbers. */
export const HARMONY = {
  /** Gmaj7 is the Ionian "home" drift (at most 1 change in 6). Notes D2–A4, no thirds below D3; `cs5`: C♯5 is allowed in the bells over this chord. */
  CHORDS: [
    { name: 'Dmaj9' as const, weight: 30, notes: [38, 45, 54, 61, 64], cs5: true },
    { name: 'E/D' as const, weight: 22, notes: [38, 52, 56, 59, 64], cs5: false },
    { name: 'Aadd9' as const, weight: 15, notes: [45, 52, 57, 59, 61], cs5: true },
    { name: 'F#m7/D' as const, weight: 13, notes: [38, 54, 57, 61, 64], cs5: false },
    { name: 'Bm9' as const, weight: 10, notes: [47, 54, 57, 61, 66], cs5: false },
    { name: 'Gmaj7/D' as const, weight: 10, notes: [38, 55, 59, 62, 66], cs5: false },
  ],
  /** D major pentatonic in octaves 4–5 (inside D Lydian, so it never clashes). */
  PENTATONIC: [62, 64, 66, 69, 71, 74, 76, 78, 81, 83] as const,
  CS5: 73,
};

/** Inline values from `audio/music.ts` (M9.97 completion pass). */
export const MUSIC_VOICES = {
  DMAJ9_FALLBACK: {
    notes: [38, 45, 54, 61, 64] as const,
  },
  ctor: {
    bellLp: 0.7,
  },
  schedule: {
    nextChordAt: 0.05,
    nextNoteAtRangeA: 2,
    nextNoteAtRangeB: 5,
    nextChordAt2: 0.05,
    nextNoteAtRangeA2: 0.5,
    nextNoteAtRangeB2: 2,
  },
  pickChord: {
    n: 5,
  },
  startChord: {
    rangeA: 0.5,
    toneGainV: 50,
    toneGainV2: 0.8,
    centsC: 3,
  },
  noteEvent: {
    figureIntA: 2,
    figureIntB: 3,
    bellDb: -3,
    tRangeA: 0.25,
    tRangeB: 0.6,
  },
  pickNote: {
    n: 12,
    w: 4,
    w2: 3,
    w3: 2,
    n2: 78,
    w4: 0.4,
  },
  bell: {
    gRangeA: -0.4,
    gRangeB: 0.4,
    attackRangeA: 0.004,
    attackRangeB: 0.008,
    peakRangeA: -2,
    centsC: 3,
    envD: 2,
    oscDur: 2,
  },
  breathe: {
    breathHzRangeA: -0.6,
    breathHzRangeB: 0.6,
    seg: 3,
    targetTimeConstant: 3,
  },
  makeRoom: {
    fadeSeconds: 0.3,
  },
  fade: {
    maxValues: 0.005,
    maxValues2: 5,
    end: 0.02,
  },
  reap: {
    n: 0.05,
  },
};
