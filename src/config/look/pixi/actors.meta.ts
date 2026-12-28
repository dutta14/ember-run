import { defineMeta } from '../../meta';
import type { FOLLOWERS_2D, FOX_TAIL_2D, RIDERS_2D, FOX_POSE_2D, FRAME_2D, SPECIES_DRAW_2D } from './actors';

export const FOLLOWERS_2D_META = defineMeta<typeof FOLLOWERS_2D>('followers2d', {
  HOP_IN_S: { label: 'Hop in s', unit: 's', range: [0.3, 1.2] },
  CHEER_S: { label: 'Cheer s', unit: 's', range: [1.2, 4.8] },
  SCATTER_S: { label: 'Scatter s', unit: 's', range: [1.2, 4.8] },
  SLOT_DX: { label: 'Slot dx', range: [0.15, 0.6] },
});

export const FOX_TAIL_2D_META = defineMeta<typeof FOX_TAIL_2D>('foxTail2d', {
  TAIL_LEN: { label: 'Tail len', range: [0.275, 1.1] },
});

export const RIDERS_2D_META = defineMeta<typeof RIDERS_2D>('riders2d', {
  CALL_OPEN_S: { label: 'Call open s', unit: 's', range: [0.075, 0.3] },
});

export const FOX_POSE_2D_META = defineMeta<typeof FOX_POSE_2D>('foxPose2d', {
  TITLE_FOX_X: { label: 'Title fox x', range: [7, 28] },
  LEAVE_S: { label: 'Leave s', unit: 's', range: [0.3, 1.2] },
});

export const FRAME_2D_META = defineMeta<typeof FRAME_2D>('frame2d', {
  TITLE_RABBIT_X: { label: 'Title rabbit x', range: [9.5, 38] },
});

export const SPECIES_DRAW_2D_META = defineMeta<typeof SPECIES_DRAW_2D>('speciesDraw2d', {
  DEER_UPPER: { label: 'Deer upper', range: [0.11, 0.44] },
  DEER_CANNON: { label: 'Deer cannon', range: [0.125, 0.5] },
  DEER_HOCK: { label: 'Deer hock', range: [0.2, 0.8] },
});
