import { ACTOR_ART } from '../../../config/look/actors/shared';
import type { Species } from '../../../sim/species';
import type { LookSpec } from '../look/types';
import { deerHeadY, deerStride } from './deerFrame';
import type { AirPose, Cadence } from './gait';
import { PALETTE } from '../../../config/look/palette';
import { DEER_FRAME_3D } from '../../../config/look/actors/deer';
import { FOLLOWER_MOTION_3D } from '../../../config/look/actors/motion';

/** Content ids of the followers and the decorative parent owl (one manifest each, `batch` form when procedural). */
export type FollowerId = Species | 'parent-owl';

/**
 * How one follower moves and reads on screen (M9 §3.5): presentation data keyed by content id, the same whichever draw
 * path (instanced batch or skinned model) is active. Values are the pre-M9 `ActorBuilder` motion fields, unchanged.
 */
export interface FollowerMotionSpec {
  /** Size relative to the rabbit's render scale. */
  scale: number;
  /** Hop height (× scale) at full gait: rabbits bound, deer glide. */
  hop: number;
  /** M4.9 follower leg-cycle cadence vs ground speed (ACTOR_ART.MOTION.cadence; hoppers bounce twice per cycle). */
  cadence?: Cadence;
  /** M4.9 airborne pose keys (ACTOR_ART.MOTION.air): replaces the gait while the animal is off the ground. */
  air: AirPose;
  /** Ground a hoof covers per leg cycle at full swing (animal units), for jointed walkers; absent for hoppers. */
  strideM?: number;
  /** Squash-and-stretch on the hop (rabbits only; heavy bodies stay rigid). */
  squash: boolean;
  /** z lanes while following (deer walk behind the gameplay plane, design spec §1). */
  lanes: readonly number[];
  /** Top of the head above the feet (animal units; debug contrast probe). */
  top: number;
  /** Body lowered by this much (animal units) when lying down in a refuge. */
  foldDrop: number;
  /** M4.5 A1: contour class, mid-coat and body length for the shared actor look (look/types.ts). */
  look?: LookSpec;
  /** The decorative adult that swoops in to fetch this species (A2); absent when none does. */
  parent?: FollowerId;
}

/** The owlet's single lane, refreshed from config on each read (no allocation). */
const OWLET_LANES: number[] = [];

/** An owlet-shaped row; every number is a getter so S1's live edits show (decision 28). `scale`/`look` override for the parent. */
function owletRow(o: { parent?: FollowerId; scale?: () => number; look?: LookSpec }): FollowerMotionSpec {
  return {
    // M96-10: rendered ×1.3 so the face reads at gameplay zoom (render only; the sim is untouched).
    get scale(): number {
      return o.scale ? o.scale() : ACTOR_ART.OWLET_LOOK.scale / FOLLOWER_MOTION_3D.owlet.scaleDivisor;
    },
    cadence: ACTOR_ART.MOTION.cadence.owlet,
    air: ACTOR_ART.MOTION.air.owlet,
    get hop(): number {
      return FOLLOWER_MOTION_3D.owlet.hop;
    },
    squash: true,
    get lanes(): readonly number[] {
      OWLET_LANES[0] = FOLLOWER_MOTION_3D.owlet.lane;
      return OWLET_LANES;
    },
    get top(): number {
      return FOLLOWER_MOTION_3D.owlet.top;
    },
    get foldDrop(): number {
      return FOLLOWER_MOTION_3D.owlet.foldDrop;
    },
    // M4.5 A2 fix: own look row (small contour on the grey-brown down) instead of the default.
    look: o.look ?? {
      contour: 'small',
      get coat(): number {
        return FOLLOWER_MOTION_3D.owlet.look.coat;
      },
      get length(): number {
        return FOLLOWER_MOTION_3D.owlet.look.length;
      },
      get lift(): LookSpec['lift'] {
        return ACTOR_ART.LOOK.liftBy.owlet;
      },
      get senseW(): number {
        return FOLLOWER_MOTION_3D.owlet.look.senseW;
      },
    },
    ...(o.parent ? { parent: o.parent } : {}),
  };
}

