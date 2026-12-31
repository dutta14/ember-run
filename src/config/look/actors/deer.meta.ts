import { defineMeta } from '../../meta';
import type { DEER_3D, DEER_FRAME_3D, DEER_COLORS_3D, DEER_POSE_3D } from './deer';

export const DEER_3D_META = defineMeta<typeof DEER_3D>('deerLook', {
  coat: { label: 'Coat', note: 'The main body colour.', kind: 'color' },
  UPPER: { label: 'Upper leg length', range: [0.12, 0.48] },
  CANNON: { label: 'Lower leg length', note: 'The cannon bone, from knee or hock to hoof.', range: [0.135, 0.54] },
  HIND_Y: { label: 'Hind hip height', note: 'Where the hind legs join the body.', range: [0.2675, 1.07] },
});

export const DEER_FRAME_3D_META = defineMeta<typeof DEER_FRAME_3D>('deerFrame', {
  FORE_Y: { label: 'Front shoulder height', note: 'Where the front legs join the body.', range: [0.28, 1.12] },
  SWING: { label: 'Hip swing at full stride', note: 'How far the legs swing forward and back at a full stride.', unit: 'rad', range: [0.21, 0.84] },
  'NECK_BASE.0': { label: 'Neck base position, forward', note: 'Where the neck joins the body.', range: [0.15, 0.6] },
  'NECK_BASE.1': { label: 'Neck base position, up', note: 'Where the neck joins the body.', range: [0.38, 1.52] },
  'NECK_BASE.2': { label: 'Neck base position, sideways', note: 'Where the neck joins the body.', range: [0, 0.76] },
  NECK_LEN: { label: 'Neck length', range: [0.16, 0.64] },
});

export const DEER_COLORS_3D_META = defineMeta<typeof DEER_COLORS_3D>('deerColors', {
  back: { label: 'Back', kind: 'color' },
  belly: { label: 'Belly', kind: 'color' },
  white: { label: 'White patches', note: 'Throat, rump and tail underside.', kind: 'color' },
  earIn: { label: 'Inner ear', kind: 'color' },
  earRim: { label: 'Ear rims', kind: 'color' },
  hoof: { label: 'Hooves', kind: 'color' },
  shank: { label: 'Lower legs', kind: 'color' },
  inner: { label: 'Inner legs', kind: 'color' },
  nose: { label: 'Nose', kind: 'color' },
  eye: { label: 'Eye', kind: 'color' },
  glint: { label: 'Eye shine', kind: 'color' },
  sideCreamMix: { label: 'Cream tint on the sides', note: "How much of the fox's cream blends into the sides. 0 is none.", range: [0, 1] },
});

export const DEER_POSE_3D_META = defineMeta<typeof DEER_POSE_3D>('deerPose', {
  'legs.fold': { label: 'Front upper leg when lying down', unit: 'rad', range: [-0.5, -0.125] },
  'legs.fold2': { label: 'Hind upper leg when lying down', note: 'Past about 0.5 the top of the thigh shows behind the haunch.', unit: 'rad', range: [0, 0.9] },
  'legs.lower.pose.step': { label: 'Front knee bend when stepping', note: 'Below zero tucks the hoof back.', unit: 'rad', range: [-2.2, -0.55] },
  'legs.lower.pose.step2': { label: 'Hind hock bend when stepping', note: 'Lifts the hoof up under the body.', unit: 'rad', range: [0.4, 1.6] },
  'legs.lower.pose.fold': { label: 'Front lower leg when lying down', unit: 'rad', range: [-5, -1.25] },
  'legs.lower.pose.fold2': { label: 'Hind lower leg when lying down', unit: 'rad', range: [-5.2, -1.3] },
  'neck.setZ': { label: 'Head nod with each stride', note: 'The head bobs twice per stride.', unit: 'rad', range: [-0.12, -0.03] },
  'neck.setZ2': { label: 'Head raise when alert', unit: 'rad', range: [0.2, 0.8] },
  'neck.setZ3': { label: 'Head drop when lying down', unit: 'rad', range: [0.025, 0.1] },
  'neck.lower.pose.period': { label: 'Ear twitch interval', unit: 's', range: [1.3, 5.2] },
  'neck.lower.pose.period2': { label: 'Ear twitch interval, second ear extra', note: 'Keeps the two ears out of step.', unit: 's', range: [0.45, 1.8] },
  'neck.lower.pose.flick': { label: 'Ear twitch offset, second ear', unit: 's', range: [0.65, 2.6] },
  'neck.lower.pose.flick2': { label: 'Ear twitch length', unit: 's', range: [0.06, 0.24] },
  'neck.lower.pose.setX': { label: 'Ear sideways tilt', note: 'How far the ears tip out to the sides.', unit: '°', range: [15, 60] },
  'neck.lower.pose.setZ': { label: 'Ear angle at rest', unit: '°', range: [-20, -5] },
  'neck.lower.pose.setZ2': { label: 'Ear raise when alert', unit: 'rad', range: [0.125, 0.5] },
  hockDeg: { label: 'Hock bend', note: "Angle of the hind leg's backward-pointing joint.", unit: '°', range: [12.5, 50] },
});
