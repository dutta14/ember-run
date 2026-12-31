import type { FOLLOWER_GAIT_3D } from '../../../config/look/actors/rig';
import { smooth } from './kit';

/** A follower's planted-feet gait profile (M9.985 WP-3, design spec §2): one row of `FOLLOWER_GAIT_3D`. */
export type GaitProfile = (typeof FOLLOWER_GAIT_3D)['rabbit' | 'deer'];
type Keys = GaitProfile['slow'];

/** Four legs' values in [RF, LF, RH, LH] order. */
export type Quad = [number, number, number, number];

/** The blended keys at one moment: per-leg touchdown and duty, the body's bob, pitch and spine curves. */
export interface GaitKeys {
  touch: Quad;
  duty: Quad;
  bob: number;
  bobU: number;
  pitch: number;
  pitchU: number;
  spine: number;
  spineU: number;
  spineMid: number;
}

export const gaitKeys = (): GaitKeys => ({ touch: [0, 0, 0, 0], duty: [0, 0, 0, 0], bob: 0, bobU: 0, pitch: 0, pitchU: 0, spine: 0, spineU: 0, spineMid: 0 });

/** Cycles per second at `v` (the animal's own units per second; never negative), longer steps in water (`wade` 0..1). */
export function gaitHz(g: GaitProfile, v: number, wade: number): number {
  return (g.hz0 + g.perV * Math.abs(v)) * (1 + g.wade.cadence * wade);
}

/** The gait memory a follower keeps: the hysteresis switch and the eased blend toward it. */
export interface GaitMem {
  gaitFast: boolean;
  /** The blend 0..1; NaN for an animal not yet drawn, which starts in the slow gait unless its speed is already past the upper switch. */
  gaitMode: number;
  /** Wading depth 0..1, eased. */
  gaitWade: number;
}

/**
 * Step the slow/fast switch at world speed `v` (m/s): it flips only past `switchV` ± `hysteresis`, so an animal held at
 * the switch speed never flickers, and the blend eases toward it over `blendS` s; an animal's first frame starts slow unless
 * its speed is past `switchV` + `hysteresis`. Returns the blend (0 slow … 1 fast).
 */
export function stepGaitMode(m: GaitMem, g: GaitProfile, v: number, dt: number): number {
  const s = Math.abs(v);
  if (Number.isNaN(m.gaitMode)) {
    m.gaitFast = s > g.switchV + g.hysteresis;
    m.gaitMode = m.gaitFast ? 1 : 0;
    return m.gaitMode;
  }
  if (m.gaitFast ? s < g.switchV - g.hysteresis : s > g.switchV + g.hysteresis) m.gaitFast = !m.gaitFast;
  const step = dt / g.blendS;
  m.gaitMode = m.gaitFast ? Math.min(1, m.gaitMode + step) : Math.max(0, m.gaitMode - step);
  return m.gaitMode;
}

/** How far into the fast gait's range (0 at `switchV`, 1 at `topV` and above) world speed `v` is. */
export const gaitTop = (g: GaitProfile, v: number): number => smooth(g.switchV, g.topV, Math.abs(v));

const mix = (a: number, b: number, k: number): number => a + (b - a) * k;
/** Blend two cycle positions the short way round. */
const mixU = (a: number, b: number, k: number): number => {
  const d = b - a - Math.round(b - a);
  const u = a + d * k;
  return u - Math.floor(u);
};

/** The keys at blend `mode` (0 slow … 1 fast) and `top` (0 at the switch … 1 flat out), into `out`. */
export function blendKeys(g: GaitProfile, mode: number, top: number, out: GaitKeys): GaitKeys {
  const fast = (k: Exclude<keyof Keys, 'touch' | 'duty'>): number => mix(g.fast[k], g.top[k], top);
  for (let i = 0; i < 4; i++) {
    out.touch[i] = mixU(g.slow.touch[i] ?? 0, mixU(g.fast.touch[i] ?? 0, g.top.touch[i] ?? 0, top), mode);
    out.duty[i] = mix(g.slow.duty[i] ?? 0, mix(g.fast.duty[i] ?? 0, g.top.duty[i] ?? 0, top), mode);
  }
  out.bob = mix(g.slow.bob, fast('bob'), mode);
  out.bobU = mixU(g.slow.bobU, mixU(g.fast.bobU, g.top.bobU, top), mode);
  out.pitch = mix(g.slow.pitch, fast('pitch'), mode);
  out.pitchU = mixU(g.slow.pitchU, mixU(g.fast.pitchU, g.top.pitchU, top), mode);
  out.spine = mix(g.slow.spine, fast('spine'), mode);
  out.spineU = mixU(g.slow.spineU, mixU(g.fast.spineU, g.top.spineU, top), mode);
  out.spineMid = mix(g.slow.spineMid, fast('spineMid'), mode);
  return out;
}

/** A cosine curve of amplitude `a` peaking at cycle position `at`, `n` times per cycle. */
export const wave = (a: number, u: number, at: number, n: number): number => a * Math.cos(2 * Math.PI * n * (u - at));
