import { CONFIG_MODULES, listTunables, locate, type TunableEntry } from '../config/registry';

export { listTunables, locate };
export type { TunableEntry };

/**
 * The Characters workspace's view of the registry (S1 architecture §4): which look values each S1 animal reads,
 * grouped by section and body part, with the live write the studio's sliders use and the value saved on disk.
 */

export type Animal = 'fox' | 'rabbit' | 'deer' | 'owlet' | 'parentOwl';
export type Section = 'pose' | 'movement' | 'colour' | 'effects' | 'other';
export type Part = 'head' | 'ears' | 'neck' | 'body' | 'legs' | 'tail' | 'wings' | 'wholeAnimal';

export const ANIMALS: readonly Animal[] = ['fox', 'rabbit', 'deer', 'owlet', 'parentOwl'];
export const SECTIONS: readonly Section[] = ['pose', 'movement', 'colour', 'effects', 'other'];
export const PARTS: readonly Part[] = ['wholeAnimal', 'head', 'ears', 'neck', 'body', 'wings', 'legs', 'tail'];

export interface Placement {
  readonly animals: readonly Animal[];
  readonly section: Section;
  readonly part: Part;
}

/** The config modules the Characters workspace draws from; every look key in them is placed or excluded with a reason. */
export const CHARACTER_MODULES: readonly string[] = ['look/actors/deer', 'look/actors/exit', 'look/actors/fox', 'look/actors/kit', 'look/actors/motion', 'look/actors/owlet', 'look/actors/rabbit', 'look/actors/rig', 'look/actors/shake', 'look/actors/shared', 'look/actors/stage', 'look/palette'];

type Rule = readonly [prefix: string, animals: string, section: Section, part: Part];

const ALL = 'fox rabbit deer owlet parentOwl';
/** The swoop's path and timing move both owls: listed under each (S1.1 decision 4). */
const SWOOP = 'owlet parentOwl';

/**
 * Placement by key prefix; the longest matching prefix wins. Built from S0's approved registry sample (decision 10,
 * copy.md §4), plus the actor look values every animal shares (S0 decision 18: shown under each animal).
 */
