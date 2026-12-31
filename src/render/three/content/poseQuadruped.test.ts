// @vitest-environment node
import { Color, Group, Matrix4, MeshBasicMaterial, Quaternion, Scene, Vector3, Vector4 } from 'three';
import { buildModel } from '../../../../scripts/assets/models';
import type { ContentEntry } from '../../../content/schema';
import { SkinnedFollowers } from '../actors/followerDraw';
import { createFogUniforms } from '../materials';
import { airKey } from '../species/gait';
import { FOLLOWER_MOTION, type FollowerMotionSpec } from '../species/motion';
import { FOLLOWER_RIG } from '../species/followerRig';
import { restPose, type LimbPose } from '../species/types';
import { GENERATORS } from './generators';
import { parseAuthored } from './gltf';
import { bindJoints, poseQuadruped } from './poseQuadruped';
import type { ContentInstance, ModelContent } from './types';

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

async function fixture(): Promise<ModelContent> {
  const b = await buildModel({ skeleton: 'quadruped', boxes: 2 });
  return parseAuthored(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer, entry, ctx);
}
function fox(): ContentInstance {
  const h = GENERATORS.fox(ctx, 'high', {});
  if (h.form !== 'model') throw new Error('the fox is a model');
  return h.instantiate();
}

const LEGS = ['fore_upper_r', 'fore_upper_l', 'hind_upper_r', 'hind_upper_l'] as const;

/**
 * A posed bone's turn from its rest, measured in the animal's frame (faces +X, up +Y, right +Z): the signed pitch about
 * +Z and the size of any turn off that axis. Independent of how the file oriented its bones.
 */
function turnOf(inst: ContentInstance, name: string, rest: ReadonlyMap<string, Quaternion>): { pitch: number; off: number } {
  inst.root.updateMatrixWorld(true);
  const toRoot = inst.root.getWorldQuaternion(new Quaternion()).invert();
  const bone = inst.bone(name);
  const r = rest.get(name);
  if (!bone || !r) throw new Error(`no ${name}`);
  const now = bone.getWorldQuaternion(new Quaternion()).premultiply(toRoot);
  const d = now.multiply(r.clone().invert());
  if (d.w < 0) d.set(-d.x, -d.y, -d.z, -d.w);
  const axis = new Vector3(d.x, d.y, d.z);
  const pitch = 2 * Math.atan2(axis.z, d.w);
  return { pitch, off: Math.hypot(axis.x, axis.y) };
}

/** Each named bone's rest rotation in the animal's frame. */
function restOf(inst: ContentInstance, names: readonly string[]): Map<string, Quaternion> {
  inst.root.updateMatrixWorld(true);
  const toRoot = inst.root.getWorldQuaternion(new Quaternion()).invert();
  return new Map(names.map((n) => [n, inst.bone(n)?.getWorldQuaternion(new Quaternion()).premultiply(toRoot) ?? new Quaternion()]));
}

const pose = (o: Partial<LimbPose>): LimbPose => ({ ...restPose(), ...o });

/** Pose `inst` with `spec` and report each upper leg's pitch (LEGS order), checking none turns off the lateral axis. */
function legPitches(inst: ContentInstance, spec: FollowerMotionSpec, p: LimbPose): number[] {
  const rest = restOf(inst, LEGS);
  poseQuadruped(p, spec, bindJoints(inst));
  return LEGS.map((n) => {
    const t = turnOf(inst, n, rest);
    expect(t.off, n).toBeLessThan(1e-6);
    return t.pitch;
  });
}

