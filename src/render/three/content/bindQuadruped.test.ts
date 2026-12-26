// @vitest-environment node
import { Color, Quaternion, Vector4, type Bone, type Object3D } from 'three';
import { buildModel } from '../../../../scripts/assets/models';
import type { ContentEntry } from '../../../content/schema';
import { createFogUniforms } from '../materials';
import { FOX_BONE, FOX_TAIL_N } from '../species/fox';
import { createPose, FoxGaitDriver, QuadrupedBinding } from './bindQuadruped';
import { GENERATORS } from './generators';
import { parseAuthored } from './gltf';

const entry: ContentEntry = {
  contract: 1,
  id: 'test-quadruped',
  type: 'species',
  sizeClass: 'small-animal',
  heightM: 0.45,
  motion: 'skinned',
  skeleton: 'quadruped',
  critical: false,
  source: { kind: 'authored', tiers: { high: 'q/high.glb', medium: 'q/medium.glb', low: 'q/low.glb' } },
  licence: { origin: 'authored', spdx: 'MIT', author: 'Ember Run' },
};
const ctx = { fog: createFogUniforms(), ember: { uEmber: { value: new Vector4() }, uEmberCol: { value: new Color() } } };

async function authored(tails = 0): Promise<Object3D> {
  const b = await buildModel({ skeleton: 'quadruped', boxes: 2, tails });
  return (await parseAuthored(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer, entry, ctx)).instantiate().root;
}
const fox = (): Object3D => GENERATORS.fox(ctx, 'high', {}).instantiate().root;
const bone = (root: Object3D, name: string): Bone => root.getObjectByName(name) as Bone;

/** One trotting gait sample, half a cycle in. */
function sample(): ReturnType<typeof createPose> {
  const pose = createPose();
  new FoxGaitDriver(0.25).sample(pose, 4, 1, 1 / 60, 1);
  return pose;
}

describe('bindQuadruped.ts: today’s fox gait on contract bone names', () => {
  it('a gait sample bends the fox rig and the authored rig by the same angle, bone by bone', async () => {
    const pose = sample();
    const a = new QuadrupedBinding(fox());
    const b = new QuadrupedBinding(await authored());
    expect(a.ok && b.ok).toBe(true);
    a.apply(pose);
    b.apply(pose);
    // The authored fixture has tail_0 and tail_1 only.
    for (let i = 0; i <= FOX_BONE.tail + 1; i++) {
      expect(b.bendOf(i), `bone ${i}`).toBeCloseTo(a.bendOf(i) ?? NaN, 6);
      expect(a.bendOf(i), `bone ${i}`).toBeCloseTo(pose.bend[i] ?? NaN, 6);
    }
    expect(pose.bend[FOX_BONE.leg]).not.toBe(0);
  });

  it('writes the procedural fox’s bends about its local Z, like actors.ts', () => {
    const root = fox();
    const pose = sample();
    new QuadrupedBinding(root).apply(pose);
    expect(bone(root, 'fore_upper_r').rotation.z).toBeCloseTo(pose.bend[FOX_BONE.leg] ?? NaN, 6);
    expect(bone(root, 'hind_lower_l').rotation.z).toBeCloseTo(pose.bend[FOX_BONE.shin + 3] ?? NaN, 6);
  });

  it('drives tail_k for k < min(rig tails, 10) and leaves extra rig tail bones at rest', async () => {
    const root = await authored(FOX_TAIL_N + 2);
    const binding = new QuadrupedBinding(root);
    binding.apply(sample());
    expect(binding.bendOf(FOX_BONE.tail + FOX_TAIL_N - 1)).not.toBe(0);
    for (const k of [FOX_TAIL_N, FOX_TAIL_N + 1]) expect(bone(root, `tail_${k}`).quaternion.equals(new Quaternion())).toBe(true);
  });

  it('skips the tail bones a short rig lacks', async () => {
    const binding = new QuadrupedBinding(await authored());
    expect(() => binding.apply(sample())).not.toThrow();
    expect(binding.bendOf(FOX_BONE.tail + 2)).toBeNull();
  });

  it('two drivers half a cycle apart give different poses', () => {
    const [p, q] = [createPose(), createPose()];
    new FoxGaitDriver(0).sample(p, 4, 1, 1 / 60, 1);
    new FoxGaitDriver(0.5).sample(q, 4, 1, 1 / 60, 1);
    expect(p.bend[FOX_BONE.leg]).not.toBeCloseTo(q.bend[FOX_BONE.leg] ?? NaN, 3);
  });
});
