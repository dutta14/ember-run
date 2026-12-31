import { defineMeta } from '../../meta';
import type { ACTOR_STAGE_3D, FOLLOWER_STATES_3D, PARTS_3D, RIDERS_3D, ACTORS_WATER_3D, DIRECTOR_3D, ACTOR_COLORS_3D, ACTOR_FX_COLORS_3D, FOLLOWER_POSES_3D, RIDER_POSES_3D, ACTORS_VIEW_3D } from './stage';

export const ACTOR_STAGE_3D_META = defineMeta<typeof ACTOR_STAGE_3D>('actorStage', {
  TITLE_RABBIT_X: { label: 'Title rabbit x', range: [9.5, 38] },
  SENSE_W: { label: 'Sense w', range: [0.3, 1.2] },
});

export const FOLLOWER_STATES_3D_META = defineMeta<typeof FOLLOWER_STATES_3D>('followerStates', {
  HOP_IN_S: { label: 'Hop in s', unit: 's', range: [0.225, 0.9] },
  CHEER_S: { label: 'Cheer s', unit: 's', range: [1.2, 4.8] },
  SCATTER_S: { label: 'Scatter s', unit: 's', range: [0.55, 2.2] },
  'BLEND_S.following': { label: 'Blend into following', note: 'How long the limbs take to ease from the pose the animal left into this state.', unit: 's', range: [0.1, 0.6], step: 0.05 },
  'BLEND_S.sheltered': { label: 'Blend into sheltering', note: 'How long the limbs take to ease from the pose the animal left into this state.', unit: 's', range: [0.1, 0.6], step: 0.05 },
  'BLEND_S.banked': { label: 'Blend into banked', note: 'How long the limbs take to ease from the pose the animal left into this state.', unit: 's', range: [0.1, 0.6], step: 0.05 },
  'BLEND_S.escaping': { label: 'Blend into escaping', note: 'How long the limbs take to ease from the pose the animal left into this state.', unit: 's', range: [0.1, 0.6], step: 0.05 },
  'BLEND_S.scattered': { label: 'Blend into scattering', note: 'How long the limbs take to ease from the pose the animal left into this state.', unit: 's', range: [0.1, 0.6], step: 0.05 },
});

export const PARTS_3D_META = defineMeta<typeof PARTS_3D>('parts', {
  FOX_Z: { label: 'Fox z', range: [0.075, 0.3] },
  RABBIT_NEAR_TAU: { label: 'Rabbit near tau', range: [0.25, 1] },
});

export const RIDERS_3D_META = defineMeta<typeof RIDERS_3D>('riders', {
  CALL_EVERY_S: { label: 'Call every s', unit: 's', range: [0.6, 2.4] },
  ARC_S: { label: 'Arc s', unit: 's', range: [0.45, 1.8] },
});

export const ACTORS_WATER_3D_META = defineMeta<typeof ACTORS_WATER_3D>('actorsWater', {
  FLAT_BED_Z: { label: 'Flat bed z', range: [1.5, 6] },
});

export const DIRECTOR_3D_META = defineMeta<typeof DIRECTOR_3D>('directorLook', {
  TITLE_FOX_X: { label: 'Title fox x', range: [7, 28] },
  LEAVE_S: { label: 'Leave s', unit: 's', range: [0.3, 1.2] },
});

export const ACTOR_COLORS_3D_META = defineMeta<typeof ACTOR_COLORS_3D>('actorColors', {
  streak: { label: 'Streak', kind: 'color' },
});

export const ACTOR_FX_COLORS_3D_META = defineMeta<typeof ACTOR_FX_COLORS_3D>('actorFxColors', {
  splash: { label: 'Splash', kind: 'color' },
  drop: { label: 'Drop', kind: 'color' },
});