export const RULES: readonly Rule[] = [
  ['deerLook', 'deer', 'pose', 'legs'],
  ['deerLook.coat', 'deer', 'colour', 'body'],
  ['deerFrame', 'deer', 'pose', 'neck'],
  ['deerFrame.FORE_Y', 'deer', 'pose', 'legs'],
  ['deerColors', 'deer', 'colour', 'body'],
  ['deerColors.earIn', 'deer', 'colour', 'ears'],
  ['deerColors.earRim', 'deer', 'colour', 'ears'],
  ['deerColors.hoof', 'deer', 'colour', 'legs'],
  ['deerColors.shank', 'deer', 'colour', 'legs'],
  ['deerColors.nose', 'deer', 'colour', 'head'],
  ['deerColors.eye', 'deer', 'colour', 'head'],
  ['deerColors.glint', 'deer', 'colour', 'head'],
  ['deerPose', 'deer', 'pose', 'legs'],
  ['deerPose.neck', 'deer', 'pose', 'neck'],
  ['deerPose.neck.lower', 'deer', 'movement', 'neck'],
  ['deerPose.neck.lower.pose.setX', 'deer', 'pose', 'neck'],
  ['deerPose.neck.lower.pose.setZ', 'deer', 'pose', 'neck'],
  ['deerPose.neck.lower.pose.setZ2', 'deer', 'pose', 'neck'],
  ['foxLook', 'fox', 'pose', 'legs'],
  ['foxLook.FOX_TAIL_SEG', 'fox', 'pose', 'tail'],
  ['foxLook.BODY', 'fox', 'pose', 'body'],
  ['foxLook.HEAD_AT', 'fox', 'pose', 'head'],
  ['foxLook.EAR_AT', 'fox', 'pose', 'ears'],
  ['foxLook.TAIL_AT', 'fox', 'pose', 'tail'],
  ['foxSkeleton', 'fox', 'pose', 'legs'],
  ['foxSkeleton.FOX_FOOTFALL', 'fox', 'movement', 'legs'],
  ['foxColors', 'fox', 'colour', 'head'],
  ['foxColors.dorsal', 'fox', 'colour', 'body'],
  ['foxColors.flank', 'fox', 'colour', 'body'],
  ['foxColors.cream', 'fox', 'colour', 'body'],
  ['foxColors.sock', 'fox', 'colour', 'legs'],
  ['foxColors.tailLine', 'fox', 'colour', 'tail'],
  ['foxColors.tip', 'fox', 'colour', 'tail'],
  ['foxColors.earIn', 'fox', 'colour', 'ears'],
  ['foxAnim', 'fox', 'other', 'wholeAnimal'],
  ['foxAnim.air', 'fox', 'movement', 'wholeAnimal'],
  ['foxAnim.update.droop', 'owlet', 'movement', 'wholeAnimal'],
  ['foxAnim.update.back', 'fox', 'movement', 'body'],
  ['foxAnim.update.back2', 'fox', 'movement', 'body'],
  ['foxTrailFx', 'fox', 'effects', 'wholeAnimal'],
  ['exit', 'rabbit deer owlet', 'movement', 'wholeAnimal'],
  ['shake', 'rabbit deer', 'movement', 'wholeAnimal'],
  ['shake.rabbit', 'rabbit', 'movement', 'wholeAnimal'],
  ['shake.deer', 'deer', 'movement', 'wholeAnimal'],
  ['shake.wet', 'rabbit deer', 'colour', 'wholeAnimal'],
  ['shake.fox', 'fox', 'movement', 'wholeAnimal'],
  ['shake.fox.DRY', 'fox', 'colour', 'wholeAnimal'],
  ['shake.fox.run.DRY', 'fox', 'colour', 'wholeAnimal'],
  ['shake.drops.rabbit', 'rabbit', 'movement', 'wholeAnimal'],
  ['shake.drops.deer', 'deer', 'movement', 'wholeAnimal'],
  ['shake.drops.fox', 'fox', 'movement', 'wholeAnimal'],
  ['shake.drops.foxRun', 'fox', 'movement', 'wholeAnimal'],
  ['shake.rabbit.CROUCH', 'rabbit', 'movement', 'body'],
  ['exit.glance', 'rabbit deer', 'movement', 'head'],
  ['exit.glance.deer', 'deer', 'movement', 'head'],
  // The deer halts and uses its own ease and look; the plain glance's timing is the rabbit's.
  ['exit.glance.IN', 'rabbit', 'movement', 'head'],
  ['exit.glance.HOLD', 'rabbit', 'movement', 'head'],
  ['exit.glance.OUT', 'rabbit', 'movement', 'head'],
  ['exit.puff', 'rabbit deer', 'movement', 'wholeAnimal'],
  ['exit.owlet', 'owlet', 'movement', 'wholeAnimal'],
  ['followerMotion', 'rabbit', 'movement', 'wholeAnimal'],
  ['followerMotion.owlet', 'owlet', 'movement', 'wholeAnimal'],
  ['followerMotion.owlet.top', 'owlet', 'other', 'wholeAnimal'],
  ['followerMotion.owlet.foldDrop', 'owlet', 'pose', 'body'],
  ['followerMotion.owlet.look', 'owlet', 'movement', 'head'],
  ['followerMotion.owlet.scaleDivisor', 'owlet', 'other', 'wholeAnimal'],
  ['followerMotion.rabbit.scale', 'rabbit', 'pose', 'wholeAnimal'],
  ['followerMotion.rabbit.top', 'rabbit', 'other', 'wholeAnimal'],
  ['followerMotion.rabbit.foldDrop', 'rabbit', 'pose', 'body'],
  ['followerMotion.rabbit.look', 'rabbit', 'movement', 'head'],
  ['followerMotion.deer', 'deer', 'movement', 'wholeAnimal'],
  ['followerMotion.deer.foldDrop', 'deer', 'pose', 'body'],
  ['followerMotion.deer.look', 'deer', 'movement', 'head'],
  ['followerMotion.deer.scaleDivisor', 'deer', 'other', 'wholeAnimal'],
  ['followerMotion.deer.topAboveHead', 'deer', 'other', 'head'],
  ['followerMotion.parentOwl', 'parentOwl', 'pose', 'wholeAnimal'],
  ['followerMotion.parentOwl.look', 'parentOwl', 'other', 'wholeAnimal'],
  ['followerMotion.foxLook', 'fox', 'movement', 'head'],
  ['owletIdle', 'owlet', 'movement', 'head'],
  ['owletIdle.swoopFlap', 'parentOwl', 'movement', 'wings'],
  ['owletIdle.swoopPose', SWOOP, 'movement', 'wholeAnimal'],
  ['owletIdle.swoopPose.pick.maxValues', 'owlet', 'movement', 'wholeAnimal'],
  ['owlMotion', SWOOP, 'movement', 'wholeAnimal'],
  ['owlMotion.PICK_S', SWOOP, 'movement', 'wholeAnimal'],
  ['owlMotion.BEAT_S', 'parentOwl', 'movement', 'wings'],
  ['owlMotion.HOLD_EASE_S', 'parentOwl', 'movement', 'wings'],
  ['owletLook', 'owlet', 'pose', 'head'],
  ['owletLook.NECK', 'owlet', 'pose', 'neck'],
  ['owletLook.ARM', 'parentOwl', 'pose', 'wings'],
  // M9.985 WP-4: the face plate is on both owls (P12); the owlet's shoulders and hips place its bird-skeleton bones.
  ['owletLook.FACE_PLATE', SWOOP, 'pose', 'head'],
  ['owletLook.FACE_DEPTH', SWOOP, 'pose', 'head'],
  ['owletLook.SHOULDER', 'owlet', 'pose', 'wings'],
  ['owletLook.HIP', 'owlet', 'pose', 'legs'],
  ['owletColors', 'owlet', 'colour', 'head'],
  ['owletColors.belly', 'owlet', 'colour', 'body'],
  ['owletColors.buff', 'owlet', 'colour', 'body'],
  ['owletColors.bar', 'owlet', 'colour', 'body'],
  ['owletColors.feet', 'owlet', 'colour', 'legs'],
  // The parent owl's coat: the owlet's own shapes don't use them (S1.1 R2).
  ['owletColors.backBar', 'parentOwl', 'colour', 'body'],
  ['owletColors.under', 'parentOwl', 'colour', 'body'],
  ['owletRide', 'owlet', 'pose', 'wholeAnimal'],
  ['owletRide.steady', 'owlet', 'movement', 'wholeAnimal'],
  ['owletRide.steady.head', 'owlet', 'movement', 'head'],
  ['owletRide.steady.body', 'owlet', 'movement', 'body'],
  ['owletRide.spring', 'owlet', 'movement', 'wholeAnimal'],
  ['owletPose', 'owlet', 'pose', 'head'],
  ['owletPose.wings', 'owlet', 'pose', 'wings'],
  ['owletPose.wings.lower', 'parentOwl', 'pose', 'wings'],
  ['owletPose.perch', 'owlet', 'pose', 'legs'],
  ['owletPose.carryFlap', 'owlet', 'pose', 'wings'],
  ['owletPose.rideWing', 'owlet', 'pose', 'wings'],
  // M9.985: the rabbit and deer are skinned; the shared quadruped pose drives them (the deer's own leg keys win).
  ['followerGait.rabbit', 'rabbit', 'movement', 'legs'],
  ['followerGait.rabbit.head', 'rabbit', 'movement', 'head'],
  ['followerGait.rabbit.slow.spine', 'rabbit', 'movement', 'body'],
  ['followerGait.rabbit.fast.spine', 'rabbit', 'movement', 'body'],
  ['followerGait.rabbit.top.spine', 'rabbit', 'movement', 'body'],
  ['followerGait.deer', 'deer', 'movement', 'legs'],
  ['followerGait.deer.head', 'deer', 'movement', 'head'],
  ['poseQuadruped', 'rabbit', 'pose', 'legs'],
  ['poseQuadruped.EAR_FLICK', 'deer', 'movement', 'ears'],
  ['rabbitColors', 'rabbit', 'colour', 'head'],
  ['rabbitColors.back', 'rabbit', 'colour', 'body'],
  ['rabbitColors.flank', 'rabbit', 'colour', 'body'],
  ['rabbitColors.cream', 'rabbit', 'colour', 'body'],
  ['rabbitColors.earIn', 'rabbit', 'colour', 'ears'],
  ['rabbitColors.scut', 'rabbit', 'colour', 'tail'],
  ['rabbitColors.foot', 'rabbit', 'colour', 'legs'],
  ['rabbitPose', 'rabbit', 'pose', 'ears'],
  ['rabbitPose.ears.runLayBackDeg', 'rabbit', 'movement', 'ears'],
  ['actorArt.OUTLINE.minPart', 'rabbit deer owlet', 'effects', 'wholeAnimal'],
  ['actorArt.LOOK.contour', 'fox', 'effects', 'wholeAnimal'],
  ['actorArt.LOOK.lift', 'fox', 'effects', 'wholeAnimal'],
  ['actorArt.LOOK.liftBy', 'fox', 'effects', 'wholeAnimal'],
  ['actorArt.LOOK.liftBy.rabbit', 'rabbit', 'effects', 'wholeAnimal'],
  ['actorArt.LOOK.liftBy.deer', 'deer', 'effects', 'wholeAnimal'],
  ['actorArt.LOOK.liftBy.owlet', 'owlet', 'effects', 'wholeAnimal'],
  ['actorArt.LOOK.backlit', 'fox', 'effects', 'body'],
  ['actorArt.LOOK.backlit.col', 'fox', 'colour', 'body'],
  ['actorArt.LOOK.backdrop', 'fox', 'effects', 'body'],
  ['actorArt.LOOK.backdrop.col', 'fox', 'colour', 'body'],
  ['actorArt.LOOK.shadow', 'fox', 'effects', 'wholeAnimal'],
  ['actorArt.LOOK.shadow.col', 'fox', 'colour', 'wholeAnimal'],
  ['actorArt.LOOK.stage', 'fox', 'effects', 'wholeAnimal'],
  ['actorArt.LOOK.bodyLight', 'fox', 'effects', 'body'],
  ['actorArt.OWLET_LOOK', 'owlet', 'pose', 'head'],
  ['actorArt.OWLET_LOOK.scale', 'owlet', 'pose', 'wholeAnimal'],
  ['actorArt.OWLET_LOOK.disc', 'owlet', 'colour', 'head'],
  ['actorArt.OWLET_LOOK.rim', 'owlet', 'pose', 'wholeAnimal'],
  ['actorArt.OWLET_LOOK.tuftCol', 'owlet', 'colour', 'head'],
  ['actorArt.OWLET_LOOK.ride', 'owlet', 'pose', 'wholeAnimal'],
  ['actorArt.OWL_WING', 'parentOwl', 'pose', 'wings'],
  ['actorArt.OWL_WING.holdS', 'parentOwl', 'movement', 'wings'],
  ['actorArt.OWL_WING.edge', 'parentOwl', 'colour', 'wings'],
  ['actorArt.OWL_WING.primary', 'parentOwl', 'colour', 'wings'],
  ['actorArt.OWL_WING.tip', 'parentOwl', 'colour', 'wings'],
  ['actorArt.MOTION', 'fox', 'movement', 'wholeAnimal'],
  ['actorArt.MOTION.fox', 'fox', 'movement', 'legs'],
  ['actorArt.MOTION.fox.hz0', 'fox', 'movement', 'wholeAnimal'],
  ['actorArt.MOTION.fox.perV', 'fox', 'movement', 'wholeAnimal'],
  ['actorArt.MOTION.fox.hzMax', 'fox', 'movement', 'wholeAnimal'],
  ['actorArt.MOTION.fox.suspension', 'fox', 'movement', 'wholeAnimal'],
  ['actorArt.MOTION.fox.suspensionU', 'fox', 'movement', 'wholeAnimal'],
  ['actorArt.MOTION.fox.crouchMax', 'fox owlet', 'movement', 'wholeAnimal'],
  ['actorArt.MOTION.fox.galH2', 'fox', 'movement', 'wholeAnimal'],
  ['actorArt.MOTION.fox.galH1', 'fox', 'movement', 'wholeAnimal'],
  ['actorArt.MOTION.fox.nod', 'fox', 'movement', 'wholeAnimal'],
  ['actorArt.MOTION.fox.nodU', 'fox', 'movement', 'wholeAnimal'],
  ['actorArt.MOTION.fox.flex', 'fox', 'movement', 'wholeAnimal'],
  ['actorArt.MOTION.fox.flexU', 'fox', 'movement', 'wholeAnimal'],
  ['actorArt.MOTION.fox.kneeFlip', 'fox', 'movement', 'head'],
  ['actorArt.MOTION.cadence', 'rabbit', 'movement', 'legs'],
  ['actorArt.MOTION.air', 'fox', 'movement', 'legs'],
  ['actorArt.MOTION.air.blendS', 'fox', 'movement', 'wholeAnimal'],
  ['actorArt.MOTION.air.airH', 'rabbit deer', 'movement', 'wholeAnimal'],
  ['actorArt.MOTION.air.vRef', 'fox', 'movement', 'wholeAnimal'],
  ['actorArt.MOTION.air.jumpTau', 'fox', 'movement', 'wholeAnimal'],
  ['actorArt.MOTION.air.earBack', 'rabbit deer', 'movement', 'ears'],
  ['actorArt.MOTION.air.landDip', 'rabbit deer', 'movement', 'wholeAnimal'],
  ['actorArt.MOTION.air.deer', 'deer', 'movement', 'legs'],
  ['actorArt.MOTION.air.deer.pitch', 'deer', 'movement', 'wholeAnimal'],
  ['actorArt.MOTION.air.rabbit', 'rabbit', 'movement', 'wholeAnimal'],
  ['actorArt.MOTION.air.owlet', 'owlet', 'movement', 'wholeAnimal'],
  ['palette.FIXED.fox', 'fox', 'colour', 'wholeAnimal'],
  ['palette.FIXED.foxCream', 'deer', 'colour', 'body'],
  ['palette.FIXED.rabbitBelly', 'rabbit', 'colour', 'body'],
  // Its only 3D read is the wake and recruit ring colour (actorsFx.ts), not the tail: shown where a wake is drawn (S1 decision 32).
  ['palette.FIXED.rabbitTail', 'fox owlet', 'effects', 'wholeAnimal'],
  ['palette.FIXED.owlBack', 'parentOwl', 'colour', 'body'],
  ['actorArt.LOOK.warm', ALL, 'effects', 'wholeAnimal'],
  ['actorArt.LOOK.warm.col', ALL, 'colour', 'wholeAnimal'],
  ['actorArt.LOOK.cool', ALL, 'effects', 'wholeAnimal'],
  ['actorArt.LOOK.cool.col', ALL, 'colour', 'wholeAnimal'],
  ['actorArt.LOOK.smoke', ALL, 'effects', 'wholeAnimal'],
  ['actorArt.LOOK.smoke.cool', ALL, 'colour', 'wholeAnimal'],
  ['actorArt.LOOK.smoke.warm', ALL, 'colour', 'wholeAnimal'],
  ['actorArt.LOOK.leg', ALL, 'effects', 'legs'],
  ['actorArt.LOOK.leg.col', ALL, 'colour', 'legs'],
  ['actorArt.LOOK.soak', ALL, 'effects', 'wholeAnimal'],
  // The parent owl is never soaked in its swoop, so its soak colour never shows (S1.1 R2).
  ['actorArt.LOOK.soak.cool', 'fox rabbit deer owlet', 'colour', 'wholeAnimal'],
  // P16 (M9.985 decision 25): inlined when a look is built, so the stage's rebuild draws them.
  ['actorArt.LOOK.soak.sheenPow', 'fox rabbit deer owlet', 'effects', 'wholeAnimal'],
  ['actorArt.LOOK.soak.sheenI', 'fox rabbit deer owlet', 'effects', 'wholeAnimal'],
  ['actorArt.LOOK.ember', ALL, 'effects', 'wholeAnimal'],
  ['actorArt.LOOK.contour.maxL', 'fox rabbit deer owlet', 'effects', 'wholeAnimal'],
  ['actorArt.LOOK.liftMax', ALL, 'effects', 'wholeAnimal'],
  ['actorArt.LOOK.fireBgL', ALL, 'effects', 'wholeAnimal'],
  // Under the animals whose states draw them, as the shown-means-drawn check finds (S1.1 decision 6).
  ['actorArt.LOOK.backdrop.on', 'fox rabbit deer owlet', 'effects', 'body'],
  ['actorArt.LOOK.bodyLight.1', 'rabbit deer', 'effects', 'body'],
  ['actorArt.LOOK.contour.pxSmall.0', 'rabbit owlet', 'effects', 'wholeAnimal'],
  ['actorArt.LOOK.contour.pxSmall.1', 'rabbit owlet', 'effects', 'wholeAnimal'],
  ['actorArt.LOOK.cool.col.1', 'rabbit deer owlet parentOwl', 'colour', 'wholeAnimal'],
  ['actorArt.LOOK.cool.i.1', 'rabbit deer owlet parentOwl', 'effects', 'wholeAnimal'],
  ['actorArt.LOOK.cool.pow.1', 'rabbit deer owlet parentOwl', 'effects', 'wholeAnimal'],
  ['actorArt.LOOK.lift.0', 'parentOwl', 'effects', 'wholeAnimal'],
  ['actorArt.LOOK.lift.1', 'parentOwl', 'effects', 'wholeAnimal'],
  ['actorArt.LOOK.soak.coolI', 'fox rabbit deer owlet', 'effects', 'wholeAnimal'],
  ['actorArt.LOOK.soak.coolPow', 'fox rabbit deer owlet', 'effects', 'wholeAnimal'],
  ['actorArt.LOOK.soak.warmK', 'fox rabbit deer owlet', 'effects', 'wholeAnimal'],
  ['actorArt.LOOK.warm.col.1', 'rabbit deer owlet parentOwl', 'colour', 'wholeAnimal'],
  ['actorArt.LOOK.warm.i.1', 'rabbit deer owlet parentOwl', 'effects', 'wholeAnimal'],
  ['actorArt.LOOK.warm.pow.1', 'rabbit deer owlet parentOwl', 'effects', 'wholeAnimal'],
  ['actorArt.MOTION.fox.trotLoadK', 'owlet', 'movement', 'legs'],
  ['actorArt.MOTION.hopRampV', 'rabbit', 'movement', 'wholeAnimal'],
  ['actorArt.MOTION.land.loadK', 'owlet', 'movement', 'wholeAnimal'],
  ['foxAnim.update.hz', 'owlet', 'movement', 'wholeAnimal'],
  ['foxAnim.update.pitchMaxValues', 'fox owlet', 'movement', 'wholeAnimal'],
  ['foxAnim.update.pitchMinValues', 'fox owlet', 'movement', 'wholeAnimal'],
  ['foxAnim.update.setZ4', 'owlet', 'movement', 'wholeAnimal'],
];

