import { blendAt, validateSchedule, type BiomeBlend, type BiomeId, type BiomeSchedule } from './schedule';

/** Writes a·(1−t)+b·t into `out` (architecture §5.1 rule 1). */
type Mix<T> = (a: T, b: T, t: number, out: T) => void;

/**
 * One half of the registry (gameplay or presentation) read over world x. Ids resolve once at construction, so
 * lookups never fall back; an unknown id throws here, not mid-run. Nothing here draws random numbers (determinism, §4.3).
 */
export class BiomeSampler<T> {
  readonly blend: BiomeBlend = { a: 0, b: 0, t: 0 };
  private readonly defs: readonly T[];
  private readonly scratch: T;

  constructor(
    readonly schedule: BiomeSchedule,
    registry: Readonly<Record<BiomeId, T>>,
    private readonly mix: Mix<T>,
  ) {
    validateSchedule(schedule);
    this.defs = schedule.cycle.map((id) => {
      const def = registry[id];
      if (def === undefined) throw new Error(`Unknown biome "${id}" in schedule cycle`);
      return def;
    });
    this.scratch = structuredClone(this.def(0));
  }

  /**
   * The biome at x. A pure position returns the registry object itself; a transition mixes into one scratch object,
   * which the next `at()` call overwrites: read what you need before calling again.
   */
  at(x: number): T {
    const b = blendAt(this.schedule, x, this.blend);
    if (b.t === 0) return this.def(b.a);
    this.mix(this.def(b.a), this.def(b.b), b.t, this.scratch);
    return this.scratch;
  }

  /** The blend at x (the reused `blend` object), for picks and output blends. */
  blendAt(x: number): BiomeBlend {
    return blendAt(this.schedule, x, this.blend);
  }

  /** The registry entry for a blend index. */
  def(i: number): T {
    const def = this.defs[i];
    if (def === undefined) throw new RangeError(`Biome index ${i} outside the schedule cycle`);
    return def;
  }
}
