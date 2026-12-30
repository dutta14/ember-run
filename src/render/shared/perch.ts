import type { RefugeDefOf } from '../../sim/terrain';
import { PERCH } from '../../config/look/motion';

/**
 * Spread `total` perches evenly over [x0, x1] at distinct x, alternating two rows behind the fox.
 * While the fox stands on the span (`foxX`), the stretch within FOX_CLEAR of it is left empty and
 * the perches spread over what remains, so no animal sits on or in the fox.
 */
export function spreadPerch(x0: number, x1: number, k: number, total: number, foxX: number | null): { x: number; z: number } {
  const t = Math.max(1, total);
  const slot = k % t;
  const z = PERCH.BACK_ROWS[k & 1] ?? PERCH.BACK_ROWS[0];
  const g0 = foxX === null ? x1 : Math.max(x0, Math.min(x1, foxX - PERCH.FOX_CLEAR));
  const g1 = foxX === null ? x1 : Math.max(x0, Math.min(x1, foxX + PERCH.FOX_CLEAR));
  const free = x1 - x0 - (g1 - g0);
  if (free < 0.5) return { x: x0 + ((slot + 0.5) / t) * (x1 - x0), z };
  const u = x0 + ((slot + 0.5) / t) * free;
  return { x: u < g0 ? u : u + (g1 - g0), z };
}

/** A rock perch: spread over the crack mouth (where the sim keeps them), on the trail. */
export function rockPerch(d: RefugeDefOf<'rock'>, k: number, total: number, foxX: number | null): { x: number; y: number | null; z: number } {
  const p = spreadPerch(d.shelter.x0 + 0.2, d.shelter.x1 - 0.2, k, total, foxX);
  return { x: p.x, y: null, z: p.z };
}
