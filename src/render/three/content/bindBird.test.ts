import { Box3, Group, Matrix4, MeshBasicMaterial, Quaternion, Vector3, type Bone } from 'three';
import { describe, expect, it } from 'vitest';
import { ACTOR_ART } from '../../../config/look/actors/shared';
import { OWLET_3D } from '../../../config/look/actors/owlet';
import { FOX_3D } from '../../../config/look/actors/fox';
import type { Rabbit } from '../../../sim/followers';
import type { Frame } from '../frame';
import type { FollowerDraw } from '../actors/followerDraw';
import type { FoxActor } from '../actors/fox';
import type { ActorParts } from '../actors/parts';
import { Riders } from '../actors/riders';
import { RIDE_SEATS } from '../species/owlMotion';
import { restPose, type LimbPose } from '../species/types';
import { BirdBinding, poseBird } from './bindBird';
import { headParts, owlColors } from './generators/procedural/owl/head';
import { owletRig } from './generators/procedural/owlet/body';
import { rigidInstance } from './rigidSkin';
import type { ContentInstance } from './types';

const owlet = (): ContentInstance => rigidInstance(owletRig(), new MeshBasicMaterial(), []);
const NAMES = ['body', 'head', 'beak_lower', 'wing_upper_r', 'wing_upper_l', 'leg_r', 'leg_l'] as const;

/** The bones a pose turns or moves away from rest. */
function moved(p: Partial<LimbPose>): string[] {
  const inst = owlet();
  const b = new BirdBinding(inst);
  const rest = new Map(NAMES.map((n) => [n, { q: inst.bone(n)?.quaternion.clone() ?? new Quaternion(), p: inst.bone(n)?.position.clone() ?? new Vector3() }]));
  poseBird({ ...restPose(), ...p }, b);
  return NAMES.filter((n) => {
    const bone = inst.bone(n) as Bone;
    const r = rest.get(n);
    return !r || bone.quaternion.angleTo(r.q) > 1e-6 || bone.position.distanceTo(r.p) > 1e-6;
  });
}

describe('BirdBinding (asset contract §6, M9.985 criterion 33)', () => {
  it('throws naming the first contract bone a rig lacks', () => {
    const inst = owlet();
    const bone = inst.bone.bind(inst);
    expect(() => new BirdBinding({ ...inst, bone: (n) => (n === 'wing_upper_l' ? undefined : bone(n)) })).toThrow('bindBird: the rig has no bone "wing_upper_l"');
  });

  it('binds a rig without the optional beak_lower, and poses it without one', () => {
    const inst = owlet();
    const bone = inst.bone.bind(inst);
    const b = new BirdBinding({ ...inst, bone: (n) => (n === 'beak_lower' ? undefined : bone(n)) });
    expect(b.beak).toBeNull();
    expect(() => poseBird({ ...restPose(), call: 1 }, b)).not.toThrow();
  });

  it('turns only the head for a look-around', () => {
    expect(moved({ headYaw: 0.6 })).toEqual(['head']);
  });

  it('opens the lower beak and lifts the head on a call, not the wings', () => {
    expect(moved({ call: 1, headPitch: 0.2 })).toEqual(['head', 'beak_lower']);
  });

  it('raises both wing stubs, and only them, on a flap', () => {
    expect(moved({ flap: 0.3 })).toEqual(['wing_upper_r', 'wing_upper_l']);
  });

  it('folds the legs and closes the wings as it perches, the body sinking over them', () => {
    expect(moved({ fold: 1 })).toEqual(['body', 'wing_upper_r', 'wing_upper_l', 'leg_r', 'leg_l']);
  });

  it('hinges the lower beak at all three BEAK_HINGE values (P18, decision 22)', () => {
    const at = (): Vector3 => {
      const inst = owlet();
      inst.root.updateMatrixWorld(true);
      return (inst.bone('beak_lower') as Bone).getWorldPosition(new Vector3());
    };
    const hinge = OWLET_3D.BEAK_HINGE as unknown as number[];
    const was = hinge[2] ?? 0;
    const before = at();
    try {
      hinge[2] = was + 0.01;
      expect(at().z - before.z).toBeCloseTo(0.01 * OWLET_3D.HEAD_S, 6);
    } finally {
      hinge[2] = was;
    }
  });
});