export const owlet: FollowerMotionSpec = owletRow({});

export const FOLLOWER_MOTION: Readonly<Record<FollowerId, FollowerMotionSpec>> = {
  rabbit: {
    get scale(): number {
      return FOLLOWER_MOTION_3D.rabbit.scale;
    },
    cadence: ACTOR_ART.MOTION.cadence.rabbit,
    air: ACTOR_ART.MOTION.air.rabbit,
    get hop(): number {
      return FOLLOWER_MOTION_3D.rabbit.hop;
    },
    squash: true,
    lanes: FOLLOWER_MOTION_3D.rabbit.lanes,
    get top(): number {
      return FOLLOWER_MOTION_3D.rabbit.top;
    },
    get foldDrop(): number {
      return FOLLOWER_MOTION_3D.rabbit.foldDrop;
    },
    look: {
      contour: 'small',
      get coat(): number {
        return PALETTE.FIXED.rabbit;
      },
      get length(): number {
        return FOLLOWER_MOTION_3D.rabbit.look.length;
      },
      get lift(): LookSpec['lift'] {
        return ACTOR_ART.LOOK.liftBy.rabbit;
      },
      get senseW(): number {
        return FOLLOWER_MOTION_3D.rabbit.look.senseW;
      },
    },
  },
  deer: {
    get scale(): number {
      return 1 / FOLLOWER_MOTION_3D.deer.scaleDivisor;
    },
    cadence: ACTOR_ART.MOTION.cadence.deer,
    get strideM(): number {
      return deerStride();
    },
    air: ACTOR_ART.MOTION.air.deer,
    get hop(): number {
      return FOLLOWER_MOTION_3D.deer.hop;
    },
    squash: false,
    lanes: FOLLOWER_MOTION_3D.deer.lanes,
    get top(): number {
      return DEER_FRAME_3D.NECK_BASE[1] + deerHeadY() + FOLLOWER_MOTION_3D.deer.topAboveHead;
    },
    get foldDrop(): number {
      return FOLLOWER_MOTION_3D.deer.foldDrop;
    },
    // M4.5 A2 fix: own look row (large contour, flank coat) instead of the default.
    look: {
      contour: 'large',
      get coat(): number {
        return FOLLOWER_MOTION_3D.deer.look.coat;
      },
      get length(): number {
        return FOLLOWER_MOTION_3D.deer.look.length;
      },
      get lift(): LookSpec['lift'] {
        return ACTOR_ART.LOOK.liftBy.deer;
      },
      get senseW(): number {
        return FOLLOWER_MOTION_3D.deer.look.senseW;
      },
    },
  },
  owlet: owletRow({ parent: 'parent-owl' }),
  'parent-owl': owletRow({
    // M96-10: its absolute size is unchanged by the owlet's ×1.3 render scale.
    scale: () => (1 / FOLLOWER_MOTION_3D.parentOwl.scaleDivisor) * FOLLOWER_MOTION_3D.parentOwl.scaleBy,
    // Its own look (no rim lift: the swoop is airborne, the lower-leg rim has no ground to lift from).
    look: {
      contour: 'large',
      get coat(): number {
        return ACTOR_ART.LOOK.parentCoat;
      },
      get length(): number {
        return FOLLOWER_MOTION_3D.parentOwl.look.length;
      },
    },
  }),
};

/** M4.5 A1/A2: the fox's look row (contour class, mid-coat, length, rim lift, sensor box width). */
export const FOX_LOOK: LookSpec = {
  contour: 'large',
  get coat(): number {
    return PALETTE.FIXED.fox;
  },
  get length(): number {
    return FOLLOWER_MOTION_3D.foxLook.length;
  },
  get lift(): LookSpec['lift'] {
    return ACTOR_ART.LOOK.liftBy.fox;
  },
  get senseW(): number {
    return FOLLOWER_MOTION_3D.foxLook.senseW;
  },
};
