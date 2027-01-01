import { defineMeta, type LeafPaths, type MetaInput } from '../../meta';
import type { FOLLOWER_GAIT_3D, LEG_SOLVE_3D, POSE_QUADRUPED_3D } from './rig';

export const POSE_QUADRUPED_3D_META = defineMeta<typeof POSE_QUADRUPED_3D>('poseQuadruped', {
  SWING: { label: 'Leg swing at full stride', note: 'How far the legs swing forward and back.', unit: 'rad', range: [0.21, 0.84] },
  'REACH.fore': { label: 'Front leg reach in a jump', note: 'Below zero reaches the front legs forward.', unit: 'rad', range: [-1.2, -0.3] },
  'REACH.hind': { label: 'Hind leg reach in a jump', note: 'Above zero kicks the hind legs back.', unit: 'rad', range: [0.3, 1.2] },
  'FOLD.fore': { label: 'Front upper leg when lying down', unit: 'rad', range: [-0.5, -0.125] },
  'FOLD.hind': { label: 'Hind upper leg when lying down', unit: 'rad', range: [0.625, 2.5] },
  'FOLD.foreLo': { label: 'Front lower leg when lying down', unit: 'rad', range: [-5, -1.25] },
  'FOLD.hindLo': { label: 'Hind lower leg when lying down', unit: 'rad', range: [1.25, 5] },
  'STEP.fore': { label: 'Front knee bend in a step', unit: 'rad', range: [-2.2, -0.55] },
  'STEP.hind': { label: 'Hind hock bend in a step', unit: 'rad', range: [0.4, 1.6] },
  EAR_FLICK: { label: 'Ear twitch distance', note: 'How far an ear twitches out to the side.', unit: 'rad', range: [0.25, 1] },
});

type KeysLeaf = `${'touch' | 'duty'}.${0 | 1 | 2 | 3}` | 'bob' | 'bobU' | 'pitch' | 'pitchU' | 'spine' | 'spineU' | 'spineMid';
type GaitPath = Exclude<LeafPaths<typeof FOLLOWER_GAIT_3D>, `${string}.${'slow' | 'fast' | 'top'}.${KeysLeaf}`>;

const LEG_NAMES = ['near front', 'far front', 'near hind', 'far hind'] as const;
const KEY_NAMES = { slow: 'Slow gait', fast: 'Fast gait at the switch', top: 'Fast gait flat out' } as const;

/** One gait's key poses (`slow`, `fast` or `top`) for one animal: touchdown and duty per leg, body bob, pitch and spine. */
function gaitKeys<A extends string, K extends 'slow' | 'fast' | 'top'>(a: A, k: K): Record<`${A}.${K}.${KeysLeaf}`, MetaInput> {
  const n = KEY_NAMES[k];
  const out: Record<string, MetaInput> = {};
  LEG_NAMES.forEach((leg, i) => {
    out[`${a}.${k}.touch.${i}`] = { label: `${n}: ${leg} foot lands at`, note: 'Where in the cycle (0 to 1) the foot touches down.', range: [0, 1], step: 0.01 };
    out[`${a}.${k}.duty.${i}`] = { label: `${n}: ${leg} foot planted`, note: 'The fraction of the cycle the foot is planted.', range: [0.1, 0.8], step: 0.01 };
  });
  out[`${a}.${k}.bob`] = { label: `${n}: body rise and fall`, unit: 'model units', range: [0, 0.1], step: 0.001 };
  out[`${a}.${k}.bobU`] = { label: `${n}: body highest at`, note: 'Where in the cycle (0 to 1) the body is highest.', range: [0, 1], step: 0.01 };
  out[`${a}.${k}.pitch`] = { label: `${n}: body rock`, note: 'How far the body pitches nose up and down.', unit: 'rad', range: [0, 0.4], step: 0.005 };
  out[`${a}.${k}.pitchU`] = { label: `${n}: body most nose-up at`, range: [0, 1], step: 0.01 };
  out[`${a}.${k}.spine`] = { label: `${n}: back flex`, note: 'How far the hindquarters bend against the chest each stride.', unit: 'rad', range: [0, 0.4], step: 0.005 };
  out[`${a}.${k}.spineU`] = { label: `${n}: back most rounded at`, range: [0, 1], step: 0.01 };
  out[`${a}.${k}.spineMid`] = { label: `${n}: back bend on average`, unit: 'rad', range: [-0.2, 0.2], step: 0.005 };
  return out as Record<`${A}.${K}.${KeysLeaf}`, MetaInput>;
}