export const FOLLOWER_POSES_3D_META = defineMeta<typeof FOLLOWER_POSES_3D>('followerPoses', {
  'scatter.x': { label: 'Scatter x', range: [2.7, 10.8] },
  'scatter.z': { label: 'Scatter z', range: [3.6, 14.4] },
  'scatter.lift': { label: 'Scatter drop-to-ground time (s)', range: [0.15, 0.6] },
  'scatter.yaw': { label: 'Scatter yaw', range: [0.4635, 1.854] },
  'scatter.yawMinValues': { label: 'Scatter yaw min values', range: [0.075, 0.3] },
  'scatter.ear': { label: 'Scatter ear', range: [7.5, 30] },
  'scatter.shrink': { label: 'Scatter shrink start (s)', range: [0.3, 1.2] },
  'scatter.hopRate': { label: 'Scatter hop speed, rabbits and deer bolting (rad/s)', unit: 'rad/s', range: [8, 32] },
  'scatter.hopHeightBy': { label: 'Scatter hop height (× the species hop height)', unit: '×', range: [1.25, 5] },
  'shelter.ht': { label: 'Shelter ht', range: [0.06, 0.24] },
  'shelter.sq': { label: 'Shelter sq', range: [0.05, 0.2] },
  'shelter.sq2': { label: 'Shelter sq2', range: [0.425, 1.7] },
  'shelter.sq3': { label: 'Shelter sq3', range: [0.45, 1.8] },
  'shelter.sq4': { label: 'Shelter sq4', range: [0.425, 1.7] },
  'shelter.sq5': { label: 'Shelter sq5', range: [0.56, 2.24] },
  'shelter.ear': { label: 'Shelter ear', range: [7.5, 30] },
  'shelter.addY': { label: 'Shelter add y', range: [0.01, 0.04] },
  'shelter.addLife': { label: 'Shelter add life', range: [0.2, 0.8] },
  'shelter.addY2': { label: 'Shelter add y2', range: [0.025, 0.1] },
  'shelter.addVx': { label: 'Shelter add vx', range: [1.2, 4.8] },
  'shelter.addVy': { label: 'Shelter add vy', range: [1.25, 5] },
  'shelter.x': { label: 'Shelter x', range: [0.65, 2.6] },
  'shelter.xExpX': { label: 'Shelter x exp x', range: [0.1, 0.4] },
  'shelter.y': { label: 'Shelter y', range: [0.2, 0.8] },
  'shelter.foldMinValues': { label: 'Shelter fold min values', range: [0.75, 3] },
  'shelter.yaw': { label: 'Shelter yaw', range: [-5.22, -1.305] },
  'shelter.hop': { label: 'Shelter hop', range: [0.0125, 0.05] },
  'shelter.hopSinX': { label: 'Shelter hop sin x', range: [0.3, 1.2] },
  'shelter.ear2': { label: 'Shelter ear2', range: [0.075, 0.3] },
  'shelter.ear3': { label: 'Shelter ear3', range: [4, 16] },
  'shelter.x2': { label: 'Shelter x2', range: [0.005, 0.02] },
  'shelter.xSinX': { label: 'Shelter x sin x', range: [7, 28] },
  'shelter.xSinX2': { label: 'Shelter x sin x2', range: [1.5, 6] },
  'shelter.ear4': { label: 'Shelter ear4', range: [15, 60] },
  'shelter.age': { label: 'Shelter age', range: [0.1, 0.4] },
  'shelter.age2': { label: 'Shelter age2', range: [0.04, 0.16] },
  'shelter.sq6': { label: 'Shelter sq6', range: [0.06, 0.24] },
  'shelter.ear5': { label: 'Shelter ear5', range: [-20, -5] },
  'shelter.sink': { label: 'Shelter sink', range: [0.15, 0.6] },
  'shelter.yaw2': { label: 'Shelter yaw2', range: [-2.44, -0.61] },
  'shelter.n2': { label: 'Shelter n2', range: [0.32, 1.28] },
  'shelter.yaw3': { label: 'Shelter yaw3', range: [-2.44, -0.61] },
  'shelter.ttMaxValues': { label: 'Shelter tt max values', range: [0.06, 0.24] },
  'shelter.dz': { label: 'Shelter dz', range: [2.6, 10.4] },
  'shelter.dzMinValues': { label: 'Shelter dz min values', range: [0.175, 0.7] },
  'shelter.y2': { label: 'Shelter y2', range: [0.2, 0.8] },
  'shelter.y3': { label: 'Shelter y3', range: [0.11, 0.44] },
  'shelter.hop3': { label: 'Shelter hop3', range: [0.03, 0.12] },
  'shelter.hopSinX2': { label: 'Shelter hop sin x2', range: [3.5, 14] },
  'shelter.yaw4': { label: 'Shelter yaw4', range: [0.075, 0.3] },
  'shelter.yawSinX': { label: 'Shelter yaw sin x', range: [1.5, 6] },
  'shelter.ear6': { label: 'Shelter ear6', range: [5, 20] },
  'shelter.shrinkMinValues': { label: 'Shelter shrink min values', range: [0.55, 2.2] },
  'shelter.cheerS': { label: 'Cheer length when banked (s)', unit: 's', range: [0.32, 1.28] },
  'shelter.cheerHopS': { label: 'Cheer hop length (s)', unit: 's', range: [0.16, 0.64] },
  'shelter.cheerHop': { label: 'Cheer hop height (m)', unit: 'm', range: [0.175, 0.7] },
  'follow.movingR': { label: 'Follow moving r', range: [0.1, 0.4] },
  'follow.n': { label: 'Follow n', range: [0.04, 0.16] },
  'follow.sq': { label: 'Follow sq', range: [0.075, 0.3] },
  'follow.sq2': { label: 'Follow sq2', range: [0.47, 1.88] },
  'follow.sq3': { label: 'Follow sq3', range: [0.03, 0.12] },
  'follow.lean': { label: 'Follow lean', range: [6, 24] },
  'follow.ear': { label: 'Follow ear', range: [-20, -5] },
  'follow.n2': { label: 'Follow n2', range: [-0.6, -0.15] },
  'follow.zMinValues': { label: 'Follow z min values', range: [2, 8] },
  'follow.n3': { label: 'Follow n3', range: [0.8, 3.2] },
  'follow.hop': { label: 'Follow hop', range: [0.01, 0.04] },
  'follow.pushWakeX': { label: 'Wading wake direction speed threshold', range: [-0.6, -0.15] },
  'follow.pushWakeX2': { label: 'Follow push wake x2', range: [0.15, 0.6] },
  'follow.pushWakeLen': { label: 'Follow push wake len', range: [0.45, 1.8] },
  'idle.ear': { label: 'Idle ear', range: [0.075, 0.3] },
  'idle.ear2': { label: 'Idle ear2', range: [4, 16] },
  'idle.z': { label: 'Idle z', range: [0.1, 0.4] },
  'idle.look': { label: 'Idle look', range: [0.3, 1.2] },
});

