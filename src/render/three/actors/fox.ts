import { Bone, Group, Matrix4, Object3D, SkinnedMesh, Vector3, type Material } from 'three';
import { ACTOR_ART } from '../../../config/look/actors/shared';
import { springStep, tailDroop, type SpringState } from '../../shared/view3d';
import { smooth01 } from '../colorMath';
import type { ContentRegistry } from '../../../content/registry';
import { foxBoneName, type QuadrupedPose } from '../content/bindQuadruped';
import type { ContentHandle, ContentInstance } from '../content/types';
import { h01, type Frame } from '../frame';
import type { ActorUniforms } from '../materials';
import type { ActorLook } from '../look';
import { foxGait, foxGaitHz, foxLegTarget, landEnvelope, landSquash, ramp01, stepAir, wadePitch, type AirState, type GaitFrame, type LegAngles, type PawPath } from '../species/gait';
import { FOX_BONE, FOX_LEGS, FOX_TAIL_N } from '../species/foxSkeleton';
import { DEG } from '../species/kit';
import { RIDE_SEATS } from '../species/owlMotion';
import { AuthoredFox } from './foxSwap';
import { FoxTrail } from './foxTrail';
import { type ActorInput, type ActorParts } from './parts';
import { PARTS_3D } from '../../../config/look/actors/stage';

const N_BONES = FOX_BONE.tail + FOX_TAIL_N;
type ModelHandle = Extract<ContentHandle, { form: 'model' }>;

/**
 * The gameplay fox (architecture §3.5): its pose (gait, springs, air, squash, wade) written on the fox handle's
 * skeleton, plus its attachments (the snout the carried ember rides on). The procedural fox's rig is built into
 * `body`, where it always was, so the scene graph and pixels are unchanged; an authored swap (`?swap=fox:<id>`) is
 * driven from the same pose on stand-in bones (`AuthoredFox`), and rebuilt from a new tier's handle by `retarget`.
 */
export class FoxActor {
  readonly root = new Group();
  /** The pitched, squashed body frame (riders sit on it). */
  readonly body = new Group();
  private readonly snout = new Object3D();
  /** The drawn handle's look (the view's mood drives it); a tier swap of an authored fox replaces it. */
  look: ActorLook;
  private readonly bones: Bone[];
  /** An authored swap, driven from the stand-in bones each frame; null for the procedural fox. */
  private authored: AuthoredFox | null = null;
  private readonly tailSprings: SpringState[] = [];
  private readonly earSprings: SpringState[] = [{ value: 0, vel: 0 }, { value: 0, vel: 0 }];
  private readonly paw: PawPath = { x: 0, lift: 0, swing: 0, stance: true };
  private readonly legA: LegAngles = { a: 0, k: 0 };
  private readonly air: AirState = { air: 0, jump: 0.5, airVy: 0, landT: 9 };
  private readonly gaitFrame: GaitFrame = { moving: false, u: 0, duty: 0, travel: 0, bob: 0, crouch: 0, hipH: 0, gaitPitch: 0, pitch: 0, flex: 0, calm: 1, air: 0, jump: 0.5 };
  private stillT = 0;
  private lastVx = 0;
  private gait = 0;
  /** 0 standing … 1 at a run (riders lean into it). */
  run = 0;
  private wadeK = 0;
  private yawK = 0;
  private wasGrounded = true;
  private squashT = 9;
  private stretchT = 9;
  /** World-space feet and ear tip (for the foxPx measurement). */
  readonly feet = new Vector3();
  readonly top = new Vector3();
  /** The procedural fox's instance (built into `body`); null for an authored swap. */
  private readonly inst: ContentInstance | null = null;
  private readonly trail: FoxTrail;

  constructor(
    private readonly registry: ContentRegistry,
    handle: ModelHandle,
    halo: Material | null,
    private readonly uniforms: ActorUniforms,
  ) {
    this.look = handle.look;
    this.trail = new FoxTrail(this, uniforms, this.root, this.snout);
    this.root.add(this.body);
    if (handle.kind === 'procedural') {
      const inst = (this.inst = handle.instantiate(this.body));
      this.bones = Array.from({ length: N_BONES }, (_, i) => inst.bone(foxBoneName(i)) ?? new Bone());
      const hull = this.body.children.filter((c): c is SkinnedMesh => c instanceof SkinnedMesh)[1];
      if (halo && hull) addHalo(this.body, hull, halo);
      this.snout.position.set(0.205, -0.012, 0);
      this.bone(FOX_BONE.head).add(this.snout);
    } else {
      this.bones = Array.from({ length: N_BONES }, () => new Bone());
      this.authored = new AuthoredFox(registry, handle, this.root, this.snout);
    }
    for (let i = 0; i < FOX_TAIL_N; i++) this.tailSprings.push({ value: 0, vel: 0 });
  }

  reset(): void {
    for (const s of [...this.tailSprings, ...this.earSprings]) {
      s.value = 0;
      s.vel = 0;
    }
    this.yawK = 0;
  }

