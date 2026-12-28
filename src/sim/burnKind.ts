import { LAYER, LAYERS } from '../config/rules/engine';
// FireGrid, not Hazard: burn kind reads per-layer cell kinds and states.
import { CELL_BURNING, CELL_BURNT, KIND_BACKBURN, KIND_WILD, type FireGrid } from './fire';

/** Who burnt a column's ground (A6). The grid keeps each cell's `kind` after it burns out. */
type BurntBy = 'wild' | 'backburn';

/** `'wild' | 'backburn'` once the column's ground layer has burnt out, else null. */
export function burntBy(fire: FireGrid, col: number): BurntBy | null {
  if (fire.cellState(col, LAYER.GROUND) !== CELL_BURNT) return null;
  return fire.cellKind(col, LAYER.GROUND) === KIND_BACKBURN ? 'backburn' : 'wild';
}

/** Any layer of `col` burning as wildfire. */
export function wildBurning(fire: FireGrid, col: number): boolean {
  for (let l = 0; l < LAYERS; l++) if (fire.cellState(col, l) === CELL_BURNING && fire.cellKind(col, l) === KIND_WILD) return true;
  return false;
}

/** Rightmost column burning as wildfire in the active window (−Infinity if none). Backburns don't count. */
export function wildFrontX(fire: FireGrid): number {
  for (let c = fire.activeMax; c >= fire.activeMin; c--) if (wildBurning(fire, c)) return c;
  return -Infinity;
}
