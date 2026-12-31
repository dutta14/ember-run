import { type Object3D, Vector3 } from 'three';
import { ACTOR_ART } from '../../../config/look/actors/shared';
import { h01, type Frame } from '../frame';
import { airborneShadow, type ActorLook } from '../look';
import type { ActorUniforms } from '../materials';
import { FOX_LOOK } from '../species/motion';
import { ACTOR_C, type ActorInput, type ActorParts } from './parts';
import { PARTS_3D } from '../../../config/look/actors/stage';
import { FOX_TRAIL_FX_3D } from '../../../config/look/actors/fox';

/** What the fox leaves in the world each frame: soak, wake and drips, the contact shadow and stage, dash streaks, and the carried ember at the snout. */
export class FoxTrail {
  private soak = 0;
  private dripClock = 0;
  private readonly v = new Vector3();
  private readonly airShadow = { scale: 1, alpha: 1 };

  constructor(
    /** The fox: its look is read each frame (an authored tier swap replaces it). */
    private readonly fox: { readonly look: ActorLook },
    private readonly uniforms: ActorUniforms,
    private readonly root: Object3D,
    private readonly snout: Object3D,
  ) {}

  /** As built: dry (P19). */
  reset(): void {
    this.soak = 0;
    this.dripClock = 0;
  }

  update(f: Frame, input: ActorInput, dt: number, parts: ActorParts, speed: number, facingSign: number): void {
    const p = input.pose;
    const S = input.scale;
    const { water, fxs, shadows, glows } = parts;
    // Soak: albedo dims and a cool fresnel, easing back over the last second.
    // A8: the full soak (albedo ×0.72, cool sheen) only while in the water, a light damp after leaving it.
    this.soak += ((p.inWater ? 1 : Math.min(FOX_TRAIL_FX_3D.update.soakMinValues, p.soakT)) - this.soak) * Math.min(1, dt * FOX_TRAIL_FX_3D.update.soakMinValues2);
    this.uniforms.uSoak.value = this.soak;
    if (p.inWater && water.span.on) water.pushWake(f, f.time, p.x + facingSign * FOX_TRAIL_FX_3D.update.pushWakeX * S, PARTS_3D.FOX_Z, facingSign, FOX_TRAIL_FX_3D.update.pushWakeLen * S, speed, dt);
    if (p.soakT > 0 && !f.flags.reducedMotion) {
      this.dripClock += dt;
      if (this.dripClock > 1 / FOX_TRAIL_FX_3D.update.n) {
        this.dripClock = 0;
        fxs.add('droplet', p.x + (h01(Math.floor(f.time * FOX_TRAIL_FX_3D.update.floorX), 3) - 0.5) * FOX_TRAIL_FX_3D.update.addX * S, p.y + FOX_TRAIL_FX_3D.update.addY * S, PARTS_3D.FOX_Z + FOX_TRAIL_FX_3D.update.addZ, 0.5, 0, 0);
      }
    }

    // R4 contact shadow: shrinks and fades with height above the ground (spec §2.3).
    const gy = f.world.terrain.heightAt(p.x);
    const air = airborneShadow(Math.max(0, p.y - gy) / S, this.airShadow);
    const SH = ACTOR_ART.LOOK.shadow;
    const len = FOX_LOOK.length * S * air.scale;
    shadows.pushC(p.x, gy + FOX_TRAIL_FX_3D.update.pushCY, PARTS_3D.FOX_Z, SH.w * len, SH.h * len, ACTOR_C.shadow, this.fox.look.shadowA * air.alpha, 0, 1, 0, 0);
    // M4.5 A1 fix: contact-zone stage, a wide feathered ellipse darkening the ground ≈ 15% under the actor (art review §3.1).
    const ST = ACTOR_ART.LOOK.stage;
    shadows.pushC(p.x, gy + FOX_TRAIL_FX_3D.update.pushCY2, PARTS_3D.FOX_Z, ST.w * S, ST.h * S, ACTOR_C.shadow, ST.a, 0, 1, 0, 0);

    // Dash streaks.
    if (p.dashing && !f.flags.reducedMotion) {
      for (let i = 0; i < 5; i++) {
        const len = (FOX_TRAIL_FX_3D.update.len + FOX_TRAIL_FX_3D.update.len2 * h01(i, 77)) * S;
        glows.pushC(p.x - facingSign * (FOX_TRAIL_FX_3D.update.pushCX * S + len / 2), p.y + (FOX_TRAIL_FX_3D.update.pushCY3 + FOX_TRAIL_FX_3D.update.pushCY4 * i) * S, PARTS_3D.FOX_Z, len, FOX_TRAIL_FX_3D.update.pushCH * S, ACTOR_C.streak, 0.5, 0, FOX_TRAIL_FX_3D.update.pushCM1, 0, i);
      }
    }

    // Carried ember at the snout tip + warm glow on the face.
    if (input.carried >= 0) {
      this.root.updateMatrixWorld(true);
      this.snout.getWorldPosition(this.v);
      fxs.carriedEmber(f, this.v, input.carried, S, f.time, this.uniforms.uEmber.value, this.uniforms.uEmberCol.value);
    }
  }
}
