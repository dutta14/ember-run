import { Euler, Quaternion, Vector3 } from 'three';
import { ACTOR_ART } from '../../../config/look/actors/shared';
import { legRestX, type GaitLeg, type Key3 } from './gait';
import { FOX_SKELETON_3D } from '../../../config/look/actors/fox';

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

const ROT = new Euler();
const QT = new Quaternion();
const V = new Vector3();
/** Hip-to-paw reach of each leg in bind pose (fore vs hind, rest angles included); read live from config (decision 28). */
export const FOX_REACH = {
  get fore(): number {
    return FOX_SKELETON_3D.FOX_LEG.foreUp + FOX_SKELETON_3D.FOX_LEG.foreLo + 0.02;
  },
  get hind(): number {
    QT.setFromEuler(ROT.set(0, 0, FOX_SKELETON_3D.FOX_HOCK.up));
    V.set(0, -FOX_SKELETON_3D.FOX_LEG.hindUp, 0).applyQuaternion(QT);
    const y1 = V.y;
    QT.setFromEuler(ROT.set(0, 0, FOX_SKELETON_3D.FOX_HOCK.up + FOX_SKELETON_3D.FOX_HOCK.lo));
    V.set(0, -FOX_SKELETON_3D.FOX_LEG.hindLo - 0.02, 0).applyQuaternion(QT);
    return -(y1 + V.y);
  },
};

/**
 * M4.9 two-bone leg chains for the IK gait (species/gait.ts legIK): upper and lower bone (paw sole included, local
 * units) and the paw's rest offset ahead of the hip.
 */
export const FOX_LIMB = {
  fore: {
    get l1(): number {
      return FOX_SKELETON_3D.FOX_LEG.foreUp;
    },
    get l2(): number {
      return FOX_SKELETON_3D.FOX_LEG.foreLo + 0.02;
    },
    x0: 0,
  },
  hind: {
    get l1(): number {
      return FOX_SKELETON_3D.FOX_LEG.hindUp;
    },
    get l2(): number {
      return FOX_SKELETON_3D.FOX_LEG.hindLo + 0.02;
    },
    get x0(): number {
      return legRestX(FOX_SKELETON_3D.FOX_LEG.hindUp, FOX_SKELETON_3D.FOX_LEG.hindLo + 0.02, FOX_SKELETON_3D.FOX_HOCK.up, FOX_SKELETON_3D.FOX_HOCK.lo);
    },
  },
};

/** M4.9: the fox's four IK legs (LF, RF, LH, RH) for gait.ts `foxLegTarget`/`gaitCrouch`; every number read live. */
export const FOX_LEGS: readonly GaitLeg[] = [0, 1, 2, 3].map((i): GaitLeg => {
  const fore = i < 2;
  const limb = fore ? FOX_LIMB.fore : FOX_LIMB.hind;
  return {
    fore,
    get l1(): number {
      return limb.l1;
    },
    get l2(): number {
      return limb.l2;
    },
    get x0(): number {
      return limb.x0;
    },
    get reach(): number {
      return fore ? FOX_REACH.fore : FOX_REACH.hind;
    },
    get restUp(): number {
      return fore ? 0 : FOX_SKELETON_3D.FOX_HOCK.up;
    },
    get restLo(): number {
      return fore ? 0 : FOX_SKELETON_3D.FOX_HOCK.lo;
    },
    get footfall(): number {
      return FOX_SKELETON_3D.FOX_FOOTFALL[i] ?? 0;
    },
    get airUp(): Key3 {
      const air = ACTOR_ART.MOTION.air.fox.legs;
      return fore ? air.foreUp : air.hindUp;
    },
    get airLo(): Key3 {
      const air = ACTOR_ART.MOTION.air.fox.legs;
      return fore ? air.foreLo : air.hindLo;
    },
  };
});
