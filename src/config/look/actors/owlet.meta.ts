import { defineMeta } from '../../meta';
import type { OWL_MOTION_3D, OWLET_3D, OWLET_COLORS_3D, OWLET_RIDE_3D, OWLET_POSE_3D } from './owlet';

export const OWL_MOTION_3D_META = defineMeta<typeof OWL_MOTION_3D>('owlMotion3d', {
  CALL_OPEN_S: { label: 'Call open s', unit: 's', range: [0.075, 0.3] },
  'P.0.0': { label: 'P #1 #1', range: [-6, -1.5] },
  'P.0.1': { label: 'P #1 #2', range: [3.5, 14] },
  'P.0.2': { label: 'P #1 #3', range: [-12, -3] },
  'P.1.0': { label: 'P #2 #1', range: [-2, -0.5] },
  'P.1.1': { label: 'P #2 #2', range: [0.6, 2.4] },
  'P.1.2': { label: 'P #2 #3', range: [-4, -1] },
  'P.2.0': { label: 'P #3 #1', range: [0.75, 3] },
  'P.2.1': { label: 'P #3 #2', range: [0.3, 1.2] },
  'P.2.2': { label: 'P #3 #3', range: [-2, -0.5] },
  'P.3.0': { label: 'P #4 #1', range: [2.5, 10] },
  'P.3.1': { label: 'P #4 #2', range: [4, 16] },
  'P.3.2': { label: 'P #4 #3', range: [-18, -4.5] },
  PICK_S: { label: 'Pick s', unit: 's', range: [0.25, 1] },
  BEAT_S: { label: 'Beat s', unit: 's', range: [0.14, 0.56] },
  HOLD_EASE_S: { label: 'Hold ease s', unit: 's', range: [0.05, 0.2] },
});

export const OWLET_3D_META = defineMeta<typeof OWLET_3D>('owlet3d', {
  'NECK.0': { label: 'Neck #1', range: [0.003, 0.012] },
  'NECK.1': { label: 'Neck #2', range: [0.0825, 0.33] },
  'NECK.2': { label: 'Neck #3', range: [0, 0.165] },
  HEAD_S: { label: 'Head s', unit: 's', range: [0.65, 2.6] },
  'BEAK_HINGE.0': { label: 'Beak hinge #1', range: [0.04, 0.16] },
  'BEAK_HINGE.1': { label: 'Beak hinge #2', range: [0.015, 0.06] },
  'BEAK_HINGE.2': { label: 'Beak hinge #3', range: [0, 0.08] },
  ARM: { label: 'Arm', range: [0.085, 0.34] },
});

export const OWLET_COLORS_3D_META = defineMeta<typeof OWLET_COLORS_3D>('owletColors3d', {
  belly: { label: 'Belly', kind: 'color' },
  buff: { label: 'Buff', kind: 'color' },
  crown: { label: 'Crown', kind: 'color' },
  bar: { label: 'Bar', kind: 'color' },
  rim: { label: 'Rim', kind: 'color' },
  pupil: { label: 'Pupil', kind: 'color' },
  glint: { label: 'Glint', kind: 'color' },
  beak: { label: 'Beak', kind: 'color' },
  beakLo: { label: 'Beak lo', kind: 'color' },
  feet: { label: 'Feet', kind: 'color' },
  backBar: { label: 'Back bar', kind: 'color' },
  under: { label: 'Under', kind: 'color' },
});

export const OWLET_RIDE_3D_META = defineMeta<typeof OWLET_RIDE_3D>('owletRide3d', {
  'seats.front.x': { label: 'Seats front x', range: [0.03, 0.12] },
  'seats.front.y': { label: 'Seats front y', range: [0.2775, 1.11] },
  'seats.front.z': { label: 'Seats front z', range: [-42, 42] },
  'seats.front.yawDeg': { label: 'Seats front yaw deg', unit: '°', range: [-84, -21] },
  'seats.back.x': { label: 'Seats back x', range: [-0.22, -0.055] },
  'seats.back.y': { label: 'Seats back y', range: [0.275, 1.1] },
  'seats.back.z': { label: 'Seats back z', range: [0.015, 0.06] },
  'seats.back.scaleBy': { label: 'Seats back scale by', range: [0.46, 1.84] },
  'seats.back.yawDeg': { label: 'Seats back yaw deg', unit: '°', range: [-110, -27.5] },
  'steady.head': { label: 'Steady head', range: [0.45, 1.8] },
  'steady.body': { label: 'Steady body', range: [0.275, 1.1] },
  'steady.bob': { label: 'Steady bob', range: [0.35, 1.4] },
  'steady.leanDeg': { label: 'Steady lean deg', unit: '°', range: [3, 12] },
});

export const OWLET_POSE_3D_META = defineMeta<typeof OWLET_POSE_3D>('owletPose3d', {
  'headLimb.lower.pose.setZ': { label: 'Head limb lower pose set z', range: [-50, -12.5] },
  'wings.lower.pose.setX': { label: 'Wings lower pose set x', range: [0.275, 1.1] },
});
