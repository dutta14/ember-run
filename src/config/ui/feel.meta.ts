import { defineMeta } from '../meta';
import type { FEEL } from './feel';

export const FEEL_META = defineMeta<typeof FEEL>('feel', {
  LAND_MEDIUM: { label: 'Land medium', range: [3.5, 14] },
  LAND_HARD: { label: 'Land hard', range: [5.5, 22] },
  LAND_I0: { label: 'Land i0', range: [3, 12] },
  LAND_I_RANGE: { label: 'Land i range', range: [4.5, 18] },
  SPEED_MIN: { label: 'Speed min', range: [5, 20] },
  SPEED_MAX: { label: 'Speed max', range: [6.5, 26] },
  LINES_ON: { label: 'Lines on', range: [5.25, 21] },
  LINES_OFF: { label: 'Lines off', range: [5, 20] },
  LINES_ARM_S: { label: 'Lines arm s', unit: 's', range: [0.075, 0.3] },
  NEAR_MISS_CLEARANCE: { label: 'Near miss clearance', range: [1, 4] },
  NEAR_MISS_INTENSITY: { label: 'Near miss intensity', range: [0.1, 0.4] },
  NEAR_MISS_COOLDOWN: { label: 'Near miss cooldown', range: [0.75, 3] },
  HEAT_ON: { label: 'Heat on', range: [0.375, 1.5] },
  HEAT_OFF: { label: 'Heat off', range: [0.35, 1.4] },
  KICK_LAND_PX: { label: 'Kick land px', unit: 'px', range: [2.5, 10] },
  KICK_LAND_MIN_I: { label: 'Kick land min i', range: [0.175, 0.7] },
  FOV_DASH_DEG: { label: 'Fov dash deg', unit: '°', range: [0.6, 2.4] },
  FOV_SPEED_DEG: { label: 'Fov speed deg', unit: '°', range: [0.75, 3] },
  VIGNETTE_PEAK: { label: 'Vignette peak', range: [0.11, 0.44] },
  VIGNETTE_PEAK_RF: { label: 'Vignette peak rf', range: [0.06, 0.24] },
  GAP_MIN: { label: 'Gap min', range: [1.5, 6] },
  STALL_HOLD_S: { label: 'Stall hold s', unit: 's', range: [0.6, 2.4] },
});
