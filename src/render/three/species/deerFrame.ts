import { DEG } from './kit';

/** The deer's leg and neck frame, shared by its geometry (deer.ts) and its motion spec (motion.ts). */
export const FORE_Y = 0.56;
/** Peak hip swing (rad) at stride 1. */
export const SWING = 0.42;
/** M4.9: ground a hoof covers per leg cycle at stride 1 (it sweeps 2·FORE_Y·sin SWING back in each half-cycle stance). */
export const DEER_STRIDE = 4 * FORE_Y * Math.sin(SWING);
export const NECK_BASE = [0.3, 0.76, 0] as const;
export const NECK_UP = 55 * DEG;
export const NECK_LEN = 0.32;
/** Head top in neck-local space (ears pivot here). */
export const HEAD = [Math.cos(NECK_UP) * NECK_LEN + 0.03, Math.sin(NECK_UP) * NECK_LEN + 0.05] as const;
