import { defineMeta } from '../meta';
import type { AUDIO, REVERB } from './mix';

export const AUDIO_META = defineMeta<typeof AUDIO>('audio', {
  MAX_VOICES: { label: 'Max voices', kind: 'int', range: [0, 48], step: 1 },
  MAX_STARTS_PER_FRAME: { label: 'Max starts per frame', kind: 'int', range: [0, 16], step: 1 },
  SAME_ID_MS: { label: 'Same id ms', unit: 'ms', range: [25, 100] },
  STEAL_FADE_S: { label: 'Steal fade s', unit: 's', range: [0.01, 0.04] },
  SLIDER_TAU: { label: 'Slider tau', range: [0.015, 0.06] },
  MUTE_FADE_S: { label: 'Mute fade s', unit: 's', range: [0.06, 0.24] },
  UNMUTE_FADE_S: { label: 'Unmute fade s', unit: 's', range: [0.125, 0.5] },
  PAUSE_FADE_S: { label: 'Pause fade s', unit: 's', range: [0.075, 0.3] },
  RESUME_FADE_S: { label: 'Resume fade s', unit: 's', range: [0.15, 0.6] },
  PAUSE_SUSPEND_S: { label: 'Pause suspend s', unit: 's', range: [15, 60] },
  RUN_OVER_FADE_S: { label: 'Run over fade s', unit: 's', range: [1.2, 4.8] },
  QUIT_FADE_S: { label: 'Quit fade s', unit: 's', range: [0.15, 0.6] },
  BED_TAU: { label: 'Bed tau', range: [0.075, 0.3] },
  UI_TRIM: { label: 'Ui trim', range: [-12, -3] },
  AMB_TRIM: { label: 'Amb trim', range: [2, 8] },
  LIMIT_THRESHOLD: { label: 'Limit threshold', range: [-6, -1.5] },
  LIMIT_RATIO: { label: 'Limit ratio', range: [10, 40] },
  STEP_MIN_V: { label: 'Step min v', range: [0.25, 1] },
  WATER_NEAR_M: { label: 'Water near m', unit: 'm', range: [20, 80] },
  FIRE_SILENT_M: { label: 'Fire silent m', unit: 'm', range: [40, 160] },
  PAN_MAX: { label: 'Pan max', range: [0.35, 1.4] },
  VOL_MASTER: { label: 'Vol master', range: [40, 160] },
  VOL_EFFECTS: { label: 'Vol effects', range: [40, 160] },
  VOL_AMBIENCE: { label: 'Vol ambience', range: [30, 120] },
});

export const REVERB_META = defineMeta<typeof REVERB>('reverb', {
  'FDN_LINES.0': { label: 'Fdn lines #1', range: [0.02655, 0.1062] },
  'FDN_LINES.1': { label: 'Fdn lines #2', range: [0.03365, 0.1346] },
  'FDN_LINES.2': { label: 'Fdn lines #3', range: [0.03985, 0.1594] },
  'FDN_LINES.3': { label: 'Fdn lines #4', range: [0.04595, 0.1838] },
});
