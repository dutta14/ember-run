/**
 * Asset contract v1.1 (docs/design/asset-contract.md): the facts an asset is checked against. No three, render or sim
 * import, so the runtime manifest and the Node validator (`scripts/assets/validate.ts`) share one copy.
 */

export const CONTRACT_VERSION = 1;

export const TIERS = ['high', 'medium', 'low'] as const;
/** Same strings as render's `QualityTier`, restated so this module stays a leaf. */
export type Tier = (typeof TIERS)[number];

/** Procedural generators the runtime registers (`render/three/content/generators/index.ts` is typed against this list). */
export const GENERATORS = ['fox', 'rabbit', 'deer', 'owlet', 'parent-owl', 'pine', 'fir', 'aspen', 'boulder', 'log', 'stump', 'refuge-rock', 'shrub', 'tuft', 'trunk'] as const;
export type GeneratorName = (typeof GENERATORS)[number];
/** Contract v1.1: every audio entry's generator. `sfx-<SoundId>` plays the sound bank's recipe for `<SoundId>` (`audio/sounds.ts`). */
export const SOUND_GENERATOR = 'sfx';

export const SOCKETS = ['socket_mouth', 'socket_back', 'socket_head'] as const;
export type SocketName = (typeof SOCKETS)[number];

/** [bone, parent]; the first bone is the root. `_l` / `_r` are the animal's own sides (`_l` at +X in glTF space). */
type BoneTable = readonly (readonly [name: string, parent: string | null])[];

/** Today's fox rig (`species/fox.ts` BONES) under contract names; then `tail_0 … tail_n`, n ≥ 1, each parented to the one before. */
export const QUADRUPED_BONES: BoneTable = [
  ['body', null],
  ['hind', 'body'],
  ['head', 'body'],
  ['ear_r', 'head'],
  ['ear_l', 'head'],
  ['fore_upper_r', 'body'],
  ['fore_upper_l', 'body'],
  ['hind_upper_r', 'hind'],
  ['hind_upper_l', 'hind'],
  ['fore_lower_r', 'fore_upper_r'],
  ['fore_lower_l', 'fore_upper_l'],
  ['hind_lower_r', 'hind_upper_r'],
  ['hind_lower_l', 'hind_upper_l'],
  ['tail_0', 'hind'],
];
/** Fewest tail bones a quadruped rig may have (`tail_0`, `tail_1`). */
export const QUADRUPED_MIN_TAIL = 2;

/** Validated in v1; its runtime binding comes with its first consumer, the owlet (M16 A2, decision 3). */
export const BIRD_BONES: BoneTable = [
  ['body', null],
  ['head', 'body'],
  ['wing_upper_r', 'body'],
  ['wing_upper_l', 'body'],
  ['wing_lower_r', 'wing_upper_r'],
  ['wing_lower_l', 'wing_upper_l'],
  ['leg_r', 'body'],
  ['leg_l', 'body'],
  ['tail', 'body'],
];

/** `parts` motion (decision 2): `body`, then `limb_<group>_<i>` with an optional `limb_<group>_<i>_lower` child; node origins are the pivots. */
export const PART_NAME = /^(body|limb_[a-z]+_\d+(_lower)?)$/;

/** Contract v1.1: an authored tree's material names; the tree conform reads its trunk and crown from them. */
export const TREE_MATERIALS = ['trunk', 'foliage'] as const;

/** Rest rotations must be identity within this, per quaternion component; v1 does not retarget. */
export const REST_EPS = 1e-4;
/** Contract §3: feet within `footY` m of y = 0, centre within `centreFrac` of the horizontal extent, height within `heightFrac` of `heightM`. */
export const SPACE = { footY: 0.02, centreFrac: 0.1, heightFrac: 0.15 } as const;

export const SIZE_CLASSES = ['small-animal', 'large-animal', 'tree', 'prop-small', 'refuge'] as const;
export type SizeClass = (typeof SIZE_CLASSES)[number];

export interface Budget {
  readonly triangles: number;
  readonly bones: number;
  /** Largest texture side in px (power of two). */
  readonly texture: number;
  /** Whole `.glb` file. */
  readonly bytes: number;
}

/** Texture caps per tier (decision 12); `prop-small` is one step lower. */
const TEX = { high: 1024, medium: 512, low: 256 } as const;
const TEX_SMALL = { high: 512, medium: 256, low: 128 } as const;

function budget(triangles: Record<Tier, number>, bones: number, geoBytes: Record<Tier, number>, tex: Record<Tier, number>): Record<Tier, Budget> {
  const at = (t: Tier): Budget => ({ triangles: triangles[t], bones, texture: tex[t], bytes: geoBytes[t] + tex[t] * tex[t] });
  return { high: at('high'), medium: at('medium'), low: at('low') };
}
const flat = (n: number): Record<Tier, number> => ({ high: n, medium: n, low: n });

/**
 * PROVISIONAL (decision 4): today's measured procedural numbers × 1.5 per size class (milestone README, WP-0);
 * geometry bytes × 1.5 plus one byte per texel of the tier's texture cap (decision 12). M12 finalizes them.
 */
export const BUDGETS: Readonly<Record<SizeClass, Readonly<Record<Tier, Budget>>>> = {
  'small-animal': budget(flat(1794), 35, flat(301_392), TEX),
  'large-animal': budget(flat(1065), 35, flat(76_140), TEX),
  tree: budget({ high: 2193, medium: 2193, low: 261 }, 0, { high: 157_896, medium: 157_896, low: 18_792 }, TEX),
  'prop-small': budget(flat(120), 0, flat(12_960), TEX_SMALL),
  refuge: budget(flat(950), 0, flat(102_546), TEX),
};

/** SPDX IDs that allow public redistribution in this MIT repository (decision 13). */
export const LICENCES = ['CC0-1.0', 'CC-BY-4.0', 'MIT', 'Apache-2.0'] as const;
