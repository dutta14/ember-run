import { CONFIG_MODULES, listTunables, locate, type TunableEntry } from '../config/registry';

export { listTunables, locate };
export type { TunableEntry };

/**
 * The Characters workspace's view of the registry (S1 architecture §4): which look values each S1 animal reads,
 * grouped by section and body part, with the live write the studio's sliders use and the value saved on disk.
 */

export type Animal = 'fox' | 'rabbit' | 'deer' | 'owlet';
export type Section = 'pose' | 'movement' | 'colour' | 'effects' | 'other';
export type Part = 'head' | 'ears' | 'neck' | 'body' | 'legs' | 'tail' | 'wings' | 'wholeAnimal' | 'parentOwl';

export const ANIMALS: readonly Animal[] = ['fox', 'rabbit', 'deer', 'owlet'];
export const SECTIONS: readonly Section[] = ['pose', 'movement', 'colour', 'effects', 'other'];
export const PARTS: readonly Part[] = ['wholeAnimal', 'head', 'ears', 'neck', 'body', 'wings', 'legs', 'tail', 'parentOwl'];

export interface Placement {
  readonly animals: readonly Animal[];
  readonly section: Section;
  readonly part: Part;
}

/** The config modules the Characters workspace draws from; every look key in them is placed or excluded with a reason. */
export const CHARACTER_MODULES: readonly string[] = ['look/actors/deer', 'look/actors/fox', 'look/actors/kit', 'look/actors/motion', 'look/actors/owlet', 'look/actors/rabbit', 'look/actors/rig', 'look/actors/shared', 'look/actors/stage', 'look/palette'];

type Rule = readonly [prefix: string, animals: string, section: Section, part: Part];

const ALL = 'fox rabbit deer owlet';

/**
 * Placement by key prefix; the longest matching prefix wins. Built from S0's approved registry sample (decision 10,
 * copy.md §4), plus the actor look values every animal shares (S0 decision 18: shown under each animal).
 */
