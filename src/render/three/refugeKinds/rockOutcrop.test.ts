import { describe, expect, it } from 'vitest';
import { Vector3, type BufferGeometry } from 'three';
import type { RefugeDefOf } from '../../../sim/terrain';
import { ROCK_OUTCROP_3D } from '../../../config/look/three/refuges';
import type { QualityTier } from '../../types';
import { mouthHeight, planRockSlots, type RockSlot } from '../../shared/rockShelter';
import { rockOutcropGeometry } from './rockOutcrop';

const O = ROCK_OUTCROP_3D;

function rock(x0: number, span: number, inset: number, height: number, depth: number, seed: number): RefugeDefOf<'rock'> {
  return { id: seed, kind: 'rock', x0, x1: x0 + span, bedY: 2, waterY: 2, shelter: { x0: x0 + inset, x1: x0 + inset + 4 }, mass: { height, depth, seed } };
}

/** Every shape the sim can plan: spans 20–30, the mouth at either end or the middle, masses 4–8 m by 6–12 m. */
const DEFS: RefugeDefOf<'rock'>[] = [];
for (const span of [20, 25, 30]) for (const h of [4, 6, 8]) for (const inset of [6, Math.floor((span - 4) / 2), span - 10]) DEFS.push(rock(600 + span * 7, span, inset, h, 6 + h * 0.75, span * 13 + h * 7 + inset));

const tris = (g: BufferGeometry): number => (g.index?.count ?? 0) / 3;
const BUDGET: Record<QualityTier, number> = { high: 2400, medium: 1600, low: 950 };

/** Does the segment from `o` along `d` (length 1) cross any of `g`'s triangles? (Möller–Trumbore.) */
function blocked(g: BufferGeometry, o: Vector3, d: Vector3, len: number): boolean {
  const p = g.getAttribute('position');
  const idx = g.index?.array ?? [];
  const a = new Vector3();
  const b = new Vector3();
  const c = new Vector3();
  const e1 = new Vector3();
  const e2 = new Vector3();
  const h = new Vector3();
  const s = new Vector3();
  const q = new Vector3();
  for (let i = 0; i < idx.length; i += 3) {
    a.fromBufferAttribute(p, idx[i] ?? 0);
    b.fromBufferAttribute(p, idx[i + 1] ?? 0);
    c.fromBufferAttribute(p, idx[i + 2] ?? 0);
    e1.subVectors(b, a);
    e2.subVectors(c, a);
    h.crossVectors(d, e2);
    const det = e1.dot(h);
    if (Math.abs(det) < 1e-9) continue;
    s.subVectors(o, a);
    const u = s.dot(h) / det;
    if (u < 0 || u > 1) continue;
    q.crossVectors(s, e1);
    const v = d.dot(q) / det;
    if (v < 0 || u + v > 1) continue;
    const t = e2.dot(q) / det;
    if (t > 1e-4 && t < len) return true;
  }
  return false;
}

describe('rockOutcropGeometry (M9.98 design-spec §2–3: the granite tor with a crack mouth)', () => {
  it('keeps each tier’s triangles within the design spec’s per-rock targets for every plannable shape', () => {
    for (const t of ['high', 'medium', 'low'] as const) {
      const most = Math.max(...DEFS.map((d) => tris(rockOutcropGeometry(d, t))));
      expect(most, t).toBeLessThanOrEqual(BUDGET[t]);
    }
  });

  it('simplifies on lower tiers rather than redesigning (fewer triangles, same extent)', () => {
    const d = DEFS[13] as RefugeDefOf<'rock'>;
    const [hi, md, lo] = (['high', 'medium', 'low'] as const).map((t) => rockOutcropGeometry(d, t));
    expect(tris(md as BufferGeometry)).toBeLessThan(tris(hi as BufferGeometry));
    expect(tris(lo as BufferGeometry)).toBeLessThan(tris(md as BufferGeometry));
    for (const g of [hi, md, lo]) {
      g?.computeBoundingBox();
      expect(g?.boundingBox?.max.y).toBeGreaterThan(d.waterY + 0.9 * d.mass.height);
    }
  });

  it('stays within 3 m of the span along the trail and behind the lip toward the camera', () => {
    for (const d of DEFS) {
      const g = rockOutcropGeometry(d, 'high');
      g.computeBoundingBox();
      const box = g.boundingBox;
      expect(box?.min.x).toBeGreaterThanOrEqual(d.x0 - 3);
      expect(box?.max.x).toBeLessThanOrEqual(d.x1 + 3);
      expect(box?.max.z).toBeLessThanOrEqual(O.FACE_Z + O.LIP_OUT + 1e-6);
    }
  });

  it('leaves the run band clear: below 1.5 m nothing stands in front of the sill', () => {
    for (const d of DEFS) {
      const p = rockOutcropGeometry(d, 'high').getAttribute('position');
      for (let i = 0; i < p.count; i++) if (p.getY(i) < d.waterY + 1.5) expect(p.getZ(i)).toBeLessThanOrEqual(O.FACE_Z + 0.3 + 1e-6);
    }
  });

  it('lets the camera see every sheltered animal in the crack: nothing blocks the view out of the mouth', () => {
    const slots: RockSlot[] = [];
    const out = new Vector3(0, 0.3, 1).normalize();
    for (const d of DEFS) {
      const g = rockOutcropGeometry(d, 'high');
      planRockSlots(d, ['rabbit', 'rabbit', 'rabbit', 'rabbit', 'rabbit', 'deer', 'deer', 'deer', 'deer', 'owlet'], slots);
      for (const s of slots.slice(0, 10)) {
        const eye = new Vector3(s.x, d.waterY + s.rise + 0.3, s.z);
        expect(blocked(g, eye, out, 10), `rock ${d.id} row ${s.row} at ${s.x.toFixed(2)}`).toBe(false);
      }
    }
  });

  it('closes the crack under the lip: looking up from the floor meets rock, not sky', () => {
    const up = new Vector3(0, 1, 0);
    for (const d of DEFS) {
      const g = rockOutcropGeometry(d, 'medium');
      const mid = (d.shelter.x0 + d.shelter.x1) / 2;
      for (const dz of [0.5, 1.1, 1.8]) expect(blocked(g, new Vector3(mid, d.waterY + 0.6, O.FACE_Z - dz), up, mouthHeight(d) + 3)).toBe(true);
    }
  });
});