const SCENE = 'drawn by the scene around the animal (water, splashes, rings), not the animal itself';
const POSES = 'per-state pose and timing tables the game derives from its sim states; not in S0\'s approved Characters set';

const REDUCED = 'the reduced-motion swoop; the stage plays the full motion, so it would show no change (S1.1 decision 5)';
// Left out because no studio state draws them, as the shown-means-drawn check finds (S1.1 decision 7).
const HALO = 'the legacy halo, drawn only with the debug ?halo=1 flag: off in the game and on the stage';
const SENSED = 'an input to the contrast sensor, which reads the game\'s own frame; the stage has no game background';
const STILL = 'the fox standing still (ear flicks, look-back, breathing, idle tail); every fox state on the stage runs';
const DASH = 'the fox\'s dash (stretch and streaks); no state on the stage dashes';
const MOMENT = 'a moment no state on the stage plays (braking, turning round, a slope or stream bank, the fire close by)';
const START = 'a start value the first drawn frame already replaces';
const CALL = 'the owlet\'s call; no state on the stage calls';
/** M9.985 decision 19: the old swing-and-hop gait's values, still pinned and read by the swing path, no longer drawn for the rabbit or deer. */
const GAIT_BLEND = 'the slow and fast gaits\' blend, seen only when a follower crosses the switch speed mid-state, which no studio state does (a jump holds it, decision 31)';
const PLANTED = 'the swing-and-hop gait the rabbit and deer had before M9.985; their legs now follow the planted-feet gait (followerGait), decision 19';
const ON_FOOT = 'the owlet on its own feet; on the stage it rides, huddles, cheers or is picked up, never walks or jumps alone';
const LANES = 'where the second and later followers walk; the stage draws one animal';
const UNREAD = 'no 3D code reads it';

