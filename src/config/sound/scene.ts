/** The audio scene: panning view, follower footfalls and foley spacing (from `audio/scene.ts`, M9.97). */

/** The screen the pan follows: the fox sits at FOX_SX of a VIEW_M-wide view. */
export const SOUND_SCENE = {
  FOX_SX: 0.35,
  VIEW_M: 36,
};

/** S2: per-species follower footfall voice (null = silent, e.g. owlets fly). `hz` scales the gait rate. */
export const FOLLOWER_STEP = {
  rabbit: { id: 'stepThump' as const, hz: 1.6, db: -2 },
  deer: { id: 'stepHoof' as const, hz: 0.8, db: 0 },
  owlet: null,
};

/** S2: only the followers nearest the fox are voiced, and one voice id never restarts within `gapS`. */
export const FOLLOWER_FOLEY = { voiced: 3, gapS: 0.09, rustleGapS: 0.35 };
