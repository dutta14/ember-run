// @vitest-environment node
import { buildModel } from '../../../../scripts/assets/models';
import { parseTree } from './treeConform';

type V3 = [number, number, number];
const bytes = async (pieces: { at: V3; half: V3; material: string }[]): Promise<ArrayBuffer> => {
  const b = await buildModel({ pieces });
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
};
// A 0.2 m trunk to 2 m, then a 1 m crown box to 4 m, offset along glTF +Z (the model's front).
const TREE = [
  { at: [0, 1, 0.5] as V3, half: [0.1, 1, 0.1] as V3, material: 'trunk' },
  { at: [0, 3, 0.5] as V3, half: [1, 1, 1] as V3, material: 'foliage' },
];

describe('treeConform.ts: an authored static tree as a kit', () => {
  it('bakes it to unit height on y = 0, trunk then foliage, with aPart from the material names and no cards', async () => {
    const kit = await parseTree(await bytes(TREE), 't.glb');
    const g = kit.pieces[0];
    if (!g) throw new Error('no piece');
    expect(kit.pieces).toEqual([g, g, g]);
    expect([kit.form, kit.kind, kit.stats.triangles]).toEqual(['kit', 'authored', 24]);
    const pos = g.getAttribute('position');
    const part = g.getAttribute('aPart');
    g.computeBoundingBox();
    expect(g.boundingBox?.min.y).toBeCloseTo(0, 6);
    expect(g.boundingBox?.max.y).toBeCloseTo(1, 6);
    // Turned to game axes: glTF +Z is game +X; scaled by 1/4.
    expect(g.boundingBox?.max.x).toBeCloseTo((0.5 + 1) / 4, 6);
    const trunk = Array.from({ length: pos.count }, (_, i) => i).filter((i) => part.getX(i) === 0);
    expect(trunk).toEqual(Array.from({ length: 36 }, (_, i) => i));
    for (let i = 0; i < pos.count; i++) {
      expect([part.getY(i), part.getZ(i), part.getW(i)]).toEqual([pos.getY(i), part.getX(i), 0]);
    }
    expect(Array.from(g.getAttribute('aAnchor').array).every((v) => v === 0)).toBe(true);
    expect(Array.from(g.getAttribute('aCard').array).every((v) => v === 0)).toBe(true);
    expect(g.getAttribute('normal').count).toBe(pos.count);
  });

  it('fails a tree whose material is not trunk or foliage, naming the file', async () => {
    const bark = [{ ...TREE[0], material: 'bark' } as (typeof TREE)[number], TREE[1] as (typeof TREE)[number]];
    await expect(parseTree(await bytes(bark), 'trees/t/low.glb')).rejects.toThrow('trees/t/low.glb: tree material "bark" is not "trunk" or "foliage"');
  });
});