/** Keys in the Characters modules the workspace leaves out, by prefix, each with its reason. */
export const EXCLUDED: Readonly<Record<string, string>> = {
  actorArt: 'covered key by key by the rules above; anything else under it is left out',
  'actorArt.LOOK.sensor': 'reads the game\'s own frame behind the animal; the stage has no game background',
  kit: 'the eye catchlight baked into every species\' geometry; not in S0\'s approved Characters set',
  legSolve: 'the leg solver\'s numerics (straightness, sole tie, reach, sampling), not looks (M9.985 decision 18)',
  followersView: 'draw bookkeeping (scale, visibility, push offsets), not a look',
  actorStage: 'title screen placement',
  'shake.fox.STAND_SPEED': 'the speed under which the fox counts as standing; the stage\'s shakeDry stands still, so never crosses it',
  'shake.fox.CANCEL_S': 'fades a standing shake when the player moves or jumps mid-shake; the stage never moves the fox then',
  'shake.BLEND_S': 'eases a shake out when reduced motion is switched on mid-shake; the stage sets it before a replay',
  'exit.DELAY_S': 'the stagger between animals leaving one refuge; the stage shows one animal',
  'exit.DELAY_LANES': 'the stagger between animals leaving one refuge; the stage shows one animal',
  'exit.BANK_ROWS': 'where a group lines up on the bank; the stage shows one animal',
  'exit.ROW_M': 'where a group lines up on the bank; the stage shows one animal',
  'exit.COL_M': 'where a group lines up on the bank; the stage shows one animal',
  'exit.MAX_HEADING': 'caps a group\'s fan; one animal on the stage never reaches it',
  'exit.EDGE_M': 'keeps the walk inside a run of burnt ground; the stage\'s ground is all burnt',
  'exit.FACE_M': 'the rock\'s exit; the stage plays the stream',
  'exit.END_M': 'the rock\'s exit; the stage plays the stream',
  'exit.STAND_M': 'the meadow\'s exit; the stage plays the stream',
  'exit.CAP': 'how many leavers the game draws at once per quality tier; the stage shows one animal',
  'exit.FAST_FADE_S': 'the fade when a leaver is replaced or blocked, which the stage never does',
  'exit.REACH_M': 'how far the game looks for burnt ground; the stage\'s ground is all burnt',
  'exit.AWAY_M': 'the rock\'s exit; the stage plays the stream',
  'exit.WALK_MAX_S': 'caps a walk-off lengthened by its group\'s hold; the stage shows one animal, which never waits',
  'exit.ROCK_WALK_MAX_S': 'the rock\'s exit; the stage plays the stream',
  'exit.WALK_V_MAX': 'the rock\'s exit; the stage plays the stream',
  'exit.TURN_M': 'the rock\'s exit; the stage plays the stream',
  'exit.FILE_S': 'the rock\'s exit; the stage plays the stream',
  'exit.GROUP_S': 'how long a group waits for its last animal; the stage shows one animal',
  'exit.STAGGER_S': 'the stagger between animals leaving one refuge; the stage shows one animal',
  'exit.GAP': 'how far apart a group walks off (criterion 19); the stage shows one animal',
  'exit.FAN_JITTER': 'holds a group\'s jitter under its fan step; the stage shows one animal',
  'exit.GAP_HZ': 'how finely a group\'s walks are checked for spacing; the stage shows one animal',
  'exit.glance.MAX': 'caps how many of one refuge glance back; the stage shows one animal',
  'exit.glance.RM_IN': 'the reduced-motion glance; this check plays the full motion (the Reduced motion toggle shows it)',
  'exit.glance.RM_HOLD': 'the reduced-motion glance; this check plays the full motion (the Reduced motion toggle shows it)',
  'exit.glance.RM_OUT': 'the reduced-motion glance; this check plays the full motion (the Reduced motion toggle shows it)',
  'exit.CLIMB_MAX_S': 'caps only a climb longer than the stage\'s narrow stream allows; the stage animal is out well before it',
  directorLook: 'title screen and camera timing',
  parts: 'the fox\'s draw depth and how fast fire nearness is smoothed; stage plumbing',
  followerStates: POSES,
  followerPoses: POSES,
  riderPoses: POSES,
  riders: POSES,
  actorsWater: SCENE,
  actorColors: SCENE,
  actorFxColors: SCENE,
  actorsView: SCENE,
  palette: 'world colours (ground, fire, smoke, interface); only the animal entries the 3D stage reads are placed',
  'owletIdle.swoopPose.fadeInMinValues': REDUCED,
  'owletIdle.swoopPose.fadeOut': REDUCED,
  'owletIdle.swoopPose.fadeOutMaxValues2': REDUCED,
  'owletIdle.swoopPose.px': REDUCED,
  'owletIdle.swoopPose.pz': REDUCED,
  'owletIdle.swoopPose.flap': REDUCED,
  'owletIdle.swoopPose.owlet': REDUCED,
  'actorArt.HALO': HALO,
  'actorArt.OUTLINE': HALO,
  'followerMotion.foxLook.senseW': SENSED,
  'followerMotion.rabbit.look.senseW': SENSED,
  'followerMotion.deer.look.senseW': SENSED,
  'followerMotion.owlet.look.senseW': SENSED,
  'followerMotion.deer.look.coat': SENSED,
  'followerMotion.owlet.look.coat': SENSED,
  'actorArt.LOOK.parentCoat': SENSED,
  'palette.FIXED.rabbit': SENSED,
  'actorArt.LOOK.backdrop.off': SENSED,
  'actorArt.LOOK.backdrop.outS': SENSED,
  'foxAnim.update.moving': STILL,
  'foxAnim.update.flick': STILL,
  'foxAnim.update.flick2': STILL,
  'foxAnim.update.flick3': STILL,
  'foxAnim.update.period': STILL,
  'foxAnim.update.period2': STILL,
  'foxAnim.update.periodFloorX': STILL,
  'foxAnim.update.look': STILL,
  'foxAnim.update.lookT': STILL,
  'foxAnim.update.lookT3': STILL,
  'foxAnim.update.setY': STILL,
  'foxAnim.update.sy4': STILL,
  'foxAnim.update.sySinX': STILL,
  'foxAnim.update.target7': STILL,
  'foxAnim.update.target8': STILL,
  'foxAnim.update.targetSinX2': STILL,
  'foxAnim.update.targetSinX3': STILL,
  'foxAnim.update.sx': DASH,
  'foxAnim.update.sy3': DASH,
  'foxTrailFx.update.len': DASH,
  'foxTrailFx.update.len2': DASH,
  'foxTrailFx.update.pushCH': DASH,
  'foxTrailFx.update.pushCM1': DASH,
  'foxTrailFx.update.pushCX': DASH,
  'foxTrailFx.update.pushCY3': DASH,
  'foxTrailFx.update.pushCY4': DASH,
  'foxAnim.update.brakeMinValues': MOMENT,
  'foxAnim.update.target9': MOMENT,
  'foxAnim.update.backMinValues2': MOMENT,
  'foxAnim.update.yawKRamp01Step': MOMENT,
  'foxAnim.update.pitch': MOMENT,
  'actorArt.MOTION.wade': MOMENT,
  'actorArt.LOOK.smoke.warmI': 'the warm rim in smoke and fire together; no light on the stage has both',
  'foxAnim.air.landT': START,
  'foxAnim.squashT.n': START,
  'foxAnim.stretchT.n': START,
  'owletIdle.callPose': CALL,
  'owlMotion.CALL_OPEN_S': CALL,
  'owletPose.headLimb.lower.pose.setZ': CALL,
  'owletRide.seats.back': 'the second rider\'s seat; the stage carries one animal',
  'actorArt.MOTION.cadence.owlet': ON_FOOT,
  'actorArt.MOTION.cadence.rabbit': PLANTED,
  'actorArt.MOTION.cadence.deer': PLANTED,
  'actorArt.MOTION.strideMax': PLANTED,
  'poseQuadruped.SWING': PLANTED,
  'poseQuadruped.REACH': PLANTED,
  'poseQuadruped.STEP': PLANTED,
  'deerFrame.SWING': PLANTED,
  'deerPose.legs.lower.pose.step': PLANTED,
  'deerPose.legs.lower.pose.step2': PLANTED,
  'deerPose.neck.setZ': 'the old run\'s neck bob; the planted-feet gait steadies the head instead (followerGait.deer.head), decision 19',
  'followerMotion.rabbit.hop': PLANTED,
  'followerMotion.deer.hop': PLANTED,
  'owletRide.spring.STUB_SHAKE': 'the rider\'s stubs in the fox\'s shake; no stage state shakes the fox with a rider on (M9.99 decision 41)',
  'owletRide.steady.bob': 'the old seat\'s lift against the fox\'s bob; the seat follows socket_back since P15, so the feet stay on it (decision 22)',
  'followerGait.rabbit.blendS': GAIT_BLEND,
  'followerGait.deer.blendS': GAIT_BLEND,
  'followerGait.rabbit.wade.sink': 'the rabbit swims in every stream the game has; it never wades on the bed',
  'actorArt.MOTION.air.owlet.pitch': ON_FOOT,
  'followerMotion.owlet.lane': ON_FOOT,
  'followerMotion.rabbit.lanes.1': LANES,
  'followerMotion.rabbit.lanes.2': LANES,
  'followerMotion.rabbit.lanes.3': LANES,
  'followerMotion.rabbit.lanes.4': LANES,
  'followerMotion.rabbit.lanes.5': LANES,
  'followerMotion.deer.lanes.1': LANES,
  'actorArt.MOTION.air.fox.pitch': UNREAD + '; the fox\'s airborne pitch is foxAnim\'s',
};

