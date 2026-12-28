import { defineMeta } from '../../meta';
import type { PARTICLES_2D, PLUME_2D } from './fire';

export const PARTICLES_2D_META = defineMeta<typeof PARTICLES_2D>('particles2d', {
  WALL_DARK: { label: 'Wall dark', kind: 'color' },
});

export const PLUME_2D_META = defineMeta<typeof PLUME_2D>('plume2d', {
  PLUME_LIT: { label: 'Plume lit', kind: 'color' },
  PLUME_DARK: { label: 'Plume dark', kind: 'color' },
  PLUME_TOP: { label: 'Plume top', kind: 'color' },
});
