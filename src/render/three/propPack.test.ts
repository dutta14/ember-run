// @vitest-environment node
import { Box3, Color, Vector3, Vector4 } from 'three';
import { buildModel } from '../../../scripts/assets/models';
import type { ContentEntry } from '../../content/schema';
import { boulderKit, logKit, stumpKit } from './content/generators/props';
import { parseAuthored } from './content/gltf';
import type { HandleOf } from './content/kit';
import { createFogUniforms } from './materials';
import { packProps, type PropHandle } from './propPack';
import { KIND_ATTR, PROP_BOULDER, PROP_BOULDER_B, PROP_BOULDER_C, PROP_LOG, PROP_STUMP } from './propKinds';

const crate: ContentEntry = {
  contract: 1,
  id: 'test-crate',
  type: 'props',
  sizeClass: 'prop-small',
  heightM: 0.5,
  motion: 'static',
  critical: false,
  source: { kind: 'authored', tiers: { high: 'c/high.glb', medium: 'c/medium.glb', low: 'c/low.glb' } },
  licence: { origin: 'authored', spdx: 'MIT', author: 'Ember Run' },
};
const ctx = { fog: createFogUniforms(), ember: { uEmber: { value: new Vector4() }, uEmberCol: { value: new Color() } } };
const procedural = <T extends object>(k: T, id: string): T & { id: string; tier: 'high' } => Object.assign(k, { id, tier: 'high' as const });

async function authoredCrate(): Promise<HandleOf<'model'>> {
  const b = await buildModel({ pieces: [{ at: [0, 0.25, 0], half: [0.25, 0.25, 0.25], rgb: [0.5, 0.25, 0.1] }] });
  const m = await parseAuthored(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer, crate, ctx);
  return Object.assign(m, { id: 'test-crate', tier: 'high' as const });
}

/** Bounds and vertex count of the packed vertices of mesh kind `k`. */
function kind(g: ReturnType<typeof packProps>, k: number): { box: Box3; n: number } {
  const pos = g.getAttribute('position');
  const kinds = g.getAttribute(KIND_ATTR);
  const box = new Box3();
  let n = 0;
  for (let i = 0; i < pos.count; i++) if (kinds.getX(i) === k) n++, box.expandByPoint(new Vector3().fromBufferAttribute(pos, i));
  return { box, n };
}

describe('propPack.ts: an authored static prop as its own slot of the packed mesh', () => {
  const kits = (): Record<'boulder' | 'log' | 'stump', PropHandle> => ({ boulder: procedural(boulderKit(), 'boulder'), log: procedural(logKit(), 'log'), stump: procedural(stumpKit(), 'stump') });

  it('bakes a static model into the log slot, stretched to the log box and coloured by its material, leaving the other kinds as they were', async () => {
    const before = packProps(kits());
    const after = packProps({ ...kits(), log: await authoredCrate() });
    const log = kind(after, PROP_LOG);
    expect(log.n).toBe(36);
    expect([log.box.min.toArray(), log.box.max.toArray()].flat().map((v) => +v.toFixed(5))).toEqual([-0.5, -1, -1, 0.5, 1, 1]);
    const col = after.getAttribute('color');
    const i = Array.from({ length: col.count }, (_, j) => j).find((j) => after.getAttribute(KIND_ATTR).getX(j) === PROP_LOG) ?? -1;
    expect([col.getX(i), col.getY(i), col.getZ(i)].map((v) => +v.toFixed(2))).toEqual([0.5, 0.25, 0.1]);
    for (const k of [PROP_BOULDER, PROP_BOULDER_B, PROP_BOULDER_C, PROP_STUMP]) expect(kind(after, k)).toEqual(kind(before, k));
  });

  it('fills all three boulder variants from one authored boulder, and a stump on the same path', async () => {
    const g = packProps({ ...kits(), boulder: await authoredCrate(), stump: await authoredCrate() });
    const [a, b, c] = [PROP_BOULDER, PROP_BOULDER_B, PROP_BOULDER_C].map((k) => kind(g, k));
    expect([a?.n, b?.n, c?.n]).toEqual([36, 36, 36]);
    expect(a?.box.max.toArray().map((v) => +v.toFixed(5))).toEqual([0.4, 0.6, 0.4]);
    expect(kind(g, PROP_STUMP).box.max.toArray().map((v) => +v.toFixed(5))).toEqual([1, 1, 1]);
  });
});