function longest<T>(key: string, prefixes: Iterable<[string, T]>): [string, T] | null {
  let best: [string, T] | null = null;
  for (const p of prefixes) if ((key === p[0] || key.startsWith(p[0] + '.')) && (!best || p[0].length > best[0].length)) best = p;
  return best;
}

/** Where a key shows in the Characters workspace, or null when it is left out (excluded or outside it). */
export function placementOf(key: string): Placement | null {
  const rule = longest(key, RULES.map((r): [string, Rule] => [r[0], r]));
  const ex = longest(key, Object.entries(EXCLUDED));
  if (!rule || (ex && ex[0].length > rule[0].length)) return null;
  return { animals: rule[1][1].split(' ') as Animal[], section: rule[1][2], part: rule[1][3] };
}

/** One value as the tuning panel shows it. */
export interface Tunable {
  key: string;
  label: string;
  kind: TunableEntry['kind'];
  unit?: string;
  range?: readonly [number, number];
  step?: number;
  provisional: boolean;
  tunable: boolean;
  note?: string;
  /** Live (in memory, what the stage draws). */
  value: number;
  /** On disk when the studio loaded, or after its last save. */
  savedValue: number;
  section: Section;
  part: Part;
  animals: readonly Animal[];
}

let saved: Map<string, number> | null = null;

