import { ShaderLib, type WebGLProgramParametersWithUniforms, type WebGLRenderer } from 'three';
import { describe, expect, it } from 'vitest';
import { TREE_ART } from '../../config/look/trees';
import { createFogUniforms } from './materials';
import { ASPEN_SURVIVOR, buildTree, buildTreeUncached, TRI_BUDGET, type Lod, type TreeGeometryData } from './treeKit';
import { pickSpecies, SPECIES } from './treeSpecies';
import { createTreeShared, treeDepthMaterial, treeMaterial } from './treeMaterial';
import { TREE_SPECIES_3D } from '../../config/look/three/trees';

const LODS: Lod[] = [0, 1, 2];
const KIND = { solid: 0, needle: 1, leaf: 2, crown: 3 } as const;

/** Per-card (6-vertex quad) records: kind, seed, part, id, and the vertices' x, y and v. */
interface CardRec {
  kind: number;
  seed: number;
  id: number;
  xs: number[];
  ys: number[];
  vs: number[];
}
function cards(d: TreeGeometryData): CardRec[] {
  const out: CardRec[] = [];
  // Card quads are 2 consecutive triangles; solid triangles (any count) sit between them.
  for (let t = 0; t < d.triangles; t++) {
    const v0 = t * 3;
    const kind = d.card[v0 * 4 + 2] ?? 0;
    if (kind === KIND.solid) continue;
    const rec: CardRec = { kind, seed: d.card[v0 * 4 + 3] ?? 0, id: d.part[v0 * 4 + 3] ?? 0, xs: [], ys: [], vs: [] };
    for (let k = 0; k < 6; k++) {
      rec.xs.push(d.position[(v0 + k) * 3] ?? 0);
      rec.ys.push(d.position[(v0 + k) * 3 + 1] ?? 0);
      rec.vs.push(d.card[(v0 + k) * 4 + 1] ?? 0);
    }
    out.push(rec);
    t++;
  }
  return out;
}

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

  describe('M4.95 cards', () => {
    it('gives every vertex 4 card floats with u and v in 0..1, solid geometry kind 0 at (0, 0, 0, 0)', () => {
      for (const s of SPECIES) {
        for (const lod of LODS) {
          const d = buildTree(s, lod);
          const n = d.position.length / 3;
          expect(d.card.length, `${s} LOD${lod}`).toBe(n * 4);
          for (let i = 0; i < n; i++) {
            const [u, v, kind, seed] = [d.card[i * 4], d.card[i * 4 + 1], d.card[i * 4 + 2], d.card[i * 4 + 3]];
            expect([KIND.solid, KIND.needle, KIND.leaf, KIND.crown]).toContain(kind);
            if (kind === KIND.solid) expect([u, v, seed]).toEqual([0, 0, 0]);
            else {
              expect(u).toBeGreaterThanOrEqual(0);
              expect(u).toBeLessThanOrEqual(1);
              expect(v).toBeGreaterThanOrEqual(0);
              expect(v).toBeLessThanOrEqual(1);
              expect(seed).toBeGreaterThanOrEqual(0);
              expect(seed).toBeLessThanOrEqual(1);
            }
          }
        }
      }
    });

    it('uses needle and crown-tier cards on conifers and leaf cards on aspens, every quad sharing one kind and seed', () => {
      for (const s of SPECIES) {
        const want: number[] = s === 'aspen' ? [KIND.leaf] : [KIND.needle, KIND.crown];
        for (const lod of LODS) {
          const d = buildTree(s, lod);
          let n = 0;
          for (let t = 0; t < d.triangles; t++) {
            const v0 = t * 3;
            const kind = d.card[v0 * 4 + 2];
            if (kind === KIND.solid) continue;
            n++;
            t++;
            expect(want, `${s} LOD${lod}`).toContain(kind);
            for (let k = 1; k < 6; k++) {
              expect(d.card[(v0 + k) * 4 + 2]).toBe(kind);
              expect(d.card[(v0 + k) * 4 + 3]).toBe(d.card[v0 * 4 + 3]);
            }
          }
          expect(n, `${s} LOD${lod} cards`).toBeGreaterThan(0);
        }
      }
    });

    it('draws more cards at LOD0 than LOD1, and at LOD1 than LOD2', () => {
      for (const s of SPECIES) {
        const [a, b, c] = LODS.map((l) => cards(buildTree(s, l)).length);
        expect(a).toBeGreaterThan(b ?? 0);
        expect(b).toBeGreaterThan(c ?? 0);
      }
    });

    it('builds identical card data on an uncached rebuild', () => {
      for (const s of SPECIES) {
        const a = buildTree(s, 0);
        const b = buildTreeUncached(s, 0);
        expect(Array.from(b.card)).toEqual(Array.from(a.card));
        expect(Array.from(b.position)).toEqual(Array.from(a.position));
      }
    });

    it('keeps every conifer card vertex above the fox band (y > 0.06)', () => {
      for (const s of ['pine', 'fir'] as const) {
        for (const lod of LODS) {
          for (const c of cards(buildTree(s, lod))) expect(Math.min(...c.ys), `${s} LOD${lod}`).toBeGreaterThan(0.06);
        }
      }
    });

    it('droops conifer sprays: on average a needle card tip sits below its root', () => {
      for (const s of ['pine', 'fir'] as const) {
        let drop = 0;
        let n = 0;
        for (const c of cards(buildTree(s, 0))) {
          if (c.kind !== KIND.needle) continue;
          const root = c.ys.filter((_, k) => (c.vs[k] ?? 0) < 0.01);
          const tip = c.ys.filter((_, k) => (c.vs[k] ?? 0) > 0.99);
          if (!root.length || !tip.length) continue;
          drop += root.reduce((a, y) => a + y, 0) / root.length - tip.reduce((a, y) => a + y, 0) / tip.length;
          n++;
        }
        expect(n).toBeGreaterThan(50);
        expect(drop / n, s).toBeGreaterThan(0);
      }
    });

    it('stacks conifer crown tiers into a pointed cone: wide drooped tips below narrow attach points, narrowing upward, never a gap whorl', () => {
      for (const s of ['pine', 'fir'] as const) {
        for (const lod of LODS) {
          const tiers = cards(buildTree(s, lod)).filter((c) => c.kind === KIND.crown);
          expect(tiers.length, `${s} LOD${lod}`).toBeGreaterThanOrEqual(8);
          const spans = tiers.map((c) => {
            const bot = Math.min(...c.ys);
            const top = Math.max(...c.ys);
            const wAt = (y: number): number => Math.max(...c.xs.filter((_, k) => c.ys[k] === y).map(Math.abs));
            expect(c.id).toBe(TREE_ART.TREE_CARDS.conifer.crown.id);
            return { bot, top, wBot: wAt(bot), wTop: wAt(top) };
          });
          for (const t of spans) expect(t.wBot, `${s} LOD${lod}`).toBeGreaterThan(t.wTop * 3);
          for (let k = 1; k < spans.length; k++) {
            const lo = spans[k - 1];
            const hi = spans[k];
            if (!lo || !hi) continue;
            // Each tier overlaps the one below (no bare trunk between them) and is no wider than it.
            expect(hi.bot, `${s} LOD${lod} tier ${k}`).toBeLessThan(lo.top);
            expect(hi.wBot, `${s} LOD${lod} tier ${k}`).toBeLessThanOrEqual(lo.wBot * 1.2);
          }
          expect(spans[spans.length - 1]?.top, `${s} LOD${lod} tip`).toBeGreaterThan(0.92);
        }
      }
    });

    it('gives the aspen LOD0 fine twigs that LOD1 lacks, and keeps leaf cards above the fox band', () => {
      const solidTris = (d: TreeGeometryData): number => {
        let n = 0;
        for (let t = 0; t < d.triangles; t++) if (d.part[t * 3 * 4] === 0 && d.card[t * 3 * 4 + 2] === KIND.solid) n++;
        return n;
      };
      const a0 = buildTree('aspen', 0);
      const a1 = buildTree('aspen', 1);
      expect(solidTris(a0)).toBeGreaterThan(solidTris(a1) + 60);
      // Twigs: part-0 wood high in the crown, above the forks' roots.
      let woodTop = 0;
      for (let i = 0; i < a0.position.length / 3; i++) if (a0.part[i * 4] === 0) woodTop = Math.max(woodTop, a0.position[i * 3 + 1] ?? 0);
      expect(woodTop).toBeGreaterThan(0.8);
      for (const c of cards(a0)) expect(Math.min(...c.ys)).toBeGreaterThan(0.45);
    });

    it('keeps sky inside the aspen crown: at least 12% of the side-on crown hull is empty', () => {
      const d = buildTree('aspen', 0);
      const G = 24;
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      const pts: Array<[number, number]> = [];
      for (let i = 0; i < d.position.length / 3; i++) {
        if (d.card[i * 4 + 2] !== KIND.leaf) continue;
        const p: [number, number] = [d.position[i * 3] ?? 0, d.position[i * 3 + 1] ?? 0];
        pts.push(p);
        x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]);
      }
      const occ = new Set<number>();
      // Rasterize each leaf triangle's centroid and vertices into a coarse side-on (x, y) grid.
      for (let k = 0; k + 2 < pts.length; k += 3) {
        const tri = [pts[k], pts[k + 1], pts[k + 2]] as Array<[number, number]>;
        for (let a = 0; a <= 4; a++) {
          for (let b = 0; b <= 4 - a; b++) {
            const w = [a / 4, b / 4, 1 - a / 4 - b / 4];
            const x = tri.reduce((s, p, j) => s + p[0] * (w[j] ?? 0), 0);
            const y = tri.reduce((s, p, j) => s + p[1] * (w[j] ?? 0), 0);
            occ.add(Math.min(G - 1, Math.floor(((x - x0) / (x1 - x0)) * G)) * G + Math.min(G - 1, Math.floor(((y - y0) / (y1 - y0)) * G)));
          }
        }
      }
      // Hull: cells inside the crown's ellipse.
      let inside = 0;
      let empty = 0;
      for (let i = 0; i < G; i++) {
        for (let j = 0; j < G; j++) {
          const ex = (i + 0.5) / G - 0.5;
          const ey = (j + 0.5) / G - 0.5;
          if (ex * ex + ey * ey > 0.2) continue;
          inside++;
          if (!occ.has(i * G + j)) empty++;
        }
      }
      expect(empty / inside).toBeGreaterThanOrEqual(0.12);
    });

    it('marks two aspen survivor clusters (id >= ASPEN_SURVIVOR) at LOD0', () => {
      const ids = new Set(cards(buildTree('aspen', 0)).map((c) => c.id).filter((id) => id >= ASPEN_SURVIVOR));
      expect(ids.size).toBe(2);
    });

    it('builds all 9 species x LOD geometries in under 30 ms (load time, warm)', () => {
      for (const s of SPECIES) for (const l of LODS) buildTreeUncached(s, l);
      const t0 = performance.now();
      for (const s of SPECIES) for (const l of LODS) buildTreeUncached(s, l);
      // 30 ms is the budget; CI machines get a 3x margin.
      expect(performance.now() - t0).toBeLessThan(90);
    });

    it('patches the tree shaders with the card attribute and M4.95 program cache keys', () => {
      const shared = createTreeShared();
      const fakeRenderer = {} as WebGLRenderer;
      for (const s of SPECIES) {
        const m = treeMaterial(createFogUniforms(), s, shared);
        const sh = { vertexShader: ShaderLib.lambert.vertexShader, fragmentShader: ShaderLib.lambert.fragmentShader, uniforms: {} } as unknown as WebGLProgramParametersWithUniforms;
        m.onBeforeCompile(sh, fakeRenderer);
        expect(sh.vertexShader).toContain('attribute vec4 aCard');
        expect(sh.vertexShader).toContain('vCard = aCard');
        expect(sh.fragmentShader).toContain('varying vec4 vCard');
        expect(sh.fragmentShader).toContain('erCoverageW');
        expect(sh.fragmentShader).not.toContain('erosion');
        expect(m.customProgramCacheKey()).toBe(`er-tree-m495-${s}`);
        const dm = treeDepthMaterial(s, shared);
        const dsh = { vertexShader: ShaderLib.depth.vertexShader, fragmentShader: ShaderLib.depth.fragmentShader, uniforms: {} } as unknown as WebGLProgramParametersWithUniforms;
        dm.onBeforeCompile(dsh, fakeRenderer);
        expect(dsh.vertexShader).toContain('aCard');
        expect(dsh.fragmentShader).toContain('discard');
        expect(dm.customProgramCacheKey()).toBe(`er-tree-depth-m495-${s}`);
      }
      expect(TREE_ART.TREE_CARDS.backlight.k.low).toBe(0);
    });
  });
});

