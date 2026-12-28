import { Euler, Quaternion, Vector3 } from 'three';
import { ACTOR_ART } from '../../../config/look/actors/shared';
import { legRestX, type GaitLeg } from './gait';

/**
 * The fox's skeleton tables and IK legs (no geometry): what the fox's pose drives and what binds an authored fox to it.
 * The rig that carries them is built by `fox.ts` (a builder), which only the content generators import.
 */
export const FOX_BONE = {
  body: 0,
  hind: 1,
  head: 2,
  earN: 3,
  earF: 4,
  /** Upper legs: fore near (+z), fore far, hind near, hind far. */
  leg: 5,
  /** Lower legs, same order. */
  shin: 9,
  tail: 13,
} as const;
export const FOX_TAIL_N = 10;
/** Upper / lower leg lengths: fore (shoulder → carpus → paw) and hind (hip → hock → paw). */
export const FOX_LEG = { foreUp: 0.17, foreLo: 0.15, hindUp: 0.21, hindLo: 0.17 } as const;
/** Hind rest angles: the femur back, the hock forward again (a backward hock, spec §3.1). */
export const FOX_HOCK = { up: -0.32, lo: 0.52 } as const;

// ───────────── motion helpers (pure; actors/fox.ts drives the bones with them) ─────────────

/** Rotary gallop footfalls (spec §5.1): LH 0, RH 0.10, LF 0.45, RF 0.55, in FOX_BONE.leg order (LF, RF, LH, RH). */
export const FOX_FOOTFALL = [0.45, 0.55, 0, 0.1] as const;

const ROT = new Euler();
const QT = new Quaternion();
const V = new Vector3();
/** Hip-to-paw reach of each leg in bind pose (fore vs hind, rest angles included). */
export const FOX_REACH = {
  fore: FOX_LEG.foreUp + FOX_LEG.foreLo + 0.02,
  hind: (() => {
    QT.setFromEuler(ROT.set(0, 0, FOX_HOCK.up));
    V.set(0, -FOX_LEG.hindUp, 0).applyQuaternion(QT);
    const y1 = V.y;
    QT.setFromEuler(ROT.set(0, 0, FOX_HOCK.up + FOX_HOCK.lo));
    V.set(0, -FOX_LEG.hindLo - 0.02, 0).applyQuaternion(QT);
    return -(y1 + V.y);
  })(),
} as const;

/**
 * M4.9 two-bone leg chains for the IK gait (species/gait.ts legIK): upper and lower bone (paw sole included, local
 * units) and the paw's rest offset ahead of the hip.
 */
export const FOX_LIMB = {
  fore: { l1: FOX_LEG.foreUp, l2: FOX_LEG.foreLo + 0.02, x0: 0 },
  hind: { l1: FOX_LEG.hindUp, l2: FOX_LEG.hindLo + 0.02, x0: legRestX(FOX_LEG.hindUp, FOX_LEG.hindLo + 0.02, FOX_HOCK.up, FOX_HOCK.lo) },
} as const;

/** M4.9: the fox's four IK legs (LF, RF, LH, RH) for gait.ts `foxLegTarget`/`gaitCrouch`. */
export const FOX_LEGS: readonly GaitLeg[] = [0, 1, 2, 3].map((i) => {
  const fore = i < 2;
  const air = ACTOR_ART.MOTION.air.fox.legs;
  return {
    fore,
    ...(fore ? FOX_LIMB.fore : FOX_LIMB.hind),
    reach: fore ? FOX_REACH.fore : FOX_REACH.hind,
    restUp: fore ? 0 : FOX_HOCK.up,
    restLo: fore ? 0 : FOX_HOCK.lo,
    footfall: FOX_FOOTFALL[i] ?? 0,
    airUp: fore ? air.foreUp : air.hindUp,
    airLo: fore ? air.foreLo : air.hindLo,
  };
});