/** The profile values shared by both followers' gaits, worded for animal `a`. */
function gaitProfile<A extends 'rabbit' | 'deer'>(a: A, slow: string, fast: string): Record<Extract<GaitPath, `${A}.${string}`>, MetaInput> {
  const out: Record<string, MetaInput> = {
    [`${a}.hz0`]: { label: 'Strides per second standing off', note: 'The stride rate at a crawl; it rises with speed.', unit: 'Hz', range: [0.5, 3], step: 0.05 },
    [`${a}.perV`]: { label: 'Stride rate rise with speed', note: 'Extra strides per second per body unit of speed; one over it is the longest stride.', range: [0.3, 2], step: 0.05 },
    [`${a}.switchV`]: { label: `${slow} to ${fast} speed`, unit: 'm/s', range: [1.2, 3.5], step: 0.1 },
    [`${a}.hysteresis`]: { label: `${slow} and ${fast} switch margin`, note: 'So an animal at the switch speed does not flicker between gaits.', unit: 'm/s', range: [0.1, 0.6], step: 0.05, tunable: false },
    [`${a}.topV`]: { label: `Flat-out ${fast} speed`, unit: 'm/s', range: [6, 14], step: 0.5 },
    [`${a}.blendS`]: { label: `${slow} and ${fast} blend time`, note: 'How long the body takes to ease from one gait into the other when the switch flips.', unit: 's', range: [0.1, 0.6], step: 0.05, tunable: false },
    [`${a}.beats`]: { label: 'Body bobs per stride', kind: 'int', range: [1, 2], step: 1, tunable: false, note: 'One for a hopper, two for a walker or trotter.' },
    [`${a}.lift.fore`]: { label: 'Front foot lift in a step', note: 'Clearance at mid-swing, as a fraction of the leg length.', range: [0.05, 0.5], step: 0.01 },
    [`${a}.lift.hind`]: { label: 'Hind foot lift in a step', note: 'Clearance at mid-swing, as a fraction of the leg length.', range: [0.05, 0.5], step: 0.01 },
    [`${a}.head.gain`]: { label: 'Head steadying', note: 'How much of the body\'s rock the head cancels.', range: [0, 1], step: 0.05 },
    [`${a}.head.clamp`]: { label: 'Head steadying limit', note: 'Past this the head goes with the body.', unit: 'rad', range: [0.1, 0.6], step: 0.01 },
    [`${a}.head.nod`]: { label: 'Head nod in the slow gait', note: 'Below zero nods the head down with each front foot.', unit: 'rad', range: [-0.14, 0], step: 0.005 },
    [`${a}.head.nodU`]: { label: 'Head lowest at', note: 'Where in the cycle the nod is deepest.', range: [0, 1], step: 0.01 },
    [`${a}.wade.sink`]: { label: 'Body lowered in water', note: 'As a fraction of the leg length, at full depth.', range: [0, 0.3], step: 0.01 },
    [`${a}.wade.cadence`]: { label: 'Shorter steps in water', note: 'Extra stride rate at full depth, so the steps shorten.', range: [0, 1.5], step: 0.05 },
  };
  return out as Record<Extract<GaitPath, `${A}.${string}`>, MetaInput>;
}

export const FOLLOWER_GAIT_3D_META = defineMeta<typeof FOLLOWER_GAIT_3D>('followerGait', {
  ...gaitProfile('rabbit', 'Hop', 'bound'),
  ...gaitKeys('rabbit', 'slow'),
  ...gaitKeys('rabbit', 'fast'),
  ...gaitKeys('rabbit', 'top'),
  ...gaitProfile('deer', 'Walk', 'trot'),
  ...gaitKeys('deer', 'slow'),
  ...gaitKeys('deer', 'fast'),
  ...gaitKeys('deer', 'top'),
});

export const LEG_SOLVE_3D_META = defineMeta<typeof LEG_SOLVE_3D>('legSolve', {
  straight: { label: 'Straight-leg threshold', note: 'A bind bend under this counts as straight; the leg then bends the usual way.', unit: 'rad', range: [0.05, 0.4], tunable: false },
  soleTie: { label: 'Sole tie tolerance', note: 'Vertices this close in height tie when finding the sole.', range: [0.0005, 0.01], tunable: false },
  reach: { label: 'IK reach limit', note: 'The share of full extension the leg stops at.', range: [0.95, 1], tunable: false },
  crouchMax: { label: 'Deepest crouch', note: 'As a share of the leg length; past it the feet slip rather than the belly touching down.', range: [0.1, 0.6], step: 0.05, tunable: false },
  plantEase: { label: 'Lift-off ease (least swing share)', note: 'M9.99: a planted foot eases back onto its path over at least this share of a swing, so a late lift-off never snaps it.', range: [0.2, 1], step: 0.05 },
  samples: { label: 'Crouch samples per stance', note: 'Points along each stance the body\'s sink is sized from.', kind: 'int', range: [3, 33], step: 1, tunable: false },
});