describe('poseQuadruped: a follower LimbPose on a skinned quadruped', () => {
  const rigs: [string, () => Promise<ContentInstance>][] = [
    ['the authored fixture (faces +Z in its file)', async () => (await fixture()).instantiate()],
    ['the procedural fox rig (unnamed bones)', async () => fox()],
  ];

  describe.each(rigs)('on %s', (_, make) => {
    it('leaves every bone at its rest rotation for the rest pose (ears too, with no ear set)', async () => {
      const inst = await make();
      const names = [...LEGS, 'fore_lower_r', 'hind_lower_l', 'head', 'ear_r'];
      const before = names.map((n) => inst.bone(n)?.quaternion.clone());
      for (const spec of [FOLLOWER_MOTION.rabbit, FOLLOWER_MOTION.deer]) poseQuadruped(restPose(), spec, bindJoints(inst));
      names.forEach((n, i) => expect(inst.bone(n)?.quaternion.angleTo(before[i] ?? new Quaternion()), n).toBeCloseTo(0, 6));
    });

    it("sets the ears from the rig's ear set: the rabbit's near ear tipped back at rest, further back at a run", async () => {
      const inst = await make();
      const j = bindJoints(inst);
      const rest = inst.bone('ear_r')?.quaternion.clone() ?? new Quaternion();
      poseQuadruped(restPose(), FOLLOWER_MOTION.rabbit, j, FOLLOWER_RIG.rabbit);
      const still = inst.bone('ear_r')?.quaternion.angleTo(rest) ?? 0;
      poseQuadruped({ ...restPose(), stride: 1 }, FOLLOWER_MOTION.rabbit, j, FOLLOWER_RIG.rabbit);
      const run = inst.bone('ear_r')?.quaternion.angleTo(rest) ?? 0;
      expect(still).toBeGreaterThan(0.1);
      expect(run).toBeGreaterThan(still + 0.4);
    });

    it('gait: the deer trots on diagonal pairs, the rabbit bounds with each pair together, about the lateral axis', async () => {
      const mid = { phase: Math.PI / 2, stride: 1 };
      const [dfr, dfl, dhr, dhl] = legPitches(await make(), FOLLOWER_MOTION.deer, pose(mid));
      expect(dfr).toBeCloseTo(0.42, 5);
      expect(dfl).toBeCloseTo(-0.42, 5);
      expect([dhr, dhl].map((x) => x?.toFixed(5))).toEqual([dfl, dfr].map((x) => x?.toFixed(5)));
      const [rfr, rfl, rhr, rhl] = legPitches(await make(), FOLLOWER_MOTION.rabbit, pose(mid));
      expect(rfr).toBeCloseTo(0.42, 5);
      expect(rfl).toBeCloseTo(0.42, 5);
      expect(rhr).toBeCloseTo(-0.42, 5);
      expect(rhl).toBeCloseTo(-0.42, 5);
    });

    it('airborne: the deer takes its air keys at the jump phase, the rabbit (no leg keys) tucks, whatever the gait', async () => {
      const keys = FOLLOWER_MOTION.deer.air.legs;
      if (!keys) throw new Error('deer has air leg keys');
      const air = { phase: 1.3, stride: 1, air: 1, jump: 0.5 };
      const [dfr, , dhr] = legPitches(await make(), FOLLOWER_MOTION.deer, pose(air));
      expect(dfr).toBeCloseTo(airKey(keys.foreUp, 0.5), 5);
      expect(dhr).toBeCloseTo(airKey(keys.hindUp, 0.5), 5);
      const [rfr, rfl, rhr, rhl] = legPitches(await make(), FOLLOWER_MOTION.rabbit, pose(air));
      expect([rfr, rfl]).toEqual([expect.closeTo(-0.6, 5), expect.closeTo(-0.6, 5)]);
      expect([rhr, rhl]).toEqual([expect.closeTo(0.6, 5), expect.closeTo(0.6, 5)]);
    });

    it('fold: lying down tucks the legs the same way for both species, whatever the gait or air', async () => {
      const fold = { phase: 2, stride: 1, air: 0.5, fold: 1 };
      for (const spec of [FOLLOWER_MOTION.rabbit, FOLLOWER_MOTION.deer]) {
        const inst = await make();
        const rest = restOf(inst, ['fore_lower_r', 'hind_lower_r']);
        const [fr, , hr] = legPitches(inst, spec, pose(fold));
        expect(fr).toBeCloseTo(-0.25, 5);
        expect(hr).toBeCloseTo(1.25, 5);
        // A lower leg's turn is measured with its posed parent's: fold flat against the upper leg (±2.5 rad).
        expect(turnOf(inst, 'fore_lower_r', rest).pitch).toBeCloseTo(-0.25 - 2.5, 5);
        expect(turnOf(inst, 'hind_lower_r', rest).pitch).toBeCloseTo(1.25 + 2.5 - 2 * Math.PI, 5);
      }
    });

    it('turns the head by the look channels: pitch about the lateral axis, yaw about the up axis', async () => {
      const inst = await make();
      const rest = restOf(inst, ['head']);
      poseQuadruped(pose({ headPitch: 0.3 }), FOLLOWER_MOTION.deer, bindJoints(inst));
      expect(turnOf(inst, 'head', rest)).toEqual({ pitch: expect.closeTo(0.3, 5), off: expect.closeTo(0, 5) });
      poseQuadruped(pose({ headYaw: 0.4 }), FOLLOWER_MOTION.deer, bindJoints(inst));
      inst.root.updateMatrixWorld(true);
      const head = inst.bone('head');
      const q = head?.getWorldQuaternion(new Quaternion()).multiply((rest.get('head') ?? new Quaternion()).clone().invert());
      expect(q && 2 * Math.atan2(q.y, q.w)).toBeCloseTo(0.4, 5);
    });
  });
});

