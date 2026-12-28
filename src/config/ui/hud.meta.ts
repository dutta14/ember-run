import { defineMeta } from '../meta';
import type { UI } from './hud';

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
