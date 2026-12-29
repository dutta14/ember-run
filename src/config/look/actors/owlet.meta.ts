import { defineMeta } from '../../meta';
import type { OWL_MOTION_3D, OWLET_3D, OWLET_COLORS_3D, OWLET_RIDE_3D, OWLET_POSE_3D } from './owlet';

export const OWL_MOTION_3D_META = defineMeta<typeof OWL_MOTION_3D>('owlMotion', {
  CALL_OPEN_S: { label: 'Wind-up time before a call', unit: 's', range: [0.075, 0.3] },
  'P.0.0': { label: 'Parent owl swoop path start, forward', unit: 'm', note: 'Measured from the owlet.', range: [-6, -1.5] },
  'P.0.1': { label: 'Parent owl swoop path start, up', unit: 'm', note: 'Measured from the owlet.', range: [3.5, 14] },
  'P.0.2': { label: 'Parent owl swoop path start, sideways', unit: 'm', note: 'Measured from the owlet.', range: [-12, -3] },
  'P.1.0': { label: 'Parent owl swoop path bend near the start, forward', unit: 'm', note: 'Measured from the owlet.', range: [-2, -0.5] },
  'P.1.1': { label: 'Parent owl swoop path bend near the start, up', unit: 'm', note: 'Measured from the owlet.', range: [0.6, 2.4] },
  'P.1.2': { label: 'Parent owl swoop path bend near the start, sideways', unit: 'm', note: 'Measured from the owlet.', range: [-4, -1] },
  'P.2.0': { label: 'Parent owl swoop path bend near the end, forward', unit: 'm', note: 'Measured from the owlet.', range: [0.75, 3] },
  'P.2.1': { label: 'Parent owl swoop path bend near the end, up', unit: 'm', note: 'Measured from the owlet.', range: [0.3, 1.2] },
  'P.2.2': { label: 'Parent owl swoop path bend near the end, sideways', unit: 'm', note: 'Measured from the owlet.', range: [-2, -0.5] },
  'P.3.0': { label: 'Parent owl swoop path end, forward', unit: 'm', note: 'Measured from the owlet.', range: [2.5, 10] },
  'P.3.1': { label: 'Parent owl swoop path end, up', unit: 'm', note: 'Measured from the owlet.', range: [4, 16] },
  'P.3.2': { label: 'Parent owl swoop path end, sideways', unit: 'm', note: 'Measured from the owlet.', range: [-18, -4.5] },
  PICK_S: { label: 'Parent owl pickup moment', note: 'When in the swoop the parent grabs the owlet.', unit: 's', range: [0.25, 1] },
  BEAT_S: { label: 'Parent owl wingbeat length', note: "One down-and-up beat of the parent's wings.", unit: 's', range: [0.14, 0.56] },
  HOLD_EASE_S: { label: 'Parent owl wing ease time', note: 'How long the wings take to settle into and out of the glide.', unit: 's', range: [0.05, 0.2] },
});

export const OWLET_3D_META = defineMeta<typeof OWLET_3D>('owletLook', {
  'NECK.0': { label: 'Head pivot position, forward', note: 'Where the head turns on the body.', range: [0.003, 0.012] },
  'NECK.1': { label: 'Head pivot position, up', note: 'Where the head turns on the body.', range: [0.0825, 0.33] },
  'NECK.2': { label: 'Head pivot position, sideways', note: 'Where the head turns on the body.', range: [0, 0.165] },
  HEAD_S: { label: 'Head size', note: 'Higher draws a bigger head.', range: [0.65, 2.6] },
  'BEAK_HINGE.0': { label: 'Beak hinge position, forward', range: [0.04, 0.16] },
  'BEAK_HINGE.1': { label: 'Beak hinge position, up', range: [0.015, 0.06] },
  'BEAK_HINGE.2': { label: 'Beak hinge position, sideways', range: [0, 0.08] },
  ARM: { label: 'Wing arm length', note: 'From shoulder to where the long feathers start.', range: [0.085, 0.34] },
});

export const OWLET_COLORS_3D_META = defineMeta<typeof OWLET_COLORS_3D>('owletColors', {
  belly: { label: 'Belly', kind: 'color' },
  buff: { label: 'Down', note: 'The soft fluff between the belly and the crown.', kind: 'color' },
  crown: { label: 'Crown', note: 'The top of the head.', kind: 'color' },
  bar: { label: 'Side feather bars', kind: 'color' },
  rim: { label: 'Face disc rim', kind: 'color' },
  pupil: { label: 'Pupil', kind: 'color' },
  glint: { label: 'Eye shine', kind: 'color' },
  beak: { label: 'Beak', kind: 'color' },
  beakLo: { label: 'Lower beak', kind: 'color' },
  feet: { label: 'Feet', kind: 'color' },
  backBar: { label: 'Wing bars', kind: 'color' },
  under: { label: 'Underside', kind: 'color' },
});

export const OWLET_RIDE_3D_META = defineMeta<typeof OWLET_RIDE_3D>('owletRide', {
  'seats.front.x': { label: 'Seat position when riding in front, forward', note: 'Where it sits on the fox.', range: [0.03, 0.12] },
  'seats.front.y': { label: 'Seat position when riding in front, up', note: 'Where it sits on the fox.', range: [0.2775, 1.11] },
  'seats.front.z': { label: 'Seat position when riding in front, sideways', note: 'Where it sits on the fox.', range: [-42, 42] },
  'seats.front.yawDeg': { label: 'Turn when riding in front', note: "Which way it faces when riding the fox's front seat.", unit: '°', range: [-84, -21] },
  'seats.back.x': { label: 'Seat position when riding in back, forward', note: 'Where it sits on the fox.', range: [-0.22, -0.055] },
  'seats.back.y': { label: 'Seat position when riding in back, up', note: 'Where it sits on the fox.', range: [0.275, 1.1] },
  'seats.back.z': { label: 'Seat position when riding in back, sideways', note: 'Where it sits on the fox.', range: [0.015, 0.06] },
  'seats.back.scaleBy': { label: 'Size when riding in back', note: 'As a share of its riding size.', range: [0.46, 1.84] },
  'seats.back.yawDeg': { label: 'Turn when riding in back', note: "Which way it faces when riding the fox's back seat.", unit: '°', range: [-110, -27.5] },
  'steady.head': { label: 'Head steadying when riding', note: "How much of the fox's tilt the head cancels. 1 cancels all.", range: [0.45, 1.8] },
  'steady.body': { label: 'Body steadying when riding', note: "How much of the fox's tilt the body cancels. 1 cancels all.", range: [0.275, 1.1] },
  'steady.bob': { label: 'Bounce steadying when riding', note: "How much of the fox's bounce it cancels. 1 cancels all.", range: [0.35, 1.4] },
  'steady.leanDeg': { label: 'Forward lean when riding at a run', unit: '°', range: [3, 12] },
});

export const OWLET_POSE_3D_META = defineMeta<typeof OWLET_POSE_3D>('owletPose', {
  'headLimb.lower.pose.setZ': { label: 'Beak open angle in a call', unit: '°', range: [-50, -12.5] },
  'wings.lower.pose.setX': { label: 'Wing hand fold with each beat', note: 'How far the long feathers fold as the wings beat.', unit: 'rad', range: [0.275, 1.1] },
});
