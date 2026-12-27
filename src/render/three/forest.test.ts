import type { BufferAttribute, Material, MeshLambertMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import type { HandleOf } from './content/kit';
import { treeKit } from './content/generators/trees';
import { Forest } from './forest';
import { createFogUniforms } from './materials';
import { buildTree } from './treeKit';
import { SPECIES, type Species } from './treeSpecies';

const LODS = [0, 1, 2] as const;
const kit = (sp: Species): HandleOf<'kit'> => ({ ...treeKit(sp), id: sp, tier: 'high' });
const forest = (): Forest => new Forest(createFogUniforms(), { pine: kit('pine'), fir: kit('fir'), aspen: kit('aspen') });

function treeMats(f: Forest): MeshLambertMaterial[] {
  return [...new Set(f.meshes.map((m) => m.material as MeshLambertMaterial))];
}

describe('Forest (M4.95 cards)', () => {
  it('keeps one instanced mesh per species x LOD, each uploading the generator card attribute and triangle count', () => {
    const f = forest();
    expect(f.meshes.map((m) => m.name)).toEqual(SPECIES.flatMap((s) => LODS.map((l) => `tree-${s}-${l}`)));
    for (const s of SPECIES) {
      for (const lod of LODS) {
        const mesh = f.meshes.find((m) => m.name === `tree-${s}-${lod}`);
        const d = buildTree(s, lod);
        const card = mesh?.geometry.getAttribute('aCard') as BufferAttribute | undefined;
        expect(card?.itemSize, `${s} LOD${lod}`).toBe(4);
        expect(Array.from(card?.array ?? [])).toEqual(Array.from(d.card));
        expect(mesh?.geometry.getAttribute('position').count, `${s} LOD${lod}`).toBe(d.triangles * 3);
      }
    }
  });

  it('casts card shadows from LOD0 only, with an alpha-tested depth material on every tree mesh', () => {
    const f = forest();
    for (const m of f.meshes) {
      expect(m.castShadow, m.name).toBe(m.name.endsWith('-0'));
      expect(m.customDepthMaterial, m.name).toBeDefined();
    }
  });

  it('turns alpha-to-coverage on for every tree material and raises uA2C when the target is multisampled', () => {
    const f = forest();
    f.setAlphaToCoverage(true);
    for (const m of treeMats(f)) expect(m.alphaToCoverage).toBe(true);
    expect(f.shared.uA2C.value).toBe(1);
  });

  it('switches back to the hard alpha test (flag off, uA2C 0) when the target stops being multisampled', () => {
    const f = forest();
    f.setAlphaToCoverage(true);
    f.setAlphaToCoverage(false);
    for (const m of treeMats(f)) expect(m.alphaToCoverage).toBe(false);
    expect(f.shared.uA2C.value).toBe(0);
  });

  it('recompiles the tree programs only when the alpha-to-coverage state actually changes', () => {
    const f = forest();
    const mats = treeMats(f);
    const v0 = mats.map((m) => m.version);
    f.setAlphaToCoverage(false);
    expect(mats.map((m) => m.version)).toEqual(v0);
    f.setAlphaToCoverage(true);
    const v1 = mats.map((m) => m.version);
    for (let i = 0; i < mats.length; i++) expect(v1[i]).toBeGreaterThan(v0[i] ?? 0);
    f.setAlphaToCoverage(true);
    expect(mats.map((m) => m.version)).toEqual(v1);
  });

  it('leaves the shadow depth materials on their own alpha test whatever the colour pass uses', () => {
    const f = forest();
    const depth = (): Material[] => f.meshes.map((m) => m.customDepthMaterial as Material);
    const before = depth().map((m) => [m.alphaToCoverage, m.version]);
    f.setAlphaToCoverage(true);
    expect(depth().map((m) => [m.alphaToCoverage, m.version])).toEqual(before);
    for (const m of depth()) expect(m.alphaToCoverage).toBe(false);
  });
});
