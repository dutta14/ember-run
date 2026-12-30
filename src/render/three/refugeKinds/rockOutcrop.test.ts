import { describe, expect, it } from 'vitest';
import { Vector3, type BufferGeometry } from 'three';
import type { RefugeDefOf } from '../../../sim/terrain';
import { ROCK_OUTCROP_3D } from '../../../config/look/three/refuges';
import type { QualityTier } from '../../types';
import { mouthHeight, planRockSlots, rockFormation, type RockFormation, type RockSlot } from '../../shared/rockShelter';
import { rockOutcropBuild, rockOutcropGeometry } from './rockOutcrop';

const O = ROCK_OUTCROP_3D;

function rock(
  x0: number,
  span: number,
  inset: number,
  height: number,
  depth: number,
  seed: number,
): RefugeDefOf<'rock'> {
  return {
    id: seed,
    kind: 'rock',
    x0,
    x1: x0 + span,
    bedY: 2,
    waterY: 2,
    shelter: { x0: x0 + inset, x1: x0 + inset + 4 },
    mass: { height, depth, seed },
  };
}

/** Every shape the sim can plan: spans 20–30, the mouth at either end or the middle, masses 4–8 m by 6–12 m. */
const DEFS: RefugeDefOf<'rock'>[] = [];
for (const span of [20, 25, 30])
  for (const h of [4, 6, 8])
    for (const inset of [6, Math.floor((span - 4) / 2), span - 10])
      DEFS.push(rock(600 + span * 7, span, inset, h, 6 + h * 0.75, span * 13 + h * 7 + inset));

const tris = (g: BufferGeometry): number => (g.index?.count ?? 0) / 3;
/**
 * The per-rock mesh budgets of decision 69 (smooth, rounded rock, decision 67), per formation, set from the post-cut
 * counts (decision 71) and approved by the owner; plants are instanced forest assets and counted apart. Decision 28's
 * were 2,500/1,600/950.
 */
const BUDGET: Record<RockFormation, Record<QualityTier, number>> = {
  pile: { high: 4200, medium: 4200, low: 2000 },
  knoll: { high: 6000, medium: 6000, low: 3400 },
};
const FORMATIONS: readonly RockFormation[] = ['pile', 'knoll'];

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

/** The nearest triangle of `g` along the ray from `o` (`d` of length 1) within `len`: its face normal into `n`. */
function nearest(g: BufferGeometry, o: Vector3, d: Vector3, len: number, n: Vector3): boolean {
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
  let best = len;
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
    if (t > 1e-4 && t < best) {
      best = t;
      n.crossVectors(e1, e2).normalize();
    }
  }
  return best < len;
}

describe('rockFormation (M9.98 decision 57)', () => {
  it('picks the pile or the knoll per rock from its seed, about half each, the same every time', () => {
    let piles = 0;
    const n = 400;
    for (let i = 0; i < n; i++) {
      const d = rock(600, 25, 8, 6, 9, (i * 2654435761) % 2147483647);
      expect(rockFormation(d)).toBe(rockFormation({ ...d }));
      if (rockFormation(d) === 'pile') piles++;
    }
    expect(piles / n).toBeGreaterThan(0.4);
    expect(piles / n).toBeLessThan(0.6);
  });
});

