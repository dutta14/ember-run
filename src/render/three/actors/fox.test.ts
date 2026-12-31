// @vitest-environment node
import { Color, Matrix4, Vector4 } from 'three';
import { buildModel } from '../../../../scripts/assets/models';
import { parseManifest } from '../../../content/manifest';
import { ContentRegistry } from '../../../content/registry';
import { validateEntry, type ContentEntry } from '../../../content/schema';
import type { Rabbit } from '../../../sim/followers';
import type { Species } from '../../../sim/species';
import { parseAuthored } from '../content/gltf';
import { createContentLoader } from '../content/loader';
import type { ContentHandle } from '../content/types';
import type { Frame } from '../frame';
import { createFogUniforms, type ActorUniforms } from '../materials';
import { RIDE_SEATS } from '../species/owlMotion';
import { restPose } from '../species/types';
import { FoxActor } from './fox';
import type { FollowerDraw } from './followerDraw';
import type { ActorParts } from './parts';
import { Riders } from './riders';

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

describe("riders on an authored fox's socket_back (decision 34)", () => {
  type Model = Extract<ContentHandle, { form: 'model' }>;
  /** `h` with its `socket_back` turned and scaled off the body's axes at rest, as a glTF rig's socket may be. */
  const turned = (h: Model): Model =>
    Object.assign(Object.create(Object.getPrototypeOf(h) as object) as Model, h, {
      instantiate: (p: Parameters<Model['instantiate']>[0]) => {
        const inst = h.instantiate(p);
        inst.socket('socket_back')?.rotation.set(0.4, -0.7, 0.5);
        inst.socket('socket_back')?.scale.set(1.3, 0.8, 1.1);
        return inst;
      },
    });
  /** Each riding seat's world matrix on `fox`, as `Riders.drawRider` pushes it. */
  function seats(fox: FoxActor): Matrix4[] {
    const out: Matrix4[] = [];
    const draw = { push: (m: Matrix4) => out.push(m.clone()) };
    const species = { rabbit: draw, deer: draw, owlet: draw } as unknown as Record<Species, FollowerDraw>;
    const riders = new Riders(fox, species, { rabbit: null, deer: null, owlet: null }, {} as ActorParts, restPose());
    const f = { time: 0, flags: { reducedMotion: true } } as unknown as Frame;
    RIDE_SEATS.forEach((_, i) => riders.drawRider(f, { kind: 'owlet', id: i } as unknown as Rabbit, i));
    return out;
  }
  function place(fox: FoxActor): FoxActor {
    fox.root.scale.setScalar(1.9);
    fox.root.rotation.y = 0.3;
    fox.root.position.set(4, 1, -2);
    fox.root.updateMatrixWorld(true);
    return fox;
  }
  const procedural = async (): Promise<FoxActor> => {
    const h = await createContentLoader(registry, { fog: createFogUniforms(), ember }).acquire('fox', 'high');
    if (h.form !== 'model') throw new Error('the fox is a model');
    return place(new FoxActor(registry, h, null, uniforms));
  };
  function expectSame(a: Matrix4[], b: Matrix4[]): void {
    expect(a).toHaveLength(RIDE_SEATS.length);
    a.forEach((m, i) => m.elements.forEach((e, k) => expect(e, `seat ${i} [${k}]`).toBeCloseTo(b[i]?.elements[k] ?? NaN, 4)));
  }

  it('seats the riders where the procedural fox does on an authored fox fitted to a non-unit scale with a turned socket', async () => {
    expectSame(seats(place(new FoxActor(registry, turned(await quadHandle('high')), null, uniforms))), seats(await procedural()));
  });

  it('keeps that seat after a tier swap made while the body is pitched and squashed', async () => {
    const fox = place(new FoxActor(registry, turned(await quadHandle('high')), null, uniforms));
    fox.body.rotation.z = 0.35;
    fox.body.position.y = 0.06;
    fox.body.scale.set(1.15, 0.85, 1);
    fox.retarget(turned(await quadHandle('low')));
    expect(fox.body.rotation.z).toBe(0.35);
    fox.body.rotation.z = 0;
    fox.body.position.y = 0;
    fox.body.scale.set(1, 1, 1);
    fox.root.updateMatrixWorld(true);
    expectSame(seats(fox), seats(await procedural()));
  });
});
