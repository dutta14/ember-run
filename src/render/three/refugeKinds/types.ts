import type { Refuge } from '../../../sim/refuges';
import type { RefugeDefOf } from '../../../sim/terrain';
import type { RefugeKind } from '../../../sim/types';
import type { Batch } from '../batch';
import type { HeightSource } from '../terrain';
import type { Perch } from './perch';
import type { QualityTier, RenderFlags } from '../../types';

/** What a kind view draws into each frame: the layer's shared batches (no per-kind draw calls). */
export interface RefugeFx {
  readonly glows: Batch;
  readonly rings: Batch;
  /** Render clock (s). */
  readonly time: number;
  /** Sim time (s), for sim-timed fades such as the meadow's smoulder. */
  readonly simTime: number;
  readonly flags: RenderFlags;
  readonly tier: QualityTier;
}

/** Per-refuge render state the layer keeps (ages in render seconds; large when it hasn't happened). */
export interface RefugeAges {
  readonly danger: number;
  readonly bankAge: number;
  readonly failAge: number;
  /** Since the fox last landed on the span (`refugeEntered`). */
  readonly enterAge: number;
  /** Since the layer first saw this refuge (the meadow's draw-on). */
  readonly seenAge: number;
}

/** Where a kind's refuge effects play when not over the span: a point on the trail, a half-width and a height (m above `waterY`). */
export interface RefugeAnchor {
  readonly x: number;
  readonly z: number;
  readonly half: number;
  readonly rise: number;
}

/**
 * Kind-specific dressing of a refuge (design-spec §4–5). The danger ring, fail sweep
 * and banked motes stay kind-agnostic in `RefugeLayer`; a kind only adds what tells it apart.
 * `def` is `r.def` typed as this kind's def (no narrowing in the view).
 */
export interface RefugeView<K extends RefugeKind = RefugeKind> {
  draw(fx: RefugeFx, r: Refuge, def: RefugeDefOf<K>, ages: RefugeAges): void;
  /**
   * The kind-agnostic danger ring and fail sweep on the ground. Off where it would read as a UI shape on
   * the asset (audit W2/W12: the rock's state shows in its shimmer and huddle, the meadow's in its ash edge).
   */
  readonly ring: boolean;
  /**
   * Where the kind-agnostic effects play (M9.98: a rock's at its mouth). Without one they span the refuge at z 0. With
   * one, the bank pulse, failed ring, motes and glints play there even when `ring` is off.
   */
  anchor?(def: RefugeDefOf<K>): RefugeAnchor;
  /** Sheltered animal `k` of `total` (scale `size`): where it rests on this kind's surface, clear of the fox at `foxX`. */
  perch(def: RefugeDefOf<K>, k: number, total: number, size: number, ground: HeightSource, foxX: number): Perch;
}