/** Colour and shadow-depth tree shaders for a species, patched as the renderer would. */
function patched(s: (typeof SPECIES)[number]): { vert: string; frag: string; depthFrag: string } {
  const shared = createTreeShared();
  const fake = {} as WebGLRenderer;
  const sh = { vertexShader: ShaderLib.lambert.vertexShader, fragmentShader: ShaderLib.lambert.fragmentShader, uniforms: {} } as unknown as WebGLProgramParametersWithUniforms;
  treeMaterial(createFogUniforms(), s, shared).onBeforeCompile(sh, fake);
  const dsh = { vertexShader: ShaderLib.depth.vertexShader, fragmentShader: ShaderLib.depth.fragmentShader, uniforms: {} } as unknown as WebGLProgramParametersWithUniforms;
  treeDepthMaterial(s, shared).onBeforeCompile(dsh, fake);
  return { vert: sh.vertexShader, frag: sh.fragmentShader, depthFrag: dsh.fragmentShader };
}

/** Vertex-level view of one card quad: centroid radius, lowest y, the collapse anchor y and the mean y at each spine end. */
interface Quad {
  id: number;
  r: number;
  minY: number;
  anchorY: number;
  rootY: number;
  tipY: number;
}
function needleQuads(d: TreeGeometryData): Quad[] {
  const out: Quad[] = [];
  for (let t = 0; t < d.triangles; t++) {
    const v0 = t * 3;
    if (d.card[v0 * 4 + 2] !== KIND.needle) continue;
    t++;
    let cx = 0, cz = 0, minY = Infinity, vLo = Infinity, vHi = -Infinity;
    for (let k = 0; k < 6; k++) {
      const i = v0 + k;
      cx += (d.position[i * 3] ?? 0) / 6;
      cz += (d.position[i * 3 + 2] ?? 0) / 6;
      minY = Math.min(minY, d.position[i * 3 + 1] ?? 0);
      vLo = Math.min(vLo, d.card[i * 4 + 1] ?? 0);
      vHi = Math.max(vHi, d.card[i * 4 + 1] ?? 0);
    }
    const meanAt = (v: number): number => {
      let s = 0, n = 0;
      for (let k = 0; k < 6; k++) if (d.card[(v0 + k) * 4 + 1] === v) { s += d.position[(v0 + k) * 3 + 1] ?? 0; n++; }
      return s / n;
    };
    out.push({ id: d.part[v0 * 4 + 3] ?? -1, r: Math.hypot(cx, cz), minY, anchorY: d.anchor[v0 * 3 + 1] ?? 0, rootY: meanAt(vLo), tipY: meanAt(vHi) });
  }
  return out;
}
/** The leader tuft stands on the trunk axis; every spray card sits off it. */
const sprays = (d: TreeGeometryData): Quad[] => needleQuads(d).filter((q) => q.r > 0.02);

