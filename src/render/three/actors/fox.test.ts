// @vitest-environment node
import { Color, Vector4 } from 'three';
import { buildModel } from '../../../../scripts/assets/models';
import { parseManifest } from '../../../content/manifest';
import { ContentRegistry } from '../../../content/registry';
import { validateEntry, type ContentEntry } from '../../../content/schema';
import { parseAuthored } from '../content/gltf';
import { createFogUniforms, type ActorUniforms } from '../materials';
import { FoxActor } from './fox';

const licence = { origin: 'authored', spdx: 'MIT', author: 'Ember Run' } as const;
const fox = { contract: 1, id: 'fox', type: 'species', sizeClass: 'small-animal', heightM: 0.77, motion: 'skinned', skeleton: 'quadruped', critical: true, source: { kind: 'procedural', generator: 'fox', params: {} }, licence } as const;
const quad: ContentEntry = { ...fox, id: 'q', heightM: 0.45, critical: false, source: { kind: 'authored', tiers: { high: 'q/high.glb', medium: 'q/medium.glb', low: 'q/low.glb' } } };
const registry = new ContentRegistry(
  parseManifest({ '/content/species/fox.json': fox, '/content/fixtures/species/q.json': quad }, Object.fromEntries(['high', 'medium', 'low'].map((t) => [`/assets/fixtures/species/q/${t}.glb`, `${t}.glb`])), validateEntry),
);
const ember = { uEmber: { value: new Vector4() }, uEmberCol: { value: new Color() } };
const uniforms: ActorUniforms = { uRim: { value: 0 }, uLift: { value: 0 }, uSoak: { value: 0 }, ...ember };

/** The fixture quadruped parsed as `q`'s handle at `tier`. */
async function quadHandle(tier: 'high' | 'low') {
  const b = await buildModel({ skeleton: 'quadruped', boxes: 2, tails: 2 });
  return Object.assign(await parseAuthored(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer, quad, { fog: createFogUniforms(), ember }), { id: 'q', tier });
}

describe('FoxActor with an authored quadruped swapped in (?swap=fox:<fixture>)', () => {
  it('rides the snout on the handle’s mouth socket, fits the fox height, and is lit by the handle’s look (the one the view’s mood drives)', async () => {
    const handle = await quadHandle('high');
    const actor = new FoxActor(registry, handle, null, uniforms);
    const mouth = actor.root.getObjectByName('socket_mouth');
    expect(mouth?.children).toHaveLength(1);
    expect(actor.root.children[1]?.scale.x).toBeCloseTo(0.77 / 0.45, 6);
    expect(actor.look).toBe(handle.look);
  });

  it('a tier swap rebuilds it from the new handle: one instance, the snout on the new mouth socket, the new look', async () => {
    const actor = new FoxActor(registry, await quadHandle('high'), null, uniforms);
    const old = actor.root.children[1];
    const low = await quadHandle('low');
    actor.retarget(low);
    expect(old?.parent).toBeNull();
    expect(actor.root.children).toHaveLength(2);
    expect(actor.root.getObjectByName('socket_mouth')?.children).toHaveLength(1);
    expect(actor.root.children[1]?.scale.x).toBeCloseTo(0.77 / 0.45, 6);
    expect(actor.look).toBe(low.look);
  });
});
