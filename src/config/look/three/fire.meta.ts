import { defineMeta } from '../../meta';
import type { FIRE_3D, FLAME_3D, JUICE_3D, SMOKE_3D } from './fire';

export const FIRE_3D_META = defineMeta<typeof FIRE_3D>('fire3d', {
  'LAYER_W.0': { label: 'Layer w #1', range: [0.5, 2] },
  'LAYER_W.1': { label: 'Layer w #2', range: [0.8, 3.2] },
  'LAYER_W.2': { label: 'Layer w #3', range: [1.5, 6] },
  C_GROUND: { label: 'C ground', kind: 'color' },
  C_SHRUB: { label: 'C shrub', kind: 'color' },
  C_CANOPY: { label: 'C canopy', kind: 'color' },
  C_GLOW: { label: 'C glow', kind: 'color' },
  C_SPARK0: { label: 'C spark0', kind: 'color' },
  C_SPARK1: { label: 'C spark1', kind: 'color' },
  C_DRIFT: { label: 'C drift', kind: 'color' },
  C_RING: { label: 'C ring', kind: 'color' },
  STREAK_S: { label: 'Streak s', unit: 's', range: [0.0175, 0.07] },
  C_FIZZLE: { label: 'C fizzle', kind: 'color' },
  C_JUMP: { label: 'C jump', kind: 'color' },
  C_BED: { label: 'C bed', kind: 'color' },
  C_HOT: { label: 'C hot', kind: 'color' },
});

export const FLAME_3D_META = defineMeta<typeof FLAME_3D>('flame3d', {
  BACK_GAIN: { label: 'Back gain', range: [0.4, 1.6] },
  BLOOM_THRESHOLD: { label: 'Bloom threshold', range: [0.475, 1.9] },
});

export const JUICE_3D_META = defineMeta<typeof JUICE_3D>('juice3d', {
  C_DUST_GRASS: { label: 'C dust grass', kind: 'color' },
  C_STREAK: { label: 'C streak', kind: 'color' },
  C_MOTE: { label: 'C mote', kind: 'color' },
  C_PALE: { label: 'C pale', kind: 'color' },
  C_BACKBURN: { label: 'C backburn', kind: 'color' },
});

export const SMOKE_3D_META = defineMeta<typeof SMOKE_3D>('smoke3d', {
  C_TOP: { label: 'C top', kind: 'color' },
  COLUMN_PUFFS: { label: 'Column puffs', kind: 'int', range: [0, 92], step: 1 },
  COLUMN_Z: { label: 'Column z', range: [-132, -33] },
});