  /** The fox's pose as contract-bone bends (an authored swap). Reads the bones, never `bone()`. */
  private sample(out: QuadrupedPose): void {
    for (let i = 0; i < N_BONES; i++) out.bend[i] = i === FOX_BONE.body ? this.body.rotation.z : (this.bones[i]?.rotation.z ?? 0);
    out.lift = this.body.position.y;
  }

  private bone(i: number): Bone {
    const b = this.bones[i];
    if (!b) throw new Error(`fox bone ${i}`);
    return b;
  }

  update(f: Frame, input: ActorInput, dt: number, parts: ActorParts): void {
    const p = input.pose;
    const S = input.scale;
    const root = this.root;
    root.visible = input.foxVisible;
    this.uniforms.uEmber.value.w = 0;
    if (!input.foxVisible) return;
    const calm = f.flags.reducedMotion ? 0.5 : 1;
    const speed = Math.abs(p.vx);
    const moving = speed > 0.2;
    this.run = Math.min(1, speed / 4);
    // M4 design spec §2: a heavier gait per carried animal (k ≤ 2), mirroring the sim's speed and jump loss.
    const load = Math.min(RIDE_SEATS.length, f.world.followers.carried.length);
    // M4.9: cadence from the actual ground speed, capped so the stride lengthens at a gallop (no foot slide).
    const hz = foxGaitHz(p.vx) / (1 + 0.08 * load);
    // Owner bug (M4.9): the gait clock holds in the air, so the stride resumes cleanly on landing.
    if (p.grounded) this.gait += dt * 2 * Math.PI * hz;
    const foxAirK = stepAir(this.air, !p.grounded, p.vy, dt);
    const ph = this.gait;

    // Facing: a real 3D turn through the camera side (160 ms).
    this.yawK = ramp01(this.yawK, p.facing < 0, dt / 0.16);
    const yk = 0.5 - 0.5 * Math.cos(this.yawK * Math.PI);
    root.rotation.set(0, -Math.PI * yk, 0);
    root.position.set(p.x, p.y, PARTS_3D.FOX_Z);
    root.scale.setScalar(S);

    // Jump squash / stretch (volume-preserving).
    if (this.wasGrounded && !p.grounded) this.stretchT = 0;
    if (!this.wasGrounded && p.grounded) this.squashT = 0;
    this.wasGrounded = p.grounded;
    this.squashT += dt;
    this.stretchT += dt;
    // M4.9 (audit §8.3): the landing squash scales with the touchdown's impact speed (held, then eased back).
    let sy = 1 - landSquash(p.landImpact, load) * calm * landEnvelope(this.squashT);
    if (this.stretchT < 0.12) sy = 1 + 0.12 * (1 - this.stretchT / 0.12);
    let sx = 1 / Math.sqrt(sy);
    if (p.dashing) {
      sx *= 1.15;
      sy *= 0.9;
    }
    const B = this.body;
    const facingSign = p.facing < 0 ? -1 : 1;
    let pitch: number;
    if (p.grounded) pitch = Math.atan(p.slope * facingSign) * 0.8;
    else pitch = Math.max(-20 * DEG, Math.min(20 * DEG, Math.atan2(p.vy, Math.max(0.5, speed)) * 0.4));
    // Gate P1-2: at a stream bank the slope-follow pitch is clamped (eased), so the exit reads as a step, not a sit-up.
    this.wadeK = ramp01(this.wadeK, parts.water.nearStream(p.x, ACTOR_ART.MOTION.wade.margin), dt / ACTOR_ART.MOTION.wade.easeS);
    pitch = wadePitch(pitch, this.wadeK);
    // ── M4.5 A2 (spec §3.4, §5.1): rotary gallop with spine flex, planted paws, head stabilisation, spring ears/tail ──
    const G = this.gaitFrame;
    G.moving = moving;
    G.calm = calm;
    foxGait(G, FOX_LEGS, speed, S, hz, ph / (2 * Math.PI), load, p.grounded, this.run);
    if (p.grounded && !moving) {
      // Breathing: a 0.6% chest scale at 0.3 Hz.
      sy *= 1 + 0.006 * Math.sin(f.time * 2 * Math.PI * 0.3) * calm;
      this.stillT += dt;
    } else this.stillT = 0;
    pitch += G.gaitPitch;
    B.position.set(0, G.hipH, 0);
    B.rotation.set(0, 0, pitch);
    B.scale.set(sx, sy, 1 / Math.sqrt(Math.max(0.5, sx * sy)));
    const hind = this.bone(FOX_BONE.hind);
    hind.rotation.set(0, 0, G.flex);
    // Head stabilisation: counter 70% of the gait pitch and spine flex and most of the bob, so the eyes travel level.
    // Idle look-back toward the fire every ~6 s once still for 1.5 s (yaw 35° over 400 ms, hold 600, back 500).
    const head = this.bone(FOX_BONE.head);
    const lookT = this.stillT > 1.5 && !f.flags.reducedMotion ? (this.stillT - 1.5) % 6 : 9;
    const look = lookT < 0.4 ? smooth01(lookT / 0.4) : lookT < 1 ? 1 : lookT < 1.5 ? 1 - smooth01((lookT - 1) / 0.5) : 0;
    head.rotation.set(0, -35 * DEG * look, -(pitch - G.gaitPitch) * 0.6 - G.gaitPitch * 0.7 - G.flex * 0.3 - 3 * DEG * load);
    head.position.y = 0.13 - G.bob * 0.6;

    // Legs: two-bone IK onto planted paws in stance (no slide, no float), a lifted swing; airborne reach and tuck.
    G.pitch = pitch;
    G.air = foxAirK;
    G.jump = this.air.jump;
    for (let i = 0; i < 4; i++) {
      const leg = FOX_LEGS[i];
      if (!leg) continue;
      foxLegTarget(leg, G, this.paw, this.legA);
      this.bone(FOX_BONE.leg + i).rotation.z = this.legA.a;
      this.bone(FOX_BONE.shin + i).rotation.z = this.legA.k;
    }

    // Tail: a 10-bone critically damped chain (spring tip lags the root); level and streaming at a run, tip
    // curled up 8°; braking flicks it forward; take-off lifts it 20°.
    const droop = tailDroop(p.vx) - 5 * DEG * load;
    const reduced = f.flags.reducedMotion;
    const ax = dt > 0 ? (p.vx - this.lastVx) / dt : 0;
    this.lastVx = p.vx;
    const brake = Math.max(0, Math.min(1, (-ax * facingSign) / 25));
    for (let i = 0; i < FOX_TAIL_N; i++) {
      const k = 260 - 16 * i;
      let target = droop * (i < 3 ? 1 : 0.4) + (i === 0 ? 10 * DEG : 0) + (i >= FOX_TAIL_N - 3 ? 2.7 * DEG * this.run : 0);
      if (moving && p.grounded) target += 4 * DEG * Math.sin(ph - 0.55 * i) * calm;
      else if (!moving) target += 8 * DEG * Math.sin(f.time * 2 * Math.PI * 0.3 - i * 0.45) * (i === 0 ? 1 : 0.35) * calm;
      if (i < 3) target += 5 * DEG * brake - Math.max(-0.12, Math.min(0.12, p.vy * 0.03));
      const s = this.tailSprings[i] as SpringState;
      const val = reduced ? (s.value = target) : springStep(s, target, k, 0.85, dt);
      this.bone(FOX_BONE.tail + i).rotation.set(0, 0.12 * val, -val);
    }

    // Ears: springs on the head's bob, flat back 25° near the fire (n > 0.6), an idle flick every 3–7 s.
    for (let j = 0; j < 2; j++) {
      const back = f.n > 0.6 ? -25 * DEG * Math.min(1, (f.n - 0.6) / 0.2) : 0;
      const period = 3 + 4 * h01(j, Math.floor(f.time / 7) + 11);
      const flick = !moving && (f.time + j * 1.7) % period < 0.14 ? -0.35 : 0;
      const target = back + flick - 6 * DEG * Math.max(-1, Math.min(1, G.bob * 60)) * calm;
      const s = this.earSprings[j] as SpringState;
      const val = reduced ? (s.value = target) : springStep(s, target, 300, 0.6, dt);
      this.bone(j === 0 ? FOX_BONE.earN : FOX_BONE.earF).rotation.set((j === 0 ? 1 : -1) * 0.12, 0, val);
    }
    this.authored?.apply((out) => this.sample(out));

    // Feet / ear tip for the on-screen size check.
    this.feet.set(p.x, p.y, PARTS_3D.FOX_Z);
    this.top.set(p.x, p.y + 0.77 * S, PARTS_3D.FOX_Z);
    this.trail.update(f, input, dt, parts, speed, facingSign);
  }

  /** An authored fox moves to a new tier's handle: the new instance is built, then the old one disposed (M9 decision 31). */
  retarget(next: ModelHandle): void {
    const prev = this.authored;
    if (!prev) throw new Error('Only an authored fox changes handle; the procedural fox is the same at every tier');
    this.authored = new AuthoredFox(this.registry, next, this.root, this.snout);
    this.look = next.look;
    prev.dispose();
  }

  /** Frees this fox's instance; its claim and the handle (geometry, look) go with the view and the loader. */
  dispose(): void {
    this.inst?.dispose();
    this.authored?.dispose();
  }
}

/** The legacy halo layer (`?halo=1`): one more skinned mesh on the contour hull, bound to the same skeleton. */
function addHalo(parent: Object3D, hull: SkinnedMesh, mat: Material): void {
  const s = new SkinnedMesh(hull.geometry, mat);
  s.frustumCulled = false;
  parent.add(s);
  s.updateMatrixWorld(true);
  s.bind(hull.skeleton, new Matrix4());
}
