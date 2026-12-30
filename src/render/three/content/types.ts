import type { Bone, BufferGeometry, Object3D, Skeleton } from 'three';
import type { SocketName } from '../../../content/contract';
import type { RefugeDefOf } from '../../../sim/terrain';
import type { QualityTier } from '../../types';
import type { FogUniforms } from '../materials';
import type { ActorLook, Ember } from '../look';
import type { FollowerGeometry } from '../species/types';
import type { KitShapes } from '../refugeKinds/rockKit';

/**
 * One drawable copy of a content entry: its own root and (skinned) skeleton (architecture §5). Bones and sockets are
 * lookups, not scene nodes the copy must carry: a procedural rig keeps its bones unnamed and makes a socket only when
 * asked, so the gameplay fox's scene graph is the one it always drew (M9 decision 20).
 */
export interface ContentInstance {
  /** Conformed to game axes (faces +X, near side +Z), origin at the feet. */
  readonly root: Object3D;
  /** Skinned entries only: this copy's own bones (every skinned mesh in the copy is bound to it), so instances animate independently. */
  readonly skeleton?: Skeleton;
  /** This copy's bone with contract name `name` (`body`, `fore_upper_r`, `tail_3`…), or undefined when the rig lacks it. */
  bone(name: string): Bone | undefined;
  /** This copy's socket: made and parented on the first call (procedural) or found by name (authored), then the same node; undefined when an authored file lacks it. */
  socket(name: SocketName): Object3D | undefined;
  /** Frees this copy's own GPU state (every skeleton's bone texture); the handle's shared resources stay. */
  dispose(): void;
}

/**
 * A rock refuge's placement (M9.98): its def, the tier's detail (procedural content is built per tier), the trail
 * height at x and the actors' base scale (the procedural rock's height follows it, decision 66).
 */
export interface RockPlacement {
  readonly def: RefugeDefOf<'rock'>;
  readonly detail: QualityTier;
  readonly actorBase: number;
  footAt(x: number): number;
}

/** The `model` form: whole objects the consumer instantiates (today's fox, authored glTF; architecture §3.2). */
export interface ModelContent {
  readonly form: 'model';
  readonly kind: 'authored' | 'procedural';
  readonly stats: { readonly triangles: number; readonly bones: number; readonly bytes: number };
  /** The handle's own look; every material it draws is patched on these uniforms, which its user drives per frame. */
  readonly look: ActorLook;
  /**
   * A new copy with its own root, placed by the consumer. With `slot`, a procedural rig is built into `slot`
   * itself (its root, so the fox keeps the node and allocation order it always had; decision 20), an authored copy's
   * root is added to `slot`. `placement` is the refuge a per-placement shape is built for: the procedural rock builds
   * that refuge's outcrop into its `Mesh` slot at the placement's tier detail, its foot on the drawn ground; an
   * authored copy ignores it (its consumer fits it, `rockFit`).
   */
  instantiate(slot?: Object3D, placement?: RockPlacement): ContentInstance;
  /** A refuge rock kit (contract 2, M9.982): builds a placement's rock from the kit's parts. */
  readonly rockKit?: RockKitPlacer;
  /** Frees the shared geometry, materials and textures; instances never free them. */
  dispose(): void;
}

/**
 * A refuge rock kit's builder (M9.982 architecture §3): `place` assembles the refuge's rock from the kit's parts into
 * `slot` (pieces sharing the kit's geometry and material, plus the code-owned dressing), or returns null when the kit
 * can't build that rock (the consumer draws the procedural one).
 */
export interface RockKitPlacer {
  /** The kit's parts as measured from the file (bounds, mouth sockets, triangles). */
  readonly shapes: KitShapes;
  place(slot: Object3D, placement: RockPlacement): RockKitInstance | null;
}

/** A rock assembled from a kit: a copy whose mouth sockets landed at world x `mouth` (`socket_mouth_l`, `_r`). */
export interface RockKitInstance extends ContentInstance {
  readonly mouth: readonly [number, number];
}

/** The `batch` form: follower geometry only (body and limb shapes) for `SpeciesInstances`; motion is `FollowerMotionSpec`. */
interface BatchContent {
  readonly form: 'batch';
  readonly kind: 'procedural';
  readonly stats: { readonly triangles: number; readonly bones: number; readonly bytes: number };
  readonly parts: FollowerGeometry;
  /** Frees the shared geometry. */
  dispose(): void;
}

/**
 * The `kit` form: geometry an instanced view draws with its own materials, burn colouring and wind (trees, props,
 * scenery; architecture §3.2). `pieces` are a tree's three distance LODs, the boulder's three variants, or one piece.
 * A view shares their attributes in geometry of its own and never changes them.
 */
export interface KitContent {
  readonly form: 'kit';
  readonly kind: 'authored' | 'procedural';
  readonly stats: { readonly triangles: number; readonly bones: number; readonly bytes: number };
  readonly pieces: readonly BufferGeometry[];
  /** Frees the pieces. */
  dispose(): void;
}

/** What a generator or the glTF path builds: the shared resources one handle owns, discriminated on `form`. Consumers pick their path by `form`, never by `motion`. */
export type ContentModel = ModelContent | BatchContent | KitContent;

/** One loaded (id, tier). */
export type ContentHandle = ContentModel & {
  readonly id: string;
  readonly tier: QualityTier;
};

/** The scene uniforms a content look is patched on (the same fog and ember the actors use). */
export interface LookContext {
  readonly fog: FogUniforms;
  readonly ember: Ember;
}
