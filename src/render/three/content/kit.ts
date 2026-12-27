import { BufferGeometry } from 'three';
import type { ContentHandle, KitContent } from './types';

export type HandleOf<F extends ContentHandle['form']> = Extract<ContentHandle, { form: F }>;

/** `h` as one of the forms its consumer draws; throws for another (one id's tiers share a form, so it's a manifest error). */
export function ofForm<F extends ContentHandle['form']>(h: ContentHandle, ...forms: readonly F[]): HandleOf<F> {
  if (!(forms as readonly string[]).includes(h.form)) throw new Error(`Content id "${h.id}" is a ${h.form}; its consumer draws a ${forms.join(' or ')}`);
  return h as HandleOf<F>;
}

/**
 * A view's own geometry over a kit's piece `i`, sharing its attributes and index, so the view adds its instanced
 * attributes (and frees its geometry) without changing the handle.
 */
export function kitGeometry(kit: HandleOf<'kit'>, i = 0): BufferGeometry {
  const piece = kit.pieces[i];
  if (!piece) throw new Error(`Content id "${kit.id}" has no piece ${i}`);
  const g = new BufferGeometry();
  for (const [k, a] of Object.entries(piece.attributes)) g.setAttribute(k, a);
  g.setIndex(piece.index);
  return g;
}

/** Triangles across `pieces` (stats). */
export function kitTriangles(pieces: readonly BufferGeometry[]): number {
  return pieces.reduce((n, g) => n + (g.index?.count ?? g.getAttribute('position').count) / 3, 0);
}

/** A procedural kit over `pieces`, which it owns. */
export function proceduralKit(pieces: readonly BufferGeometry[]): KitContent {
  return {
    form: 'kit',
    kind: 'procedural',
    stats: { triangles: kitTriangles(pieces), bones: 0, bytes: 0 },
    pieces,
    dispose() {
      for (const g of pieces) g.dispose();
    },
  };
}