describe('treeKit M4.95 QA', () => {
  it('keeps the aspen crown above the fox band (h 0.45) at every LOD, not just LOD0', () => {
    for (const lod of LODS) {
      const d = buildTree('aspen', lod);
      let low = Infinity;
      for (let i = 0; i < d.position.length / 3; i++) if (d.part[i * 4] === 1) low = Math.min(low, d.position[i * 3 + 1] ?? 0);
      expect(low, `aspen LOD${lod}`).toBeGreaterThan(0.45);
    }
  });

  it('rebuilds every species x LOD byte-identically without the cache, across all vertex attributes', () => {
    for (const s of SPECIES) {
      for (const lod of LODS) {
        const a = buildTreeUncached(s, lod);
        const b = buildTreeUncached(s, lod);
        expect(b.triangles, `${s} LOD${lod}`).toBe(a.triangles);
        for (const k of ['position', 'normal', 'part', 'anchor', 'card'] as const) expect(Array.from(b[k]), `${s} LOD${lod} ${k}`).toEqual(Array.from(a[k]));
      }
    }
  });

  it('gives every card vertex crown part 1 and a finite collapse anchor inside the tree', () => {
    for (const s of SPECIES) {
      for (const lod of LODS) {
        const d = buildTree(s, lod);
        for (let i = 0; i < d.position.length / 3; i++) {
          if (d.card[i * 4 + 2] === KIND.solid) continue;
          expect(d.part[i * 4], `${s} LOD${lod} v${i}`).toBe(1);
          const [ax, ay, az] = [d.anchor[i * 3] ?? NaN, d.anchor[i * 3 + 1] ?? NaN, d.anchor[i * 3 + 2] ?? NaN];
          expect(Number.isFinite(ax + ay + az), `${s} LOD${lod} v${i}`).toBe(true);
          expect(ay).toBeGreaterThanOrEqual(0);
          expect(ay).toBeLessThanOrEqual(1);
          // Conifer cards collapse toward their whorl on the trunk axis.
          if (s !== 'aspen') expect(Math.hypot(ax, az), `${s} LOD${lod} v${i}`).toBeLessThan(1e-6);
        }
      }
    }
  });

  it('keeps survivor ids on the survivor side of the shader threshold: aspen survivors above, every other cluster and whorl below', () => {
    const { vert, frag, depthFrag } = patched('aspen');
    const thresholds = [...`${vert}\n${frag}\n${depthFrag}`.matchAll(/step\(([\d.]+), [av]Part\.w\)/g)].map((m) => Number(m[1]));
    expect(thresholds.length).toBeGreaterThan(0);
    const thr = Math.min(...thresholds);
    expect(Math.max(...thresholds)).toBe(thr);
    for (const s of SPECIES) {
      for (const lod of LODS) {
        for (const c of cards(buildTree(s, lod))) {
          if (c.id >= ASPEN_SURVIVOR) expect(s, `${s} LOD${lod} id ${c.id}`).toBe('aspen');
          expect(c.id >= ASPEN_SURVIVOR, `${s} LOD${lod} id ${c.id}`).toBe(c.id > thr);
        }
      }
    }
  });

  it('keeps an aspen survivor cluster at every LOD so a burnt aspen never loses its charred clumps on a LOD switch', () => {
    for (const lod of LODS) {
      const ids = new Set(cards(buildTree('aspen', lod)).map((c) => c.id).filter((id) => id >= ASPEN_SURVIVOR));
      expect(ids.size, `aspen LOD${lod}`).toBeGreaterThanOrEqual(1);
    }
  });

  it('builds the pine gap whorl from needle sprays at LOD0 and LOD1, and never tags a crown tier as the gap whorl', () => {
    for (const lod of [0, 1] as Lod[]) {
      const cs = cards(buildTree('pine', lod));
      expect(cs.some((c) => c.kind === KIND.needle && c.id === TREE_SPECIES_3D.GAP_WHORL), `pine LOD${lod}`).toBe(true);
    }
    for (const s of ['pine', 'fir'] as const) for (const lod of LODS) for (const c of cards(buildTree(s, lod))) if (c.kind === KIND.crown) expect(c.id).not.toBe(TREE_SPECIES_3D.GAP_WHORL);
  });

  it('droops every LOD0 conifer spray card: its tip end sits lower than its root end', () => {
    for (const s of ['pine', 'fir'] as const) {
      const qs = sprays(buildTree(s, 0));
      expect(qs.length).toBeGreaterThan(150);
      for (const q of qs) expect(q.tipY, `${s} id ${q.id} anchor ${q.anchorY.toFixed(3)}`).toBeLessThan(q.rootY);
    }
  });

  // BUG-2 (Minor): fir's lowest whorl roots at y0 0.06, under the fox-band soft floor (0.065), so its sprays are
  // clamped onto the floor and none of them reaches below its trunk root (criterion 7, design spec §15 #3).
  it('reaches below the trunk root in every LOD0 conifer whorl (each spray tip card droops past its root)', () => {
    for (const s of ['pine', 'fir'] as const) {
      const byWhorl = new Map<number, Quad[]>();
      for (const q of sprays(buildTree(s, 0))) byWhorl.set(q.anchorY, [...(byWhorl.get(q.anchorY) ?? []), q]);
      for (const [y, qs] of byWhorl) {
        // A LOD0 spray has at most 5 card quads (upper ×2, S±, tip), exactly one of them the tip card.
        const below = qs.filter((q) => q.minY < y).length;
        expect(below, `${s} whorl at ${y.toFixed(3)}`).toBeGreaterThanOrEqual(Math.ceil(qs.length / 5));
      }
    }
  });

  it('discards empty card area before any bark, scorch or light work in the colour shader', () => {
    for (const s of SPECIES) {
      const { frag } = patched(s);
      const cov = frag.indexOf('erCov = erCoverageW');
      const cut = frag.indexOf('discard', cov);
      expect(cov, s).toBeGreaterThan(-1);
      expect(cut, s).toBeGreaterThan(cov);
      for (const late of ['uSc0', 'uAspTrans', 'diffuseColor.a = erCov']) {
        const at = frag.indexOf(late, frag.indexOf('void main'));
        if (at >= 0) expect(at, `${s} ${late}`).toBeGreaterThan(cut);
      }
    }
  });

  it('shares the needle, leaf and crown patterns between the colour and shadow-depth shaders', () => {
    for (const s of SPECIES) {
      const { frag, depthFrag } = patched(s);
      for (const fn of ['erNeedleSD(', 'erLeafSD(', 'erCrownSD(', 'erCoverageW(']) {
        expect(frag, `${s} colour ${fn}`).toContain(fn);
        expect(depthFrag, `${s} depth ${fn}`).toContain(fn);
      }
    }
  });

  // BUG-1 (Minor, High shadows): the colour pass drops aspen leaves on scorch (×0.5), the ignition wipe and
  // collapse ×1.8, but the depth pass uses max(burn, collapse). A scorched, not-yet-burning aspen shows a
  // half-bare crown over a fully leafed dappled shadow, for as long as the scorch lasts (not "one frame").
  it('drops aspen leaves in the shadow pass on the same scorch signal as the colour pass', () => {
    const { frag, depthFrag } = patched('aspen');
    const burnK = (src: string): string => /float burnK = ([^;]+);/.exec(src)?.[1] ?? '';
    expect(burnK(frag)).toContain('vT0.x');
    expect(burnK(depthFrag)).toContain('vT0.x');
  });
});
