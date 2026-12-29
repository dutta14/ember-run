import { defineMeta } from '../meta';
import type { UI, HINT_TIMING, LOADING, VIEW_LOSS, FLYOUT, HUD_MARKERS, RUN_OVER, REFUGE_HINTS_UI } from './hud';

export const UI_META = defineMeta<typeof UI>('ui', {
  STORE_HZ: { label: 'Store hz', unit: 'Hz', range: [10, 40] },
  TOAST_MS: { label: 'Toast ms', unit: 'ms', range: [1200, 4800] },
  OBJECTIVE_TOAST_MS: { label: 'Objective toast ms', unit: 'ms', range: [1750, 7000] },
  MAX_TOASTS: { label: 'Max toasts', kind: 'int', range: [0, 4], step: 1 },
  MERGE_WINDOW_MS: { label: 'Merge window ms', unit: 'ms', range: [750, 3000] },
  TOAST_EXIT_MS: { label: 'Toast exit ms', unit: 'ms', range: [80, 320] },
  ANNOUNCE_GAP_MS: { label: 'Announce gap ms', unit: 'ms', range: [750, 3000] },
  HINT_MS: { label: 'Hint ms', unit: 'ms', range: [2000, 8000] },
  RUN_OVER_DELAY_MS: { label: 'Run over delay ms', unit: 'ms', range: [300, 1200] },
  RUN_OVER_LOCKOUT_MS: { label: 'Run over lockout ms', unit: 'ms', range: [300, 1200] },
  DASH_HINT_DELAY_S: { label: 'Dash hint delay s', unit: 's', range: [2, 8] },
});

export const HINT_TIMING_META = defineMeta<typeof HINT_TIMING>('hintTiming', {
  HINT_DEER_NEAR_M: { label: 'Hint deer near m', unit: 'm', range: [15, 60] },
  HINT_TRAMPLE_AFTER_S: { label: 'Hint trample after s', unit: 's', range: [1.5, 6] },
});

export const LOADING_META = defineMeta<typeof LOADING>('loading', {
  LOADING_SHOW_MS: { label: 'Loading show ms', unit: 'ms', range: [150, 600] },
  LOADING_SLOW_MS: { label: 'Loading slow ms', unit: 'ms', range: [2000, 8000] },
});

export const VIEW_LOSS_META = defineMeta<typeof VIEW_LOSS>('viewLoss', {
  LOST_FINAL_MS: { label: 'Lost final ms', unit: 'ms', range: [2500, 10000] },
  RESTORED_SHOW_MS: { label: 'Restored show ms', unit: 'ms', range: [1500, 6000] },
});

export const FLYOUT_META = defineMeta<typeof FLYOUT>('flyout', {
  EDGE: { label: 'Edge', range: [8, 32] },
  GAP: { label: 'Gap', range: [6, 24] },
  SIDE_MIN_W: { label: 'Side min w', range: [496, 1984] },
  SIDE_EDGE: { label: 'Side edge', range: [24, 96] },
});

export const HUD_MARKERS_META = defineMeta<typeof HUD_MARKERS>('hudMarkers', {
  FIRE_HIDDEN_GAP: { label: 'Fire hidden gap', range: [45, 180] },
  CALLER_MARKER_M: { label: 'Caller marker m', unit: 'm', range: [5, 20] },
  FIRE_NEAR_GAP: { label: 'Fire near gap', range: [10, 40] },
  STREAM_NEAR: { label: 'Stream near', range: [20, 80] },
});

export const RUN_OVER_META = defineMeta<typeof RUN_OVER>('runOver', {
  COUNT_MS: { label: 'Count ms', unit: 'ms', range: [250, 1000] },
  STAGGER_MS: { label: 'Stagger ms', unit: 'ms', range: [30, 120] },
});

export const REFUGE_HINTS_UI_META = defineMeta<typeof REFUGE_HINTS_UI>('refugeHintsUi', {
  'rock.ahead.within': { label: 'Rock ahead within', range: [22.5, 90] },
});
