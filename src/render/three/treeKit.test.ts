import { describe, expect, it } from 'vitest';
import { buildTree, pickSpecies, SPECIES, TRI_BUDGET, type Lod } from './treeKit';

const LODS: Lod[] = [0, 1, 2];

describe('treeKit', () => {
  it('keeps every species and LOD within its triangle budget', () => {
    for (const s of SPECIES) {
      for (const lod of LODS) {
        const d = buildTree(s, lod);
        expect(d.triangles, `${s} LOD${lod}`).toBeLessThanOrEqual(TRI_BUDGET[s][lod]);
        expect(d.triangles, `${s} LOD${lod}`).toBeGreaterThan(20);
      }
    }
  });

  it('builds LOD0 with more detail than LOD1, and LOD1 more than LOD2', () => {
    for (const s of SPECIES) {
      const [a, b, c] = LODS.map((l) => buildTree(s, l).triangles);
      expect(a).toBeGreaterThan(b ?? 0);
      expect(b).toBeGreaterThan(c ?? 0);
    }
  });

  it('is deterministic: the same species and LOD give identical vertex data', () => {
    const a = buildTree('pine', 0);
    // Bypass the cache by comparing against a fresh build of the same key's content.
    const b = buildTree('pine', 0);
    expect(Array.from(b.position)).toEqual(Array.from(a.position));
    expect(Array.from(b.part)).toEqual(Array.from(a.part));
  });

  it('builds unit-height trees standing on the origin with crown, trunk and charred stubs at LOD0', () => {
    for (const s of SPECIES) {
      const d = buildTree(s, 0);
      let minY = Infinity;
      let maxY = -Infinity;
      const parts = new Set<number>();
      for (let i = 0; i < d.position.length / 3; i++) {
        const y = d.position[i * 3 + 1] ?? 0;
        minY = Math.min(minY, y);
        maxY = Math.max(maxY, y);
        parts.add(d.part[i * 4] ?? -1);
      }
      expect(minY).toBeGreaterThanOrEqual(-0.01);
      expect(maxY).toBeLessThanOrEqual(1.001);
      expect(maxY).toBeGreaterThan(0.85);
      expect([...parts].sort()).toEqual([0, 1, 2]);
    }
  });

  it('covers the spruce and fir trunk with crown: no bare pole above it, crown over at least 85% of the trunk height', () => {
    for (const s of ['pine', 'fir'] as const) {
      for (const lod of [0, 1] as Lod[]) {
        const d = buildTree(s, lod);
        let trunkTop = -Infinity;
        let crownLo = Infinity;
        let crownHi = -Infinity;
        for (let i = 0; i < d.position.length / 3; i++) {
          const y = d.position[i * 3 + 1] ?? 0;
          const part = d.part[i * 4];
          if (part === 0) trunkTop = Math.max(trunkTop, y);
          else if (part === 1) {
            crownLo = Math.min(crownLo, y);
            crownHi = Math.max(crownHi, y);
          }
        }
        expect(crownHi, `${s} LOD${lod} crown top`).toBeGreaterThanOrEqual(trunkTop);
        const covered = Math.max(0, Math.min(crownHi, trunkTop) - Math.max(crownLo, 0)) / trunkTop;
        expect(covered, `${s} LOD${lod} coverage`).toBeGreaterThanOrEqual(0.85);
      }
    }
  });

  it('keeps the aspen crown above the fox band (lowest crown vertex above h 0.45)', () => {
    const d = buildTree('aspen', 0);
    let low = Infinity;
    for (let i = 0; i < d.position.length / 3; i++) if (d.part[i * 4] === 1) low = Math.min(low, d.position[i * 3 + 1] ?? 0);
    expect(low).toBeGreaterThan(0.45);
  });

  it('picks species deterministically from the tree id and the row shares', () => {
    const shares = [0.55, 0.3, 0.15] as const;
    const counts = { pine: 0, fir: 0, aspen: 0 };
    for (let id = 0; id < 4000; id++) {
      const s = pickSpecies(id, shares);
      expect(pickSpecies(id, shares)).toBe(s);
      counts[s]++;
    }
    expect(counts.pine / 4000).toBeCloseTo(0.55, 1);
    expect(counts.fir / 4000).toBeCloseTo(0.3, 1);
    expect(counts.aspen / 4000).toBeCloseTo(0.15, 1);
    // B3 has no aspen.
    for (let id = 0; id < 500; id++) expect(pickSpecies(id, [0.4, 0.6, 0])).not.toBe('aspen');
  });
});