describe('rockOutcropGeometry (M9.98 decision 57: a boulder pile or a cave knoll around the crack mouth)', () => {
  it('keeps each tier’s triangles within the design spec’s per-rock targets for every plannable shape', () => {
    for (const f of FORMATIONS)
      for (const t of ['high', 'medium', 'low'] as const) {
        const most = Math.max(...DEFS.map((d) => tris(rockOutcropGeometry(d, t, undefined, f))));
        expect(most, `${f} ${t}`).toBeLessThanOrEqual(BUDGET[f][t]);
      }
  });

  it('simplifies on lower tiers rather than redesigning (never more triangles, Low fewer, same extent)', () => {
    for (const f of FORMATIONS)
      for (const d of DEFS) {
        const [hi, md, lo] = (['high', 'medium', 'low'] as const).map((t) => rockOutcropGeometry(d, t, undefined, f));
        // Decision 71: High's pile shares Medium's subdivisions (High keeps the shader detail and the shadows).
        expect(tris(md as BufferGeometry)).toBeLessThanOrEqual(tris(hi as BufferGeometry));
        expect(tris(lo as BufferGeometry)).toBeLessThan(tris(md as BufferGeometry));
        for (const g of [hi, md, lo]) {
          g?.computeBoundingBox();
          expect(g?.boundingBox?.max.y, `${f} rock ${d.id}`).toBeGreaterThan(d.waterY + 0.9 * d.mass.height);
        }
      }
  });

  it('stays within 3 m of the span along the trail and behind the lip toward the camera', () => {
    for (const f of FORMATIONS)
      for (const d of DEFS) {
        const g = rockOutcropGeometry(d, 'high', undefined, f);
        g.computeBoundingBox();
        const box = g.boundingBox;
        expect(box?.min.x).toBeGreaterThanOrEqual(d.x0 - 3);
        expect(box?.max.x).toBeLessThanOrEqual(d.x1 + 3);
        expect(box?.max.z).toBeLessThanOrEqual(O.FACE_Z + O.LIP_OUT + 1e-6);
      }
  });

  it('leaves the run band clear: below 1.5 m nothing stands in front of the sill', () => {
    for (const f of FORMATIONS)
      for (const d of DEFS) {
        const p = rockOutcropGeometry(d, 'high', undefined, f).getAttribute('position');
        for (let i = 0; i < p.count; i++)
          if (p.getY(i) < d.waterY + 1.5) expect(p.getZ(i)).toBeLessThanOrEqual(O.FACE_Z + 0.3 + 1e-6);
      }
  });

  it('lets the camera see the front row in the crack: no rock blocks the view out of the mouth', () => {
    const slots: RockSlot[] = [];
    const out = new Vector3(0, 0.3, 1).normalize();
    for (const f of FORMATIONS)
      for (const d of DEFS) {
        const g = rockOutcropGeometry(d, 'high', undefined, f);
        planRockSlots(
          d,
          ['rabbit', 'rabbit', 'rabbit', 'rabbit', 'rabbit', 'deer', 'deer', 'deer', 'deer', 'owlet'],
          slots,
        );
        // The front row's slots: deeper rows fade into the dark behind the veil by design (decision 65).
        for (const s of slots.slice(0, 10).filter((s) => s.row === 0)) {
          const eye = new Vector3(s.x, d.waterY + s.rise + 0.3, s.z);
          expect(blocked(g, eye, out, 10), `${f} rock ${d.id} row ${s.row} at ${s.x.toFixed(2)}`).toBe(false);
        }
      }
  });

  it('closes the crack under the lip: looking up from the floor meets rock, not sky', () => {
    const up = new Vector3(0, 1, 0);
    for (const f of FORMATIONS)
      for (const d of DEFS) {
        const g = rockOutcropGeometry(d, 'medium', undefined, f);
        const mid = (d.shelter.x0 + d.shelter.x1) / 2;
        for (const dz of [0.5, 1.1, 1.8])
          expect(
            blocked(g, new Vector3(mid, d.waterY + 0.6, O.FACE_Z - dz), up, mouthHeight(d) + 3),
            `${f} rock ${d.id}`,
          ).toBe(true);
      }
  });

  it('faces its rock outward: what the camera and the sky see first is a front face, so nothing is culled inside out', () => {
    const hit = new Vector3();
    for (const f of FORMATIONS) {
      const d = DEFS[13] as RefugeDefOf<'rock'>;
      const g = rockOutcropGeometry(d, 'medium', undefined, f);
      let front = 0;
      let back = 0;
      for (let px = d.x0 + 1; px < d.x1 - 1; px += 1.5)
        for (const [o, dir] of [
          [new Vector3(px, d.waterY + 2.5, 40), new Vector3(0, 0, -1)],
          [new Vector3(px, d.waterY + 40, O.FACE_Z - 3), new Vector3(0, -1, 0)],
        ] as const) {
          if (!nearest(g, o, dir, 80, hit)) continue;
          if (hit.dot(dir) < 0) front++;
          else back++;
        }
      expect(front, f).toBeGreaterThan(10);
      expect(back, f).toBe(0);
    }
  });

  it('stands the pile at least 3.5 and the knoll 4 drawn foxes tall at every actor scale (decision 66)', () => {
    for (const f of FORMATIONS)
      for (const base of [1, 1.25, 1.9, 2.2])
        for (const d of DEFS) {
          const g = rockOutcropBuild(d, 'medium', undefined, f, base).geometry;
          g.computeBoundingBox();
          const fox = O.FOX_M * base * O.WIDE_MAX;
          const top = (g.boundingBox?.max.y ?? 0) - d.waterY;
          expect(top / fox, `${f} ×${base} rock ${d.id}`).toBeGreaterThanOrEqual(f === 'pile' ? 3.4 : 3.9);
        }
  });

  it('paints the pile’s moss only on upward-facing rock, never per triangle (decision 67)', () => {
    for (const d of DEFS) {
      const g = rockOutcropBuild(d, 'high', undefined, 'pile').geometry;
      const n = g.getAttribute('normal');
      const em = g.getAttribute('aEm');
      for (let i = 0; i < n.count; i++) if (em.getW(i) > 0.3) expect(n.getY(i), `rock ${d.id}`).toBeGreaterThan(O.MOSS_NY0);
      // Indexed and shared: a vertex carries one colour into every triangle around it.
      expect(g.index?.count ?? 0).toBeGreaterThan(2 * n.count);
    }
  });
});
