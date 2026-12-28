import { boulderAt } from '../../sim/refugeTerrain';
import type { RefugeDefOf } from '../../sim/terrain';

/** Rows behind the fox's lane (z 0.15), so a sheltered animal never overlaps the fox. */
export const BACK_ROWS = [-0.95, -1.65] as const;

/** Half-width kept clear around the fox: its body (~1.4 m) plus the parallax of the back rows. */
export const FOX_CLEAR = 1.25;

/**
 * Spread `total` perches evenly over [x0, x1] at distinct x, alternating two rows behind the fox.
 * While the fox stands on the span (`foxX`), the stretch within FOX_CLEAR of it is left empty and
 * the perches spread over what remains, so no animal sits on or in the fox.
 */
export function spreadPerch(x0: number, x1: number, k: number, total: number, foxX: number | null): { x: number; z: number } {
  const t = Math.max(1, total);
  const slot = k % t;
  const z = BACK_ROWS[k & 1] ?? BACK_ROWS[0];
  const g0 = foxX === null ? x1 : Math.max(x0, Math.min(x1, foxX - FOX_CLEAR));
  const g1 = foxX === null ? x1 : Math.max(x0, Math.min(x1, foxX + FOX_CLEAR));
  const free = x1 - x0 - (g1 - g0);
  if (free < 0.5) return { x: x0 + ((slot + 0.5) / t) * (x1 - x0), z };
  const u = x0 + ((slot + 0.5) / t) * free;
  return { x: u < g0 ? u : u + (g1 - g0), z };
}

/** A rock perch: spread over the span, kept on a boulder top (off the 1 m ramps), at that top's height. */
export function rockPerch(d: RefugeDefOf<'rock'>, k: number, total: number, foxX: number | null): { x: number; y: number | null; z: number } {
  const p = spreadPerch(d.x0, d.x1 - 1, k, total, foxX);
  const b = boulderAt(d.boulders, Math.floor(p.x));
  const x = b ? Math.min(b.x1 - 1.1, Math.max(b.x0 + 0.1, p.x)) : p.x;
  return { x, y: b ? b.top : null, z: p.z };
}