export const RULES: readonly Rule[] = [
  ['deerLook', 'deer', 'pose', 'legs'],
  ['deerLook.coat', 'deer', 'colour', 'body'],
  ['deerFrame', 'deer', 'pose', 'neck'],
  ['deerFrame.FORE_Y', 'deer', 'pose', 'legs'],
  ['deerFrame.SWING', 'deer', 'movement', 'legs'],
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
  ['foxAnim.update.pitch', 'fox', 'movement', 'wholeAnimal'],
  ['foxAnim.update.lookT', 'fox', 'movement', 'head'],
  ['foxAnim.update.lookT3', 'fox', 'movement', 'head'],
  ['foxAnim.update.look', 'fox', 'movement', 'head'],
  ['foxAnim.update.droop', 'fox', 'movement', 'wholeAnimal'],
  ['foxAnim.update.back', 'fox', 'movement', 'body'],
  ['foxAnim.update.back2', 'fox', 'movement', 'body'],
  ['foxAnim.update.backMinValues2', 'fox', 'movement', 'body'],
  ['foxAnim.update.period', 'fox', 'movement', 'wholeAnimal'],
  ['foxAnim.update.period2', 'fox', 'movement', 'wholeAnimal'],
  ['foxAnim.update.periodFloorX', 'fox', 'movement', 'wholeAnimal'],
  ['foxAnim.update.flick', 'fox', 'movement', 'wholeAnimal'],
  ['foxAnim.update.flick2', 'fox', 'movement', 'wholeAnimal'],
  ['foxAnim.update.flick3', 'fox', 'movement', 'wholeAnimal'],
  ['foxTrailFx', 'fox', 'effects', 'wholeAnimal'],
  ['followerMotion', 'rabbit', 'movement', 'wholeAnimal'],
  ['followerMotion.owlet', 'owlet', 'movement', 'wholeAnimal'],
  ['followerMotion.owlet.top', 'owlet', 'other', 'wholeAnimal'],
  ['followerMotion.owlet.foldDrop', 'owlet', 'pose', 'body'],
  ['followerMotion.owlet.look', 'owlet', 'movement', 'head'],
  ['followerMotion.owlet.look.coat', 'owlet', 'colour', 'body'],
  ['followerMotion.owlet.scaleDivisor', 'owlet', 'other', 'wholeAnimal'],
  ['followerMotion.rabbit.scale', 'rabbit', 'pose', 'wholeAnimal'],
  ['followerMotion.rabbit.top', 'rabbit', 'other', 'wholeAnimal'],
  ['followerMotion.rabbit.foldDrop', 'rabbit', 'pose', 'body'],
  ['followerMotion.rabbit.look', 'rabbit', 'movement', 'head'],
  ['followerMotion.deer', 'deer', 'movement', 'wholeAnimal'],
  ['followerMotion.deer.foldDrop', 'deer', 'pose', 'body'],
  ['followerMotion.deer.look', 'deer', 'movement', 'head'],
  ['followerMotion.deer.look.coat', 'deer', 'colour', 'body'],
  ['followerMotion.deer.scaleDivisor', 'deer', 'other', 'wholeAnimal'],
  ['followerMotion.deer.topAboveHead', 'deer', 'other', 'head'],
  ['followerMotion.parentOwl', 'owlet', 'other', 'parentOwl'],
  ['followerMotion.parentOwl.look', 'owlet', 'movement', 'parentOwl'],
  ['followerMotion.foxLook', 'fox', 'movement', 'head'],
  ['owletIdle', 'owlet', 'movement', 'head'],
  ['owletIdle.swoopFlap', 'owlet', 'movement', 'parentOwl'],
  ['owletIdle.swoopPose', 'owlet', 'movement', 'parentOwl'],
  ['owlMotion', 'owlet', 'other', 'parentOwl'],
  ['owlMotion.CALL_OPEN_S', 'owlet', 'movement', 'parentOwl'],
  ['owlMotion.PICK_S', 'owlet', 'movement', 'parentOwl'],
  ['owlMotion.BEAT_S', 'owlet', 'movement', 'parentOwl'],
  ['owlMotion.HOLD_EASE_S', 'owlet', 'movement', 'parentOwl'],
  ['owletLook', 'owlet', 'pose', 'head'],
  ['owletLook.NECK', 'owlet', 'pose', 'neck'],
  ['owletLook.ARM', 'owlet', 'pose', 'wings'],
  ['owletColors', 'owlet', 'colour', 'head'],
  ['owletColors.belly', 'owlet', 'colour', 'body'],
  ['owletColors.buff', 'owlet', 'colour', 'body'],
  ['owletColors.bar', 'owlet', 'colour', 'body'],
  ['owletColors.feet', 'owlet', 'colour', 'legs'],
  ['owletColors.backBar', 'owlet', 'colour', 'body'],
  ['owletColors.under', 'owlet', 'colour', 'body'],
  ['owletRide', 'owlet', 'pose', 'wholeAnimal'],
  ['owletRide.seats.back', 'owlet', 'pose', 'body'],
  ['owletRide.seats.back.scaleBy', 'owlet', 'other', 'body'],
  ['owletRide.steady', 'owlet', 'movement', 'wholeAnimal'],
  ['owletRide.steady.head', 'owlet', 'movement', 'head'],
  ['owletRide.steady.body', 'owlet', 'movement', 'body'],
  ['owletPose', 'owlet', 'pose', 'head'],
  ['owletPose.wings', 'owlet', 'pose', 'wings'],
  ['rabbitColors', 'rabbit', 'colour', 'head'],
  ['rabbitColors.back', 'rabbit', 'colour', 'body'],
  ['rabbitColors.flank', 'rabbit', 'colour', 'body'],
  ['rabbitColors.cream', 'rabbit', 'colour', 'body'],
  ['rabbitColors.earIn', 'rabbit', 'colour', 'ears'],
  ['rabbitColors.scut', 'rabbit', 'colour', 'tail'],
  ['rabbitColors.foot', 'rabbit', 'colour', 'legs'],
  ['rabbitPose', 'rabbit', 'pose', 'ears'],
  ['rabbitPose.ears.runLayBackDeg', 'rabbit', 'movement', 'ears'],
  ['poseQuadruped', 'fox rabbit deer', 'pose', 'legs'],
  ['poseQuadruped.SWING', 'fox rabbit deer', 'movement', 'legs'],
  ['poseQuadruped.REACH', 'fox rabbit deer', 'movement', 'legs'],
  ['actorArt.OUTLINE', 'fox', 'effects', 'wholeAnimal'],
  ['actorArt.OUTLINE.rabbit', 'rabbit', 'effects', 'wholeAnimal'],
  ['actorArt.HALO', 'fox rabbit', 'effects', 'wholeAnimal'],
  ['actorArt.HALO.color', 'fox rabbit', 'colour', 'wholeAnimal'],
  ['actorArt.HALO.fox', 'fox', 'effects', 'wholeAnimal'],
  ['actorArt.HALO.rabbit', 'rabbit', 'effects', 'wholeAnimal'],
  ['actorArt.LOOK.contour', 'fox', 'effects', 'wholeAnimal'],
  ['actorArt.LOOK.lift', 'fox', 'effects', 'wholeAnimal'],
  ['actorArt.LOOK.liftBy', 'fox', 'effects', 'wholeAnimal'],
  ['actorArt.LOOK.liftBy.rabbit', 'rabbit', 'effects', 'wholeAnimal'],
  ['actorArt.LOOK.liftBy.deer', 'deer', 'effects', 'wholeAnimal'],
  ['actorArt.LOOK.liftBy.owlet', 'owlet', 'effects', 'wholeAnimal'],
  ['actorArt.LOOK.parentCoat', 'owlet', 'colour', 'parentOwl'],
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
  ['actorArt.OWL_WING', 'owlet', 'pose', 'parentOwl'],
  ['actorArt.OWL_WING.edge', 'owlet', 'colour', 'parentOwl'],
  ['actorArt.OWL_WING.primary', 'owlet', 'colour', 'parentOwl'],
  ['actorArt.OWL_WING.tip', 'owlet', 'colour', 'parentOwl'],
  ['actorArt.MOTION', 'fox', 'movement', 'wholeAnimal'],
  ['actorArt.MOTION.fox', 'fox', 'movement', 'legs'],
  ['actorArt.MOTION.fox.hz0', 'fox', 'movement', 'wholeAnimal'],
  ['actorArt.MOTION.fox.perV', 'fox', 'movement', 'wholeAnimal'],
  ['actorArt.MOTION.fox.hzMax', 'fox', 'movement', 'wholeAnimal'],
  ['actorArt.MOTION.fox.suspension', 'fox', 'movement', 'wholeAnimal'],
  ['actorArt.MOTION.fox.suspensionU', 'fox', 'movement', 'wholeAnimal'],
  ['actorArt.MOTION.fox.crouchMax', 'fox', 'movement', 'wholeAnimal'],
  ['actorArt.MOTION.fox.galH2', 'fox', 'movement', 'wholeAnimal'],
  ['actorArt.MOTION.fox.galH1', 'fox', 'movement', 'wholeAnimal'],
  ['actorArt.MOTION.fox.nod', 'fox', 'movement', 'wholeAnimal'],
  ['actorArt.MOTION.fox.nodU', 'fox', 'movement', 'wholeAnimal'],
  ['actorArt.MOTION.fox.flex', 'fox', 'movement', 'wholeAnimal'],
  ['actorArt.MOTION.fox.flexU', 'fox', 'movement', 'wholeAnimal'],
  ['actorArt.MOTION.fox.kneeFlip', 'fox', 'movement', 'head'],
  ['actorArt.MOTION.cadence', 'rabbit', 'movement', 'legs'],
  ['actorArt.MOTION.cadence.deer', 'deer', 'movement', 'legs'],
  ['actorArt.MOTION.cadence.owlet', 'owlet', 'movement', 'legs'],
  ['actorArt.MOTION.strideMax', 'fox', 'movement', 'legs'],
  ['actorArt.MOTION.air', 'fox', 'movement', 'legs'],
  ['actorArt.MOTION.air.blendS', 'fox', 'movement', 'wholeAnimal'],
  ['actorArt.MOTION.air.airH', 'fox', 'movement', 'wholeAnimal'],
  ['actorArt.MOTION.air.vRef', 'fox', 'movement', 'wholeAnimal'],
  ['actorArt.MOTION.air.jumpTau', 'fox', 'movement', 'wholeAnimal'],
  ['actorArt.MOTION.air.earBack', 'fox', 'movement', 'ears'],
  ['actorArt.MOTION.air.landDip', 'fox', 'movement', 'wholeAnimal'],
  ['actorArt.MOTION.air.fox.pitch', 'fox', 'movement', 'wholeAnimal'],
  ['actorArt.MOTION.air.deer', 'deer', 'movement', 'legs'],
  ['actorArt.MOTION.air.deer.pitch', 'deer', 'movement', 'wholeAnimal'],
  ['actorArt.MOTION.air.rabbit', 'rabbit', 'movement', 'wholeAnimal'],
  ['actorArt.MOTION.air.owlet', 'owlet', 'movement', 'wholeAnimal'],
  ['palette.FIXED.fox', 'fox', 'colour', 'wholeAnimal'],
  ['palette.FIXED.foxCream', 'fox deer', 'colour', 'body'],
  ['palette.FIXED.rabbit', 'rabbit', 'colour', 'wholeAnimal'],
  ['palette.FIXED.rabbitBelly', 'rabbit', 'colour', 'body'],
  // Its only 3D read is the wake and recruit ring colour (actorsFx.ts), not the tail: shown where a wake is drawn (S1 decision 32).
  ['palette.FIXED.rabbitTail', 'fox rabbit owlet', 'effects', 'wholeAnimal'],
  ['palette.FIXED.owlBack', 'owlet', 'colour', 'body'],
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
  ['actorArt.LOOK.soak.cool', ALL, 'colour', 'wholeAnimal'],
  ['actorArt.LOOK.ember', ALL, 'effects', 'wholeAnimal'],
  ['actorArt.LOOK.liftMax', ALL, 'effects', 'wholeAnimal'],
  ['actorArt.LOOK.fireBgL', ALL, 'effects', 'wholeAnimal'],
];