/** The saved value of every key, read once (before any slider moves) and updated by `markSaved`. */
function savedMap(): Map<string, number> {
  if (!saved) saved = new Map(listTunables().map((e) => [e.key, e.value]));
  return saved;
}

/** Every value the animal reads, in registry order. */
export function tunables(animal: Animal): Tunable[] {
  const s = savedMap();
  const out: Tunable[] = [];
  for (const e of listTunables()) {
    if (e.group !== 'look') continue;
    const p = placementOf(e.key);
    if (!p || !p.animals.includes(animal)) continue;
    const { group: _g, ...rest } = e;
    out.push({ ...rest, savedValue: s.get(e.key) ?? e.value, ...p });
  }
  return out;
}

/** The object holding the key's leaf and the leaf's name, as `s1Contract.test.ts` walks it. */
function holderOf(key: string): [Record<string, unknown>, string] {
  const at = locate(key);
  const mod = CONFIG_MODULES.find((m) => m.module === at.module);
  if (!mod) throw new Error(`no config module ${at.module}`);
  if (at.path === '') return [mod.tables as Record<string, unknown>, at.table];
  const parts = at.path.split('.');
  const leaf = parts.pop() ?? '';
  let o = mod.tables[at.table] as Record<string, unknown>;
  for (const p of parts) o = o[p] as Record<string, unknown>;
  return [o, leaf];
}

