import { ACTOR_ART } from '../../../config/look/actors/shared';
import { fade, lookParams, newLookParams } from './params';
import type { ActorLook, LookMood, LookParams } from './types';

/**
 * Drive one family's look from this frame's mood: rims, contour and lift follow the world grade directly;
 * the adaptive R5 layers fade (backlit 250 ms; backdrop in 300 ms, out 600 ms) so nothing ever pops.
 */
const SCRATCH = newLookParams();

/** The returned params are a shared scratch, valid until the next call. */
export function applyMood(look: ActorLook, mood: LookMood): LookParams {
  const p = lookParams(look.spec, mood, look.backdropOn, SCRATCH);
  const u = look.uniforms;
  u.uWarmCol.value.setRGB(p.warmCol[0], p.warmCol[1], p.warmCol[2]);
  u.uWarmPow.value = p.warmPow;
  u.uWarmI.value = p.warmI;
  u.uCoolCol.value.setRGB(p.coolCol[0], p.coolCol[1], p.coolCol[2]);
  u.uCoolPow.value = p.coolPow;
  u.uCoolI.value = p.coolI;
  u.uLift.value = p.lift;
  u.uSoak.value = mood.soak;
  u.uContourPx.value = p.contourPx;
  u.uContourA.value = p.contourAlpha;
  u.uContourK.value = p.contourK;
  u.uLegI.value = p.legI;
  const B = ACTOR_ART.LOOK;
  look.backlit = fade(look.backlit, p.backlit, mood.dt, B.backlit.fadeS, B.backlit.fadeS);
  u.uBacklit.value = look.backlit;
  look.backdropOn = p.backdrop > 0;
  look.backdropA = fade(look.backdropA, p.backdrop, mood.dt, B.backdrop.inS, B.backdrop.outS);
  if (look.backdropA < 0.002) look.backdropA = 0;
  look.shadowA = p.shadowA;
  look.smokeK = p.smokeK;
  return p;
}
