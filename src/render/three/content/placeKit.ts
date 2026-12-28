import { BufferAttribute, Group, Mesh, type BufferGeometry } from 'three';
import { TREE_ART } from '../../../config/look/trees';
import { createActorLook, type ActorLook } from '../look';
import { lin } from '../species/kit';
import { kitGeometry, type HandleOf } from './kit';
import type { ContentInstance, LookContext } from './types';
import { MATERIALS_3D } from '../../../config/look/three/scene';

/** A kit's preview colours by `aPart.x` (0 trunk, 1 foliage): the pine's bark plate and crown base. */
const TRUNK = lin(TREE_ART.TREE.pine.plate);
const CROWN = lin(TREE_ART.TREE.pine.base);

/** One installed kit's preview: a look on the scene's fog and ember (the authored models' path), and its LOD0 copies. */
export interface KitPreview {
  readonly look: ActorLook;
  /** A copy: a group at the feet holding a mesh of piece 0 scaled from unit height to `heightM`; no rig, no sockets. */
  copy(): ContentInstance;
  /** Frees the look and the preview geometry (the handle's pieces stay). */
  dispose(): void;
}

/** Vertex colours from `aPart` on the view's own geometry over piece 0 (trunk vs crown), so the lit look shades it. */
function coloured(kit: HandleOf<'kit'>): BufferGeometry {
  const g = kitGeometry(kit, 0);
  const part = g.getAttribute('aPart');
  const n = g.getAttribute('position').count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) (part && part.getX(i) > 0.5 ? CROWN : TRUNK).toArray(col, i * 3);
  return g.setAttribute('color', new BufferAttribute(col, 3));
}

/**
 * `?asset=<kit id>` (M9 decision 60): copies of a kit's first piece (LOD0) lit like an authored model (fog, mood,
 * ember rim), so a tree previews on the turntable and the calm/fire probe.
 */
export function kitPreview(kit: HandleOf<'kit'>, ctx: LookContext, heightM: number): KitPreview {
  const look = createActorLook(ctx.fog, { ...MATERIALS_3D.DEFAULT_LOOK_SPEC, contour: 'large', coat: TREE_ART.TREE.pine.base, length: heightM }, ctx.ember, 'kit', false);
  const geometry = coloured(kit);
  return {
    look,
    copy() {
      const root = new Group();
      const mesh = new Mesh(geometry, look.lit);
      mesh.scale.setScalar(heightM);
      root.add(mesh);
      return { root, bone: () => undefined, socket: () => undefined, dispose: () => undefined };
    },
    dispose() {
      look.dispose();
      geometry.dispose();
    },
  };
}
