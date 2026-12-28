import { DEG } from './kit';
import { DEER_FRAME_3D } from '../../../config/look/actors/deer';

/** M4.9: ground a hoof covers per leg cycle at stride 1 (it sweeps 2·FORE_Y·sin SWING back in each half-cycle stance). */
export const DEER_STRIDE = 4 * DEER_FRAME_3D.FORE_Y * Math.sin(DEER_FRAME_3D.SWING);

export const NECK_UP = 55 * DEG;

/** Head top in neck-local space (ears pivot here). */
export const HEAD = [Math.cos(NECK_UP) * DEER_FRAME_3D.NECK_LEN + 0.03, Math.sin(NECK_UP) * DEER_FRAME_3D.NECK_LEN + 0.05] as const;
