// @vitest-environment node
import { Color, Quaternion, Vector4 } from 'three';
import { buildModel } from '../../../../scripts/assets/models';
import type { ContentEntry } from '../../../content/schema';
import { createFogUniforms } from '../materials';
import { FOX_BONE, FOX_TAIL_N } from '../species/foxSkeleton';
import { createPose, QuadrupedBinding } from './bindQuadruped';
import { GENERATORS } from './generators';
import { parseAuthored } from './gltf';
import type { ContentInstance } from './types';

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

async function authored(tails = 0): Promise<ContentInstance> {
  const b = await buildModel({ skeleton: 'quadruped', boxes: 2, tails });
  return (await parseAuthored(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer, entry, ctx)).instantiate();
}
function fox(): ContentInstance {
  const h = GENERATORS.fox(ctx, 'high', {});
  if (h.form !== 'model') throw new Error('the fox is a model');
  return h.instantiate();
}

/** A pose with a distinct bend on every bone (what `FoxActor.sample` reads off the gameplay fox) and a small lift. */
function sample(): ReturnType<typeof createPose> {
  const pose = createPose();
  pose.bend.forEach((_, i) => (pose.bend[i] = 0.05 * (i + 1) * (i % 2 ? -1 : 1)));
  pose.lift = 0.02;
  return pose;
}

describe('bindQuadruped.ts: the gameplay fox pose on contract bone names', () => {
  it('a pose bends the fox rig and the authored rig by the same angle, bone by bone', async () => {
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

  it('writes the procedural fox’s bends about its local Z, like the gameplay fox, found by contract-name lookup', () => {
    const inst = fox();
    const pose = sample();
    new QuadrupedBinding(inst).apply(pose);
    expect(inst.bone('fore_upper_r')?.rotation.z).toBeCloseTo(pose.bend[FOX_BONE.leg] ?? NaN, 6);
    expect(inst.bone('hind_lower_l')?.rotation.z).toBeCloseTo(pose.bend[FOX_BONE.shin + 3] ?? NaN, 6);
  });

  it('drives tail_k for k < min(rig tails, 10) and leaves extra rig tail bones at rest', async () => {
    const inst = await authored(FOX_TAIL_N + 2);
    const binding = new QuadrupedBinding(inst);
    binding.apply(sample());
    expect(binding.bendOf(FOX_BONE.tail + FOX_TAIL_N - 1)).not.toBe(0);
    for (const k of [FOX_TAIL_N, FOX_TAIL_N + 1]) expect(inst.bone(`tail_${k}`)?.quaternion.equals(new Quaternion())).toBe(true);
  });

  it('skips the tail bones a short rig lacks', async () => {
    const binding = new QuadrupedBinding(await authored());
    expect(() => binding.apply(sample())).not.toThrow();
    expect(binding.bendOf(FOX_BONE.tail + 2)).toBeNull();
  });

});
