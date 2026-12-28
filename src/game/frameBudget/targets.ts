import type { QualityTier } from '../../render/types';

/** The renderer counts the overlay compares with a target. */
export type BudgetCount = 'drawCalls' | 'triangles' | 'particles' | 'lights';

/** 60 fps, one decimal like the overlay (M9.8 decision 3). */
export const FRAME_TARGET_MS = 16.7;

/** Ceiling over today's measured value (M9.8 decision 3), as M8 set its asset budgets. */
const HEADROOM = 1.5;

/**
 * The highest value measured per tier, calm and full fire. `null`: never measured, so no target
 * (a cap in `config/engine.ts` is not a measurement; M9.8 decision 8).
 *
 * - High: draws 56, triangles 190,404. M8 skinned stress run, `none` rows, 1280×720
 *   (draws in docs/milestones/m8/README.md; triangles only in its local log `screens/c48*-perf.txt`).
 * - Medium: draws 47 (docs/milestones/m4.96/README.md); triangles 101,586 (its local log `screens/m496-after*-perf.txt`).
 * - Low: draws 31, triangles 35,868. Same M8 run as High; the 390×844 phone draws less (24 and 13,756, M4.96).
 */
const MEASURED: Readonly<Record<QualityTier, Readonly<Record<BudgetCount, number | null>>>> = {
  high: { drawCalls: 56, triangles: 190_404, particles: null, lights: null },
  medium: { drawCalls: 47, triangles: 101_586, particles: null, lights: null },
  low: { drawCalls: 31, triangles: 35_868, particles: null, lights: null },
};

/** Provisional target of a count: shown, never enforced. M12 replaces these with written budgets. */
export function countTarget(tier: QualityTier | undefined, count: BudgetCount): number | null {
  const measured = tier ? MEASURED[tier][count] : null;
  return measured === null ? null : Math.round(measured * HEADROOM);
}
