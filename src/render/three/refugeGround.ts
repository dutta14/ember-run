import { type BufferGeometry, DoubleSide, Group, Mesh, type MeshLambertMaterial } from 'three';
import type { RefugeDef } from '../../sim/terrain';
import { emissiveLambert, type FogUniforms } from './materials';
import { viewOf } from './refugeKinds';

/** Build ahead / drop behind the camera window (m), like the light columns. */
const AHEAD = 160;
const BEHIND = 60;

/**
 * Per-kind solid ground dressing (the rock outcrop): each kind's `RefugeView.ground` geometry,
 * built once per refuge when it comes into view and dropped when far behind. Kind-agnostic.
 */
export class RefugeGround {
  readonly group = new Group();
  private readonly mat: MeshLambertMaterial;
  private readonly meshes = new Map<number, Mesh<BufferGeometry, MeshLambertMaterial>>();

  constructor(fog: FogUniforms) {
    this.mat = emissiveLambert(fog, { vertexColors: true, side: DoubleSide }, 'plain');
    this.group.name = 'refuge-ground';
  }

  update(defs: Iterable<RefugeDef>, left: number, right: number): void {
    const keep = new Set<number>();
    for (const d of defs) {
      if (d.x1 < left - BEHIND || d.x0 > right + AHEAD) continue;
      keep.add(d.id);
      if (this.meshes.has(d.id)) continue;
      const geo = viewOf(d).ground?.(d);
      if (!geo) continue;
      const m = new Mesh(geo, this.mat);
      m.castShadow = true;
      m.receiveShadow = true;
      this.meshes.set(d.id, m);
      this.group.add(m);
    }
    for (const [id, m] of this.meshes) {
      if (keep.has(id)) continue;
      this.group.remove(m);
      m.geometry.dispose();
      this.meshes.delete(id);
    }
  }

  reset(): void {
    this.update([], 0, 0);
  }

  dispose(): void {
    this.reset();
    this.mat.dispose();
  }
}
