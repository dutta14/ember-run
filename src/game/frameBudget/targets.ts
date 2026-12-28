import type { QualityTier } from '../../render/types';

/** The renderer counts the overlay compares with a target. */
export type BudgetCount = 'drawCalls' | 'triangles' | 'particles' | 'lights';

/** 60 fps, one decimal like the overlay (M9.8 decision 3). */
export const FRAME_TARGET_MS = 16.7;

/** Ceiling over today's measured value (M9.8 decision 3), as M8 set its asset budgets. */
const HEADROOM = 1.5;

/**
 * The highest value measured per tier, calm and full fire. `null`: never measured, so no target
 * (a cap in `config/look/quality.ts` is not a measurement; M9.8 decision 8).
 * The exact log line behind each value is in docs/milestones/m9.8/README.md, "Target sources" (decision 16):
 * High and Low from the M8 skinned stress run without its placed animals, Medium from M4.96's final runs.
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