const SCENE = 'drawn by the scene around the animal (water, splashes, rings), not the animal itself';
const POSES = 'per-state pose and timing tables the game derives from its sim states; not in S0\'s approved Characters set';

const TWO_D = 'read only by the 2D renderer; the stage would show no change';

/** Keys in the Characters modules the workspace leaves out, by prefix, each with its reason. */
export const EXCLUDED: Readonly<Record<string, string>> = {
  actorArt: 'covered key by key by the rules above; anything else under it is left out',
  'actorArt.LOOK.sensor': 'reads the game\'s own frame behind the animal; the stage has no game background',
  kit: 'the eye catchlight baked into every species\' geometry; not in S0\'s approved Characters set',
  followersView: 'draw bookkeeping (scale, visibility, push offsets), not a look',
  actorStage: 'title screen placement',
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
  'palette.FIXED.foxDark': TWO_D,
  'palette.FIXED.foxTailTip': TWO_D,
  'palette.FIXED.rabbitEar': TWO_D,
  'palette.FIXED.deerCoat': TWO_D,
};

function longest<T>(key: string, prefixes: Iterable<[string, T]>): [string, T] | null {
  let best: [string, T] | null = null;
  for (const p of prefixes) if ((key === p[0] || key.startsWith(p[0] + '.')) && (!best || p[0].length > best[0].length)) best = p;
  return best;
}

/** Where a key shows in the Characters workspace, or null when it is left out (excluded, 2D-only or outside it). */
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
