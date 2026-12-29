import { defineMeta } from '../../meta';
import type { ACTOR_STAGE_3D, FOLLOWER_STATES_3D, PARTS_3D, RIDERS_3D, ACTORS_WATER_3D, DIRECTOR_3D, ACTOR_COLORS_3D, ACTOR_FX_COLORS_3D } from './stage';

export const ACTOR_STAGE_3D_META = defineMeta<typeof ACTOR_STAGE_3D>('actorStage3d', {
  TITLE_RABBIT_X: { label: 'Title rabbit x', range: [9.5, 38] },
  SENSE_W: { label: 'Sense w', range: [0.3, 1.2] },
});

export const FOLLOWER_STATES_3D_META = defineMeta<typeof FOLLOWER_STATES_3D>('followerStates3d', {
  HOP_IN_S: { label: 'Hop in s', unit: 's', range: [0.225, 0.9] },
  CHEER_S: { label: 'Cheer s', unit: 's', range: [1.2, 4.8] },
  SCATTER_S: { label: 'Scatter s', unit: 's', range: [0.55, 2.2] },
});

export const PARTS_3D_META = defineMeta<typeof PARTS_3D>('parts3d', {
  FOX_Z: { label: 'Fox z', range: [0.075, 0.3] },
  RABBIT_NEAR_TAU: { label: 'Rabbit near tau', range: [0.25, 1] },
});

export const RIDERS_3D_META = defineMeta<typeof RIDERS_3D>('riders3d', {
  CALL_EVERY_S: { label: 'Call every s', unit: 's', range: [0.6, 2.4] },
  ARC_S: { label: 'Arc s', unit: 's', range: [0.45, 1.8] },
});

export const ACTORS_WATER_3D_META = defineMeta<typeof ACTORS_WATER_3D>('actorsWater3d', {
  FLAT_BED_Z: { label: 'Flat bed z', range: [1.5, 6] },
});

export const DIRECTOR_3D_META = defineMeta<typeof DIRECTOR_3D>('director3d', {
  TITLE_FOX_X: { label: 'Title fox x', range: [7, 28] },
  LEAVE_S: { label: 'Leave s', unit: 's', range: [0.3, 1.2] },
});

export const ACTOR_COLORS_3D_META = defineMeta<typeof ACTOR_COLORS_3D>('actorColors3d', {
  streak: { label: 'Streak', kind: 'color' },
});

export const ACTOR_FX_COLORS_3D_META = defineMeta<typeof ACTOR_FX_COLORS_3D>('actorFxColors3d', {
  splash: { label: 'Splash', kind: 'color' },
  drop: { label: 'Drop', kind: 'color' },
});