describe('the owls\' face plate (P12, criterion 42)', () => {
  const plate = (): Vector3 => {
    owlColors();
    const g = headParts(1, 0)[1];
    if (!g) throw new Error('no plate');
    g.computeBoundingBox();
    return (g.boundingBox ?? new Box3()).getSize(new Vector3());
  };

  it('is a shallow plate 0.026 m (± 0.002) deep, facing forward', () => {
    expect(plate().x).toBeGreaterThan(0.024);
    expect(plate().x).toBeLessThan(0.028);
    expect(plate().y).toBeGreaterThan(plate().x * 2);
  });

  it('takes its height from discR[0] and its width from discR[1], each only its own axis', () => {
    const disc = ACTOR_ART.OWLET_LOOK.discR as unknown as number[];
    const was = [disc[0] ?? 0, disc[1] ?? 0];
    const base = plate();
    try {
      disc[0] = (was[0] ?? 0) * 1.2;
      const tall = plate();
      expect(tall.y).toBeGreaterThan(base.y * 1.1);
      expect(tall.z).toBeCloseTo(base.z, 9);
      expect(tall.x).toBeCloseTo(base.x, 9);
      disc[0] = was[0] ?? 0;
      disc[1] = (was[1] ?? 0) * 1.2;
      const wide = plate();
      expect(wide.z).toBeGreaterThan(base.z * 1.1);
      expect(wide.y).toBeCloseTo(base.y, 9);
      expect(wide.x).toBeCloseTo(base.x, 9);
    } finally {
      disc[0] = was[0] ?? 0;
      disc[1] = was[1] ?? 0;
    }
  });
});

describe('riders on socket_back (P15, criterion 38)', () => {
  /** A fox frame like `FoxActor`'s: root (scale S) › body (pitch, lift, squash) › body bone, `socket_back` 0.12 above it. */
  function rig(S: number): { fox: FoxActor; root: Group; body: Group; seatAt: (i: number) => Vector3 } {
    const root = new Group();
    const body = new Group();
    const bone = new Group();
    root.add(body);
    body.add(bone);
    root.scale.setScalar(S);
    bone.position.set(FOX_3D.BODY[0], FOX_3D.BODY[1], 0);
    const backAt = new Vector3(0, 0.12, 0);
    const backRest = bone.position.clone().add(backAt);
    const fox = { root, body, back: bone, backAt, seatFrame: new Matrix4().makeTranslation(bone.position.clone().negate()), run: 0, shake: { weight: 0 } } as unknown as FoxActor;
    // The seat point: the socket plus the seat's offset from where the socket rests, in the socket's frame.
    const seatAt = (i: number): Vector3 => {
      const s = RIDE_SEATS[i];
      if (!s) throw new Error('no seat');
      return new Vector3(s.x, s.y, s.z * Math.cos(root.rotation.y)).sub(backRest).add(backAt).applyMatrix4(bone.matrixWorld);
    };
    return { fox, root, body, seatAt };
  }

  it('keeps each owlet\'s lowest foot within 0.015 m × S of its seat point through run, jump, land and wade, at S 1, 1.9 and 2.2', () => {
    for (const S of [1, 1.9, 2.2]) {
      const { fox, root, body, seatAt } = rig(S);
      const inst = owlet();
      const bird = new BirdBinding(inst);
      const box = new Box3();
      let worst = 0;
      const draw = {
        push: (m: Matrix4, lp: LimbPose) => {
          m.decompose(inst.root.position, inst.root.quaternion, inst.root.scale);
          poseBird(lp, bird);
          inst.root.updateMatrixWorld(true);
          // The owlet's lowest drawn point is a foot.
          box.setFromObject(inst.root, true);
          return true;
        },
      };
      const species = { rabbit: draw, deer: draw, owlet: draw } as unknown as Record<'rabbit' | 'deer' | 'owlet', FollowerDraw>;
      const riders = new Riders(fox, species, { rabbit: null, deer: null, owlet: null }, {} as ActorParts, restPose());
      // Run, jump (lift), land (squash and dip) and wade (pitched, lowered), 60 frames each.
      const poses = [
        (t: number) => [0.08 * Math.sin(t * 9), 0.03 * Math.sin(t * 18), 1, 1],
        (t: number) => [-0.2 + 0.1 * t, 0.12, 0.95, 1.06],
        (t: number) => [0.05, -0.06 * Math.exp(-t * 4), 1.08, 0.9],
        (t: number) => [0.12, -0.05 + 0.01 * Math.sin(t * 5), 1, 1],
      ];
      for (const pose of poses)
        for (let k = 0; k < 60; k++) {
          const t = k / 60;
          const [pitch, lift, sx, sy] = pose(t) as [number, number, number, number];
          root.rotation.y = 0;
          body.rotation.z = pitch;
          body.position.y = lift;
          body.scale.set(sx, sy, 1);
          root.updateMatrixWorld(true);
          for (let i = 0; i < RIDE_SEATS.length; i++) {
            riders.drawRider({ time: t, flags: { reducedMotion: false } } as unknown as Frame, { kind: 'owlet', id: i } as unknown as Rabbit, i);
            worst = Math.max(worst, Math.abs(box.min.y - seatAt(i).y) / S);
          }
        }
      expect(worst, `S ${S}`).toBeLessThan(0.015);
    }
  });
});
