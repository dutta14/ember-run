import { KIND_BACKBURN, type FireGrid } from '../../../sim/fire';

/** Visual intensity for a burning cell: bright on ignition, fading as fuel runs out. Backburns burn smaller. */
export function visIntensity(fire: FireGrid, col: number, layer: number): number {
  const f0 = fire.cellFuel0(col, layer);
  if (f0 <= 0) return 0;
  const frac = fire.cellFuel(col, layer) / f0;
  const v = Math.min(1, (0.35 + 0.65 * Math.sqrt(frac)) * (0.6 + 0.4 * Math.min(1, f0)));
  return fire.cellKind(col, layer) === KIND_BACKBURN ? v * 0.6 : v;
}
