import { BackSide, type Material, MeshBasicMaterial, MeshLambertMaterial, MeshStandardMaterial } from 'three';
import { patchContour, patchLit, type ActorLook } from '../look';
import type { LookContext } from './types';

/** One authored material in the game's look: the lit body and (when the look has a line) its contour. */
interface Adapted {
  readonly lit: MeshLambertMaterial;
  readonly contour: MeshBasicMaterial | null;
}

const KEY = 'content';

/**
 * K11 (architecture §5): authored glTF PBR → the game's Lambert actor look. Base colour = texture × factor × vertex
 * colour, plus the optional normal map; metallic, roughness and emissive are ignored. Both materials carry the actor
 * patches on the handle's look, so fog, rims, lift, soak, ember and the screen-px contour follow the mood like a
 * procedural actor. Cached per source material (and vertex-colour use): meshes and instances share one pair.
 */
export class MaterialAdapter {
  private readonly cache = new Map<Material, (Adapted | undefined)[]>();

  constructor(
    private readonly ctx: LookContext,
    private readonly look: ActorLook,
  ) {}

  adapt(src: Material, vertexColors: boolean): Adapted {
    const row = this.cache.get(src) ?? [];
    this.cache.set(src, row);
    const slot = vertexColors ? 1 : 0;
    const hit = row[slot];
    if (hit) return hit;
    const pbr = src instanceof MeshStandardMaterial ? src : null;
    const color = pbr?.color;
    const map = pbr?.map ?? null;
    const lit = new MeshLambertMaterial({ map, vertexColors, normalMap: pbr?.normalMap ?? null, side: src.side });
    if (color) lit.color.copy(color);
    if (pbr) lit.normalScale.copy(pbr.normalScale);
    patchLit(lit, this.ctx.fog, this.look.uniforms, this.ctx.ember, KEY);
    let contour: MeshBasicMaterial | null = null;
    if (this.look.contour) {
      contour = new MeshBasicMaterial({ map, vertexColors, side: BackSide, fog: false });
      if (color) contour.color.copy(color);
      patchContour(contour, this.look.uniforms, KEY);
    }
    const out = { lit, contour };
    row[slot] = out;
    return out;
  }

  /** Frees every adapted material (not the source textures; the handle frees those). */
  dispose(): void {
    for (const row of this.cache.values())
      for (const a of row) {
        a?.lit.dispose();
        a?.contour?.dispose();
      }
    this.cache.clear();
  }
}
