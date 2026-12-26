import type { Object3D, Skeleton } from 'three';
import type { SocketName } from '../../../content/contract';
import type { QualityTier } from '../../types';
import type { FogUniforms } from '../materials';
import type { ActorLook, Ember } from '../look';

/** One drawable copy of a content entry: its own root, sockets and (skinned) skeleton (architecture §5). */
export interface ContentInstance {
  /** Conformed to game axes (faces +X, near side +Z), origin at the feet. */
  readonly root: Object3D;
  /** Looked up on this copy, never shared. */
  readonly sockets: ReadonlyMap<SocketName, Object3D>;
  /** Skinned entries only: this copy's own bones (every skinned mesh in the copy is bound to it), so instances animate independently. */
  readonly skeleton?: Skeleton;
  /** Frees this copy's own GPU state (every skeleton's bone texture); the handle's shared resources stay. */
  dispose(): void;
}

/** The `model` form: whole objects the consumer instantiates (today's fox, authored glTF; architecture §3.2). */
interface ModelContent {
  readonly form: 'model';
  readonly kind: 'authored' | 'procedural';
  readonly stats: { readonly triangles: number; readonly bones: number; readonly bytes: number };
  /** The handle's own look; every material it draws is patched on these uniforms, which its user drives per frame. */
  readonly look: ActorLook;
  instantiate(): ContentInstance;
  /** Frees the shared geometry, materials and textures; instances never free them. */
  dispose(): void;
}

/**
 * What a generator or the glTF path builds: the shared resources one handle owns, discriminated on `form`. Consumers
 * pick their path by `form`, never by `motion`. `batch` (follower parts) lands with WP-2 and `kit` (trees, props,
 * rock, scenery) with WP-3, each with its first consumer.
 */
export type ContentModel = ModelContent;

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
