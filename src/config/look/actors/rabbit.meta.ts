import { defineMeta } from '../../meta';
import type { RABBIT_COLORS_3D } from './rabbit';

export const RABBIT_COLORS_3D_META = defineMeta<typeof RABBIT_COLORS_3D>('rabbitColors3d', {
  back: { label: 'Back', kind: 'color' },
  flank: { label: 'Flank', kind: 'color' },
  cream: { label: 'Cream', kind: 'color' },
  rim: { label: 'Rim', kind: 'color' },
  earIn: { label: 'Ear in', kind: 'color' },
  scut: { label: 'Scut', kind: 'color' },
  nose: { label: 'Nose', kind: 'color' },
  eye: { label: 'Eye', kind: 'color' },
  ring: { label: 'Ring', kind: 'color' },
  foot: { label: 'Foot', kind: 'color' },
});
