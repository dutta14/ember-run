/**
 * Asset contract 2 (docs/design/asset-contract.md): the facts an asset is checked against. No three, render or sim
 * import, so the runtime manifest and the Node validator (`scripts/assets/validate.ts`) share one copy.
 */

export const CONTRACT_VERSION = 2;
/** Versions a build accepts: contract 2 only adds refuge kits, so contract-1 entries stay valid (M9.982 decision 12). */
export const CONTRACTS: readonly number[] = [1, CONTRACT_VERSION];

export const TIERS = ['high', 'medium', 'low'] as const;
/** Same strings as render's `QualityTier`, restated so this module stays a leaf. */
export type Tier = (typeof TIERS)[number];

/** Procedural generators the runtime registers (`render/three/content/generators/index.ts` is typed against this list). */
export const GENERATORS = ['fox', 'rabbit', 'deer', 'owlet', 'parent-owl', 'pine', 'fir', 'aspen', 'boulder', 'log', 'stump', 'shrub', 'tuft', 'trunk'] as const;
export type GeneratorName = (typeof GENERATORS)[number];
/** Contract v1.1: every audio entry's generator. `sfx-<SoundId>` plays the sound bank's recipe for `<SoundId>` (`audio/sounds.ts`). */
export const SOUND_GENERATOR = 'sfx';

export const SOCKETS = ['socket_mouth', 'socket_back', 'socket_head'] as const;
export type SocketName = (typeof SOCKETS)[number];

/**
 * Contract 2, refuge kits (M9.982 decisions 5, 9): a formation's pieces as named top-level nodes of one file per tier.
 * Two cores (about 5 m and 8 m tall) each carry the mouth sockets; the wings are one family, the pile's `trail_*` or
 * the knoll's `shoulder_*` and `cap_*`.
 */
export const KIT_CORES = ['core_low', 'core_tall'] as const;
export const KIT_WINGS = {
  pile: ['trail_l', 'trail_m', 'trail_s'],
  knoll: ['shoulder_l', 'shoulder_r', 'cap_l', 'cap_r'],
} as const;
export type KitFamily = keyof typeof KIT_WINGS;
export type KitPartName = (typeof KIT_CORES)[number] | (typeof KIT_WINGS)[KitFamily][number];
/** The kit's mouth sockets: empty nodes under each core, at the opening's two sides at trail level. */
export const KIT_SOCKETS = ['socket_mouth_l', 'socket_mouth_r'] as const;
export type KitSocketName = (typeof KIT_SOCKETS)[number];
/** A kit's one material name (every piece shares one material and one texture set). */
export const KIT_MATERIAL = 'rock';
/**
 * Kit tolerances (contract 2 §3, §8): each part's origin at its bottom centre (`footY`, `centreFrac` of its larger
 * horizontal extent); sockets at y = 0 ± `socketY`, their z within `socketZ` of each other, `mouthW` ± `mouthTol`
 * apart along x; `images` per file (base colour and normal map), each at the tier's texture cap.
 */
export const KIT = { footY: 0.02, centreFrac: 0.1, socketY: 0.05, socketZ: 0.1, mouthW: 4, mouthTol: 0.1, images: 2, tierSocket: 0.02 } as const;

/** [bone, parent]; the first bone is the root. `_l` / `_r` are the animal's own sides (`_l` at +X in glTF space). */
type BoneTable = readonly (readonly [name: string, parent: string | null])[];

/** Today's fox rig (`procedural/fox/body.ts` BONES) under contract names; then `tail_0 … tail_n`, n ≥ 1, each parented to the one before. */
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

/** Validated in v1; bound at runtime by `content/bindBird.ts`, first for the procedural owlet (M9.985). */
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
/** Contract 2.2 (M9.985 decision 11): bones a bird rig may have; when present each must sit under its parent. */
export const BIRD_OPTIONAL_BONES: BoneTable = [['beak_lower', 'head']];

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

function budget(triangles: Record<Tier, number>, bones: number, geoBytes: Record<Tier, number>, tex: Record<Tier, number>, images = 1): Record<Tier, Budget> {
  const at = (t: Tier): Budget => ({ triangles: triangles[t], bones, texture: tex[t], bytes: geoBytes[t] + images * tex[t] * tex[t] });
  return { high: at('high'), medium: at('medium'), low: at('low') };
}
const flat = (n: number): Record<Tier, number> => ({ high: n, medium: n, low: n });

/**
 * PROVISIONAL (decision 4): today's measured procedural numbers × 1.5 per size class (milestone README, WP-0);
 * geometry bytes × 1.5 plus one byte per texel of the tier's texture cap (decision 12). M12 finalizes them.
 * `refuge` (contract 2, M9.982 decisions 6, 13): a kit as assembled for the largest rock, provisional until the asset
 * agent's measurement; geometry bytes scale M8's measured refuge bytes per triangle, plus one byte per texel for each
 * of the kit's two images.
 */
export const BUDGETS: Readonly<Record<SizeClass, Readonly<Record<Tier, Budget>>>> = {
  'small-animal': budget(flat(1794), 35, flat(301_392), TEX),
  'large-animal': budget(flat(1065), 35, flat(76_140), TEX),
  tree: budget({ high: 2193, medium: 2193, low: 261 }, 0, { high: 157_896, medium: 157_896, low: 18_792 }, TEX),
  'prop-small': budget(flat(120), 0, flat(12_960), TEX_SMALL),
  refuge: budget({ high: 4000, medium: 2400, low: 1200 }, 0, { high: 431_773, medium: 259_064, low: 129_532 }, TEX, KIT.images),
};

/** SPDX IDs that allow public redistribution in this MIT repository (decision 13). */
export const LICENCES = ['CC0-1.0', 'CC-BY-4.0', 'MIT', 'Apache-2.0'] as const;
