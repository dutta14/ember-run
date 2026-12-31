import type { BufferGeometry, InstancedMesh, Mesh, MeshLambertMaterial, ShaderMaterial } from 'three';
import type { Frame } from '../frame';
import type { FogUniforms } from '../materials';
import { GroundView } from './ground';
import { Understorey, type UnderstoreyKits } from './understorey';
import { StreamWater, type WaterUniforms } from './water';

export { floorOffset, floorY, GRID_COLS, meander, type BaseHeightSource, type HeightSource } from './shared';
export { SURF_ASH, SURF_BANK, SURF_BURN, SURF_GRASS, writeSurf, type SurfKind } from './ground';
export { bankWeight, easeBank, waterDepthK } from './water';

/**
 * The 3D floor: the ground grid (`ground.ts`), the stream ribbons (`water.ts`, one draw call for every
 * visible stream) and the shrubs and grass tufts (`understorey.ts`).
 */
export class TerrainView {
  private readonly groundView: GroundView;
  private readonly streamWater: StreamWater;
  private readonly understorey: Understorey;

  constructor(fog: FogUniforms, understorey: UnderstoreyKits) {
    this.groundView = new GroundView(fog);
    this.streamWater = new StreamWater(fog);
    this.understorey = new Understorey(fog, understorey);
  }

  get ground(): Mesh<BufferGeometry, MeshLambertMaterial> {
    return this.groundView.mesh;
  }

  get water(): Mesh<BufferGeometry, ShaderMaterial> {
    return this.streamWater.mesh;
  }

  get waterU(): WaterUniforms {
    return this.streamWater.uniforms;
  }

  /** Streams drawn this frame. */
  get waterCount(): number {
    return this.streamWater.count;
  }

  get shrubs(): InstancedMesh {
    return this.understorey.shrubs;
  }

  get tufts(): InstancedMesh {
    return this.understorey.tufts;
  }

  update(f: Frame): void {
    this.groundView.update(f);
    this.streamWater.update(f);
    this.understorey.update(f);
  }

  dispose(): void {
    this.groundView.dispose();
    this.streamWater.dispose();
    this.understorey.dispose();
  }
}