describe('SkinnedFollowers: a follower species drawn from a skinned model', () => {
  const world = (x: number, s: number): Matrix4 => new Matrix4().compose(new Vector3(x, 0, 0.3), new Quaternion(), new Vector3(s, s, s));

  it('grows one copy per pushed animal up to the cap, fits it to the spec height, and hides the unused copies', async () => {
    const parent = new Group();
    const spec = FOLLOWER_MOTION.rabbit;
    const draw = new SkinnedFollowers(Object.assign(await fixture(), { id: 'test-quadruped', tier: 'high' as const }), spec, 2, parent, entry.heightM ?? 1);
    draw.begin();
    expect(draw.push(world(1, 2), restPose())).toBe(true);
    expect(draw.push(world(3, 2), restPose())).toBe(true);
    expect(draw.push(world(5, 2), restPose())).toBe(false);
    draw.end();
    expect(draw.count).toBe(2);
    expect(parent.children).toHaveLength(2);
    expect(parent.children[1]?.position.x).toBe(3);
    expect(parent.children[0]?.scale.x).toBeCloseTo((2 * spec.top) / (entry.heightM ?? 1), 6);
    expect(draw.meshes.length).toBeGreaterThan(0);
    expect(draw.meshes.every((m) => !m.frustumCulled)).toBe(true);
    draw.begin();
    draw.push(world(1, 2), restPose());
    draw.end();
    expect(draw.count).toBe(1);
    expect(parent.children.map((c) => c.visible)).toEqual([true, false]);
    draw.dispose();
    expect(parent.children).toHaveLength(0);
  });

  it('draws the legacy animal halo (?halo=1) on every copy\'s hull, and none without it', () => {
    const h = GENERATORS.owlet(ctx, 'high', {});
    if (h.form !== 'model') throw new Error('the owlet is a model');
    const halo = new MeshBasicMaterial();
    const on = new SkinnedFollowers(Object.assign(h, { id: 'owlet', tier: 'high' as const }), FOLLOWER_MOTION.owlet, 2, new Group(), 1, FOLLOWER_RIG.owlet, halo);
    const off = new SkinnedFollowers(Object.assign(h, { id: 'owlet', tier: 'high' as const }), FOLLOWER_MOTION.owlet, 2, new Group(), 1, FOLLOWER_RIG.owlet);
    for (const d of [on, off]) {
      d.begin();
      d.push(world(1, 1), restPose());
      d.push(world(2, 1), restPose());
      d.end();
    }
    expect(on.meshes.filter((m) => m.material === halo)).toHaveLength(2);
    expect(off.meshes.some((m) => m.material === halo)).toBe(false);
  });

  it('a tier swap drops the old copies at once and draws the next frame from the new handle', async () => {
    const parent = new Group();
    const draw = new SkinnedFollowers(Object.assign(await fixture(), { id: 'test-quadruped', tier: 'high' as const }), FOLLOWER_MOTION.rabbit, 2, parent, entry.heightM ?? 1);
    draw.begin();
    draw.push(world(1, 2), restPose());
    draw.push(world(3, 2), restPose());
    draw.end();
    const old = [...parent.children];
    const low = await fixture();
    const made = vi.spyOn(low, 'instantiate');
    draw.retarget(Object.assign(low, { id: 'test-quadruped', tier: 'low' as const }));
    expect(parent.children).toHaveLength(0);
    draw.begin();
    draw.push(world(1, 2), restPose());
    draw.end();
    expect(made).toHaveBeenCalledTimes(1);
    expect(parent.children).toHaveLength(1);
    expect(old.some((c) => parent.children.includes(c))).toBe(false);
    expect(draw.meshes.every((m) => parent.children[0]?.getObjectById(m.id) !== undefined)).toBe(true);
  });

  it('reads as drawing nothing between a tier swap and the next frame, without throwing (diagnostics mid-swap)', async () => {
    const scene = new Scene();
    const parent = new Group();
    scene.add(parent);
    const draw = new SkinnedFollowers(Object.assign(await fixture(), { id: 'test-quadruped', tier: 'high' as const }), FOLLOWER_MOTION.rabbit, 2, parent, entry.heightM ?? 1);
    draw.begin();
    draw.push(world(1, 2), restPose());
    draw.push(world(3, 2), restPose());
    draw.end();
    draw.retarget(Object.assign(await fixture(), { id: 'test-quadruped', tier: 'low' as const }));
    expect(draw.count).toBe(0);
    expect(draw.shown).toBe(0);
    expect(draw.copies()).toEqual([]);
  });

  it('poses each copy from its own pushed LimbPose', async () => {
    const parent = new Group();
    const draw = new SkinnedFollowers(Object.assign(await fixture(), { id: 'test-quadruped', tier: 'high' as const }), FOLLOWER_MOTION.deer, 2, parent, 1);
    draw.begin();
    draw.push(world(0, 1), pose({ phase: Math.PI / 2, stride: 1 }));
    draw.push(world(2, 1), restPose());
    draw.end();
    const [a, b] = parent.children;
    const leg = (o: typeof a) => o?.getObjectByName('fore_upper_r')?.quaternion.clone();
    expect(leg(a)?.angleTo(leg(b) ?? new Quaternion())).toBeCloseTo(0.42, 5);
  });

  /** Two copies of the fixture deer under a parent at x = 10, the first mid-stride; the body bone sits off the feet. */
  async function drawnPair(): Promise<{ draw: SkinnedFollowers; parent: Group }> {
    const parent = new Group();
    parent.position.x = 10;
    const draw = new SkinnedFollowers(Object.assign(await fixture(), { id: 'test-quadruped', tier: 'high' as const }), FOLLOWER_MOTION.deer, 3, parent, 1);
    draw.begin();
    draw.push(new Matrix4().compose(new Vector3(1, 0, 0.3), new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI), new Vector3(2, 2, 2)), pose({ phase: Math.PI / 2, stride: 1 }));
    draw.push(world(4, 1), restPose());
    draw.end();
    parent.updateMatrixWorld(true);
    return { draw, parent };
  }

  it("reports each drawn copy: its body bone's world x, the batch twin's x for the same point, and its leg rotation off rest", async () => {
    const copies = (await drawnPair()).draw.copies();
    // The fixture's body bone is 0.04 m behind the feet (scaled by the spec fit and the animal's scale, turned by its yaw).
    const fit = FOLLOWER_MOTION.deer.top;
    expect(copies[0]?.twinX).toBeCloseTo(11 + 0.04 * fit * 2, 6);
    expect(copies[1]?.twinX).toBeCloseTo(14 - 0.04 * fit, 6);
    for (const c of copies) expect(c.x).toBeCloseTo(c.twinX, 6);
    expect(copies[0]?.sampleBone).toBeCloseTo(0.42, 5);
    expect(copies[1]?.sampleBone).toBeCloseTo(0, 6);
  });

  it('detects a rig drawn away from its batch twin: an offset copy root moves x and not twinX (criterion 35d can fail)', async () => {
    const { draw, parent } = await drawnPair();
    const before = draw.copies()[1];
    const root = parent.children[1];
    if (!root || !before) throw new Error('two copies');
    root.position.x += 0.3;
    const after = draw.copies()[1];
    expect(after?.twinX).toBe(before.twinX);
    expect(Math.abs((after?.x ?? 0) - (after?.twinX ?? 0))).toBeCloseTo(0.3, 6);
  });

  it('shows only the pushed copies the renderer reaches: none off the scene, one fewer for a hidden copy', async () => {
    const { draw, parent } = await drawnPair();
    expect([draw.count, draw.shown]).toEqual([2, 0]);
    new Scene().add(parent);
    expect(draw.shown).toBe(2);
    const root = parent.children[0];
    if (root) root.visible = false;
    expect(draw.shown).toBe(1);
  });

  it('measures the drawn body, not the copy root: a body bone shifted inside the rig is detected too', async () => {
    const { draw, parent } = await drawnPair();
    const body = parent.children[1]?.getObjectByName('body');
    if (!body) throw new Error('fixture body bone');
    body.position.z += 0.1; // glTF z is the animal's forward axis
    const c = draw.copies()[1];
    expect(Math.abs((c?.x ?? 0) - (c?.twinX ?? 0))).toBeGreaterThan(0.01);
  });
});