export const RIDER_POSES_3D_META = defineMeta<typeof RIDER_POSES_3D>('riderPoses', {
  'drawRider.headYaw': { label: 'Draw rider head yaw', range: [-1.4, -0.35] },
  'drawSwoop.n': { label: 'Draw swoop n', range: [0.005, 0.02] },
  'drawSwoop.n2': { label: 'Draw swoop n2', range: [0.005, 0.02] },
  'drawSwoop.n3': { label: 'Draw swoop n3', range: [0.005, 0.02] },
  'drawSwoop.setX': { label: 'Draw swoop set x', range: [0.225, 0.9] },
  'drawSwoop.setY': { label: 'Draw swoop set y', range: [-0.8, -0.2] },
  'drawSwoop.n4': { label: 'Draw swoop n4', range: [0.005, 0.02] },
  'drawSwoop.setY2': { label: 'Draw swoop set y2', range: [0.025, 0.1] },
  'callPose.pushCY': { label: 'Call pose push cy', range: [0.15, 0.6] },
  'callPose.pushCW': { label: 'Call pose push cw', range: [0.6, 2.4] },
  'callPose.pushCH': { label: 'Call pose push ch', range: [0.6, 2.4] },
  'callPose.pushCA': { label: 'Call pose push ca', range: [0.225, 0.9] },
  'callPose.pushCM1': { label: 'Call pose push cm1', range: [0.06, 0.24] },
  'callPose.k': { label: 'Call pose k', range: [0.075, 0.3] },
  'callPose.rad': { label: 'Call pose rad', range: [0.125, 0.5] },
  'callPose.rad2': { label: 'Call pose rad2', range: [0.425, 1.7] },
  'callPose.pushCY2': { label: 'Call pose push cy2', range: [0.075, 0.3] },
  'callPose.pushCY3': { label: 'Call pose push cy3', range: [0.2, 0.8] },
  'callPose.pushCA2': { label: 'Call pose push ca2', range: [0.35, 1.4] },
  'callPose.pushCM12': { label: 'Call pose push cm12', range: [0.025, 0.1] },
});

export const ACTORS_VIEW_3D_META = defineMeta<typeof ACTORS_VIEW_3D>('actorsView', {
  'recruitRing.addY': { label: 'Recruit ring add y', range: [0.025, 0.1] },
  'recruitRing.addZ': { label: 'Recruit ring add z', range: [0.15, 0.6] },
  'recruitRing.addLife': { label: 'Recruit ring add life', range: [0.175, 0.7] },
  'dropRing.addY': { label: 'Drop ring add y', range: [0.025, 0.1] },
  'dropRing.addLife': { label: 'Drop ring add life', range: [0.15, 0.6] },
});