/** The live value now. */
export function valueOf(key: string): number {
  const [h, leaf] = holderOf(key);
  return h[leaf] as number;
}

/** Writes the live config value (the in-memory write the game's own tuning uses). Does not save. */
export function setValue(key: string, v: number): void {
  if (!Number.isFinite(v)) throw new Error(`not a number for ${key}`);
  savedMap();
  const [h, leaf] = holderOf(key);
  if (typeof h[leaf] !== 'number') throw new Error(`${key} is not a number`);
  h[leaf] = v;
}

export function savedValueOf(key: string): number {
  const v = savedMap().get(key);
  if (v === undefined) throw new Error(`unknown tunable ${key}`);
  return v;
}

/** After a save, or when the files changed under the studio: these are now the values on disk. */
export function markSaved(values: Readonly<Record<string, number>>): void {
  const s = savedMap();
  for (const [k, v] of Object.entries(values)) s.set(k, v);
}

/** Every key whose live value differs from its saved one. */
export function changedKeys(): string[] {
  const out: string[] = [];
  for (const [k, v] of savedMap()) if (valueOf(k) !== v) out.push(k);
  return out;
}

/** Every key in the Characters modules with its placement or exclusion (for the coverage test). */
export function characterKeys(): { key: string; module: string; placement: Placement | null }[] {
  return listTunables()
    .filter((e) => e.group === 'look')
    .map((e) => ({ key: e.key, module: locate(e.key).module, placement: placementOf(e.key) }))
    .filter((e) => CHARACTER_MODULES.includes(e.module));
}
