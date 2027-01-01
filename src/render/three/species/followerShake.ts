import { SHAKE_3D } from '../../../config/look/actors/shake';
import type { Species } from '../../../sim/species';
import { smoothstep } from '../colorMath';
import { DEG } from './kit';

/**
 * A follower's shake-dry channels (rad), added on top of its standing pose (M9.99 design-spec §2): rolls about the
 * animal's long axis per bone, the head's and tail's pitch, and each ear's roll and the ears' pitch. Legs are never
 * written; the pose layer counter-rolls the upper legs so the feet stay planted. `crouch` is not a roll: the body's
 * drop as a share of its leg length (the rabbit's set, design §2.1), which the leg solve takes up so the feet stay put.
 */
export interface ShakeRolls {
  body: number;
  hind: number;
  head: number;
  tail: number;
  headPitch: number;
  tailPitch: number;
  earPitch: number;
  earR: number;
  earL: number;
  crouch: number;
}

export const restShake = (): ShakeRolls => ({ body: 0, hind: 0, head: 0, tail: 0, headPitch: 0, tailPitch: 0, earPitch: 0, earR: 0, earL: 0, crouch: 0 });

/** Every channel at `k` × itself (reduced motion's blend; 0 rests them). */
export function scaleShake(s: ShakeRolls, k: number): ShakeRolls {
  s.body *= k;
  s.hind *= k;
  s.head *= k;
  s.tail *= k;
  s.headPitch *= k;
  s.tailPitch *= k;
  s.earPitch *= k;
  s.earR *= k;
  s.earL *= k;
  s.crouch *= k;
  return s;
}

/** The species' bank shake length (s); 0 for one that doesn't shake (the owlet, Q1). */
export function shakeSeconds(kind: Species): number {
  return kind === 'rabbit' ? SHAKE_3D.rabbit.S : kind === 'deer' ? SHAKE_3D.deer.S : 0;
}

/** `kind`'s shake channels `t` seconds into its shake, into `out` (all 0 outside it, or for a species with none). */
export function shakeAt(kind: Species, t: number, out: ShakeRolls): ShakeRolls {
  scaleShake(out, 0);
  if (t < 0 || t > shakeSeconds(kind)) return out;
  if (kind === 'rabbit') rabbit(t, out);
  else if (kind === 'deer') deer(t, out);
  return out;
}

/** Up over `rise` from 0, down over `decay` to `end` (both in the same clock). */
function envelope(tau: number, rise: number, decay: number, end: number): number {
  return smoothstep(0, rise, tau) * (1 - smoothstep(end - decay, end, tau));
}

/** One bump 0 → 1 → 0 over [`at`, `at + len`]. */
function bump(t: number, at: number, len: number): number {
  const u = (t - at) / len;
  return u <= 0 || u >= 1 ? 0 : Math.sin(Math.PI * u);
}

/** §2.1: the whole body at once (hind a little behind, head against it), then the ear flick and a sniff. */
function rabbit(t: number, out: ShakeRolls): void {
  const R = SHAKE_3D.rabbit;
  const len = R.OFF - R.ON;
  const w = 2 * Math.PI * R.HZ;
  const tau = t - R.ON;
  const lag = R.HIND_LAG / R.HZ;
  const env = envelope(tau, R.RISE_S, R.DECAY_S, len);
  out.body = R.BODY * DEG * env * Math.sin(w * tau);
  out.hind = R.HIND * DEG * envelope(tau - lag, R.RISE_S, R.DECAY_S, len) * Math.sin(w * (tau - lag));
  out.head = -R.HEAD * DEG * env * Math.sin(w * tau);
  const set = smoothstep(0, R.ON, t) * (1 - smoothstep(R.OFF - R.DECAY_S, R.OFF, t));
  out.earPitch = -R.EARS_BACK * DEG * set;
  out.crouch = R.CROUCH * set;
  out.earR = R.EAR * DEG * bump(t, R.OFF, R.EAR_S);
  out.earL = R.EAR * DEG * bump(t, R.OFF + R.EAR_LEAD_S, R.EAR_S);
  const settle = R.OFF + R.EAR_LEAD_S + R.EAR_S;
  out.headPitch = -R.SNIFF * DEG * bump(t, settle, R.S - settle);
}

/** §2.2: a wave that travels head → body → hind → tail, ears lagging the head, then a tail flag. */
function deer(t: number, out: ShakeRolls): void {
  const D = SHAKE_3D.deer;
  out.head = deerBone(t, D.HEAD, 0);
  out.body = deerBone(t, D.BODY, 1);
  out.hind = deerBone(t, D.HIND, 2);
  out.tail = deerBone(t, D.TAIL, 3);
  out.earR = out.earL = deerBone(t, D.EAR, 0, D.EAR_LAG_S);
  out.headPitch = -D.HEAD_DOWN * DEG * smoothstep(0, D.ON, t) * (1 - smoothstep(D.OFF, D.S, t));
  out.tailPitch = D.FLAG * DEG * bump(t, D.OFF, D.S - D.OFF);
}

/** The deer's wave at bone `i` (head 0 → tail 3), `extra` s further behind (a plain function: no closure a frame). */
function deerBone(t: number, amp: number, i: number, extra = 0): number {
  const D = SHAKE_3D.deer;
  const tau = t - D.ON - i * D.LAG_S - extra;
  return amp * DEG * envelope(tau, D.RISE_S, D.DECAY_S, D.OFF - D.ON) * Math.sin(2 * Math.PI * D.HZ * tau);
}
