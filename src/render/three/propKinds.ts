/**
 * §C.7 prop kinds: the spec kinds and the render-only boulder variants that pick a shape out of
 * the one merged prop mesh (per-vertex `aKind` against per-instance `iKind`).
 */
export const PROP_BOULDER = 0;
export const PROP_LOG = 1;
export const PROP_STUMP = 2;
export type PropKind = typeof PROP_BOULDER | typeof PROP_LOG | typeof PROP_STUMP;

export const KIND_ATTR = 'aKind';

/** M4.5 W7: render-only boulder shape variants (the spec kind stays PROP_BOULDER; `iKind` picks the mesh). */
export const PROP_BOULDER_B = 3;
export const PROP_BOULDER_C = 4;
/** Boulder variant mesh kind for a spec hash (deterministic). */
export function boulderVariant(h: number): number {
  const k = Math.floor(h * 997) % 3;
  return k === 0 ? PROP_BOULDER : k === 1 ? PROP_BOULDER_B : PROP_BOULDER_C;
}
