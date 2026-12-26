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

/** What a generator or the glTF path builds: the shared resources one handle owns. */
export interface ContentModel {
  readonly kind: 'authored' | 'procedural';
  readonly stats: { readonly triangles: number; readonly bones: number; readonly bytes: number };
  /** The handle's own look; every material it draws is patched on these uniforms, which its user drives per frame. */
  readonly look: ActorLook;
  instantiate(): ContentInstance;
  /** Frees the shared geometry, materials and textures; instances never free them. */
  dispose(): void;
}

/** One loaded (id, tier). */
export interface ContentHandle extends ContentModel {
  readonly id: string;
  readonly tier: QualityTier;
}

/** The scene uniforms a content look is patched on (the same fog and ember the actors use). */
export interface LookContext {
  readonly fog: FogUniforms;
  readonly ember: Ember;
}
