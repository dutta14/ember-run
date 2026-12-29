import type { MeshBasicMaterial } from 'three';
import { ACTOR_ART } from '../../config/look/actors/shared';
import { smokeHaloAlpha } from '../shared/weather';
import { haloAlpha } from '../shared/view3d';
import { haloMaterial } from './materials';

/**
 * LEGACY HALO (`?halo=1` only; M3.6 warm-white back-face shell). Superseded by the A1 look (contour, rims and
 * backdrops). Everything halo-specific lives here, so deleting this file plus its guarded uses in actors.ts
 * (search "LegacyHalo") removes it completely. Constructed only while `?halo=1` is on.
 */
export class LegacyHalo {
  private readonly foxW: { value: number } = { value: ACTOR_ART.OUTLINE.fox[0] };
  private readonly animalW: { value: number } = { value: ACTOR_ART.OUTLINE.rabbit[0] };
  readonly fox: MeshBasicMaterial = haloMaterial(this.foxW, 'fox', ACTOR_ART.HALO.color);
  readonly animal: MeshBasicMaterial = haloMaterial(this.animalW, 'rabbit', ACTOR_ART.HALO.color);

  /** On in fire (nearness `n`) and in thick smoke. */
  setFox(n: number, smoke: number): void {
    const a = Math.max(haloAlpha(n), smokeHaloAlpha(smoke));
    this.foxW.value = ACTOR_ART.OUTLINE.fox[1] + ACTOR_ART.HALO.fox * a;
    this.fox.opacity = a;
    this.fox.visible = a > 0.002;
  }

  setAnimals(n: number, smoke: number): void {
    const a = Math.max(haloAlpha(n), smokeHaloAlpha(smoke));
    this.animalW.value = ACTOR_ART.OUTLINE.rabbit[1] + ACTOR_ART.HALO.rabbit * a;
    this.animal.opacity = a;
    this.animal.visible = a > 0.002;
  }

  dispose(): void {
    this.fox.dispose();
    this.animal.dispose();
  }
}
