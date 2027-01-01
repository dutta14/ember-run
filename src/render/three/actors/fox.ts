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
import { FOX_SOCKETS } from '../content/generators/fox';
import { AuthoredFox } from './foxSwap';
import { FoxShake } from './foxShake';
import { FoxTrail } from './foxTrail';
import { type ActorInput, type ActorParts } from './parts';
import { PARTS_3D } from '../../../config/look/actors/stage';
import { FOX_ANIM_3D } from '../../../config/look/actors/fox';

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
  /** The rig's bones by `FOX_BONE` index (stand-ins for an authored swap). */
  readonly bones: Bone[];
  /** An authored swap, driven from the stand-in bones each frame; null for the procedural fox. */
  private authored: AuthoredFox | null = null;
  private readonly tailSprings: SpringState[] = [];
  private readonly earSprings: SpringState[] = [{ value: 0, vel: 0 }, { value: 0, vel: 0 }];
  private readonly paw: PawPath = { x: 0, lift: 0, swing: 0, stance: true };
  private readonly legA: LegAngles = { a: 0, k: 0 };
  private readonly air: AirState = { air: 0, jump: 0.5, airVy: 0, landT: FOX_ANIM_3D.air.landT };
  private readonly gaitFrame: GaitFrame = { moving: false, u: 0, duty: 0, travel: 0, bob: 0, crouch: 0, hipH: 0, gaitPitch: 0, pitch: 0, flex: 0, calm: 1, air: 0, jump: 0.5 };
  private stillT = 0;
  private lastVx = 0;
  private gait = 0;
  /** 0 standing … 1 at a run (riders lean into it). */
  run = 0;
  private wadeK = 0;
  private yawK = 0;
  private wasGrounded = true;
  /** The sim's last touchdown speed (m/s), for the riders' landing dip (P21). */
  landImpact = 0;
  private squashT = FOX_ANIM_3D.squashT.n;
  private stretchT = FOX_ANIM_3D.stretchT.n;
  /** World-space feet and ear tip (for the foxPx measurement). */
  readonly feet = new Vector3();
  readonly top = new Vector3();
  /** The procedural fox's instance (built into `body`); null for an authored swap. */
  private readonly inst: ContentInstance | null = null;
  /**
   * Where riders sit (P15): `socket_back` is the point `backAt` in `back`'s frame. `seatFrame` is T(backAt) · M_rest⁻¹,
   * M_rest being that point's full rest frame (rotation and scale too) in an unposed `body`; so `back.matrixWorld ·
   * seatFrame` carries a seat given in the body's rest frame onto the socket however the rig is fitted (M9.985 decision 34).
   * The procedural fox's socket is read from its bone, not made as a node, so the fox's scene graph is unchanged
   * (decision 4); an authored model's is its own socket node (or `body` without one).
   */
  back: Object3D = this.body;
  readonly backAt = new Vector3();
  readonly seatFrame = new Matrix4();
  private readonly trail: FoxTrail;
  /** M9.99: the shake-dry overlay (bones only, after the gait pose). */
  readonly shake = new FoxShake();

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
      this.snout.position.set(FOX_ANIM_3D.ctor.setX, FOX_ANIM_3D.ctor.setY, 0);
      this.bone(FOX_BONE.head).add(this.snout);
    } else {
      this.bones = Array.from({ length: N_BONES }, () => new Bone());
      this.authored = new AuthoredFox(registry, handle, this.root, this.snout);
    }
    this.bindBack();
    for (let i = 0; i < FOX_TAIL_N; i++) this.tailSprings.push({ value: 0, vel: 0 });
  }

  /**
   * Finds `socket_back` and its rest frame in `body`. The rig is at rest here (built, or just swapped in), but `body`
   * may carry this frame's pitch and squash on a tier swap, so it is neutralised while the frame is read.
   */
  private bindBack(): void {
    const [bone, x, y, z] = FOX_SOCKETS.socket_back;
    const b = this.inst ? this.bones[bone] : undefined;
    if (b) {
      this.back = b;
      this.backAt.set(x, y, z);
    } else {
      this.back = this.authored?.socket('socket_back') ?? this.body;
      this.backAt.set(0, 0, 0);
    }
    const B = this.body;
    const [p, q, s] = [B.position.clone(), B.quaternion.clone(), B.scale.clone()];
    B.position.set(0, 0, 0);
    B.quaternion.identity();
    B.scale.set(1, 1, 1);
    this.root.updateMatrixWorld(true);
    // T(backAt) · M_rest⁻¹ with M_rest = body⁻¹ · back · T(backAt): the translations cancel, leaving back⁻¹ · body.
    this.seatFrame.copy(this.back.matrixWorld).invert().multiply(B.matrixWorld);
    B.position.copy(p);
    B.quaternion.copy(q);
    B.scale.copy(s);
    this.root.updateMatrixWorld(true);
  }

  reset(): void {
    for (const s of [...this.tailSprings, ...this.earSprings]) {
      s.value = 0;
      s.vel = 0;
    }
    this.yawK = 0;
    Object.assign(this.air, { air: 0, jump: 0.5, airVy: 0, landT: FOX_ANIM_3D.air.landT });
    this.stillT = 0;
    this.lastVx = 0;
    this.gait = 0;
    this.run = 0;
    this.wadeK = 0;
    this.wasGrounded = true;
    this.landImpact = 0;
    this.squashT = FOX_ANIM_3D.squashT.n;
    this.stretchT = FOX_ANIM_3D.stretchT.n;
    this.trail.reset();
    this.shake.reset();
  }

  /** On the ground this frame (the riders' take-off and landing, P21). */
  get grounded(): boolean {
    return this.wasGrounded;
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
    const moving = speed > FOX_ANIM_3D.update.moving;
    this.run = Math.min(1, speed / FOX_ANIM_3D.update.runMinValues);
    // M4 design spec §2: a heavier gait per carried animal (k ≤ 2), mirroring the sim's speed and jump loss.
    const load = Math.min(RIDE_SEATS.length, f.world.followers.carried.length);
    // M4.9: cadence from the actual ground speed, capped so the stride lengthens at a gallop (no foot slide).
    const hz = foxGaitHz(p.vx) / (1 + FOX_ANIM_3D.update.hz * load);
    // Owner bug (M4.9): the gait clock holds in the air, so the stride resumes cleanly on landing.
    if (p.grounded) this.gait += dt * 2 * Math.PI * hz;
    const foxAirK = stepAir(this.air, !p.grounded, p.vy, dt);
    const ph = this.gait;

    // Facing: a real 3D turn through the camera side (160 ms).
    this.yawK = ramp01(this.yawK, p.facing < 0, dt / FOX_ANIM_3D.update.yawKRamp01Step);
    const yk = 0.5 - 0.5 * Math.cos(this.yawK * Math.PI);
    root.rotation.set(0, -Math.PI * yk, 0);
    root.position.set(p.x, p.y, PARTS_3D.FOX_Z);
    root.scale.setScalar(S);

    // Jump squash / stretch (volume-preserving).
    if (this.wasGrounded && !p.grounded) this.stretchT = 0;
    if (!this.wasGrounded && p.grounded) this.squashT = 0;
    this.wasGrounded = p.grounded;
    this.landImpact = p.landImpact;
    this.squashT += dt;
    this.stretchT += dt;
    // M4.9 (audit §8.3): the landing squash scales with the touchdown's impact speed (held, then eased back).
    let sy = 1 - landSquash(p.landImpact, load) * calm * landEnvelope(this.squashT);
    if (this.stretchT < FOX_ANIM_3D.update.n) sy = 1 + FOX_ANIM_3D.update.sy * (1 - this.stretchT / FOX_ANIM_3D.update.n);
    let sx = 1 / Math.sqrt(sy);
    if (p.dashing) {
      sx *= FOX_ANIM_3D.update.sx;
      sy *= FOX_ANIM_3D.update.sy3;
    }
    const B = this.body;
    const facingSign = p.facing < 0 ? -1 : 1;
    let pitch: number;
    if (p.grounded) pitch = Math.atan(p.slope * facingSign) * FOX_ANIM_3D.update.pitch;
    else pitch = Math.max(FOX_ANIM_3D.update.pitchMaxValues * DEG, Math.min(FOX_ANIM_3D.update.pitchMinValues * DEG, Math.atan2(p.vy, Math.max(0.5, speed)) * FOX_ANIM_3D.update.pitchMinValues2));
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
      sy *= 1 + FOX_ANIM_3D.update.sy4 * Math.sin(f.time * 2 * Math.PI * FOX_ANIM_3D.update.sySinX) * calm;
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
    const lookT = this.stillT > FOX_ANIM_3D.update.lookT && !f.flags.reducedMotion ? (this.stillT - FOX_ANIM_3D.update.lookT) % 6 : FOX_ANIM_3D.update.lookT3;
    const look = lookT < 0.4 ? smooth01(lookT / 0.4) : lookT < 1 ? 1 : lookT < FOX_ANIM_3D.update.look ? 1 - smooth01((lookT - 1) / 0.5) : 0;
    head.rotation.set(0, FOX_ANIM_3D.update.setY * DEG * look, -(pitch - G.gaitPitch) * FOX_ANIM_3D.update.setZ - G.gaitPitch * FOX_ANIM_3D.update.setZ2 - G.flex * FOX_ANIM_3D.update.setZ3 - FOX_ANIM_3D.update.setZ4 * DEG * load);
    head.position.y = FOX_ANIM_3D.update.y - G.bob * FOX_ANIM_3D.update.y2;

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
    const droop = tailDroop(p.vx) - FOX_ANIM_3D.update.droop * DEG * load;
    const reduced = f.flags.reducedMotion;
    const ax = dt > 0 ? (p.vx - this.lastVx) / dt : 0;
    this.lastVx = p.vx;
    const brake = Math.max(0, Math.min(1, (-ax * facingSign) / FOX_ANIM_3D.update.brakeMinValues));
    for (let i = 0; i < FOX_TAIL_N; i++) {
      const k = FOX_ANIM_3D.update.k - FOX_ANIM_3D.update.k2 * i;
      let target = droop * (i < FOX_ANIM_3D.update.target ? 1 : FOX_ANIM_3D.update.target2) + (i === 0 ? FOX_ANIM_3D.update.target3 * DEG : 0) + (i >= FOX_TAIL_N - FOX_ANIM_3D.update.target4 ? FOX_ANIM_3D.update.target5 * DEG * this.run : 0);
      if (moving && p.grounded) target += FOX_ANIM_3D.update.target6 * DEG * Math.sin(ph - FOX_ANIM_3D.update.targetSinX * i) * calm;
      else if (!moving) target += FOX_ANIM_3D.update.target7 * DEG * Math.sin(f.time * 2 * Math.PI * FOX_ANIM_3D.update.targetSinX2 - i * FOX_ANIM_3D.update.targetSinX3) * (i === 0 ? 1 : FOX_ANIM_3D.update.target8) * calm;
      if (i < FOX_ANIM_3D.update.n2) target += FOX_ANIM_3D.update.target9 * DEG * brake - Math.max(FOX_ANIM_3D.update.targetMaxValues, Math.min(FOX_ANIM_3D.update.targetMinValues, p.vy * FOX_ANIM_3D.update.targetMinValues2));
      const s = this.tailSprings[i] as SpringState;
      const val = reduced ? (s.value = target) : springStep(s, target, k, FOX_ANIM_3D.update.valSpringStepZeta, dt);
      this.bone(FOX_BONE.tail + i).rotation.set(0, FOX_ANIM_3D.update.setY2 * val, -val);
    }

    // Ears: springs on the head's bob, flat back 25° near the fire (n > 0.6), an idle flick every 3–7 s.
    for (let j = 0; j < 2; j++) {
      const back = f.n > FOX_ANIM_3D.update.back ? FOX_ANIM_3D.update.back2 * DEG * Math.min(1, (f.n - FOX_ANIM_3D.update.back) / FOX_ANIM_3D.update.backMinValues2) : 0;
      const period = FOX_ANIM_3D.update.period + FOX_ANIM_3D.update.period2 * h01(j, Math.floor(f.time / FOX_ANIM_3D.update.periodFloorX) + 11);
      const flick = !moving && (f.time + j * FOX_ANIM_3D.update.flick) % period < FOX_ANIM_3D.update.flick2 ? FOX_ANIM_3D.update.flick3 : 0;
      const target = back + flick - FOX_ANIM_3D.update.target10 * DEG * Math.max(-1, Math.min(1, G.bob * FOX_ANIM_3D.update.targetMinValues3)) * calm;
      const s = this.earSprings[j] as SpringState;
      const val = reduced ? (s.value = target) : springStep(s, target, FOX_ANIM_3D.update.valSpringStepK, FOX_ANIM_3D.update.valSpringStepZeta2, dt);
      this.bone(j === 0 ? FOX_BONE.earN : FOX_BONE.earF).rotation.set((j === 0 ? 1 : -1) * FOX_ANIM_3D.update.setX, 0, val);
    }
    this.shake.step(p, dt, reduced);
    this.shake.apply(this.bones);
    if (dt > 0) this.shake.fling(parts.fxs, p.x, p.y + FOX_ANIM_3D.update.setY3 * S * 0.5, PARTS_3D.FOX_Z, facingSign, FOX_ANIM_3D.update.setY3 * S, S);
    this.authored?.apply((out) => this.sample(out));

    // Feet / ear tip for the on-screen size check.
    this.feet.set(p.x, p.y, PARTS_3D.FOX_Z);
    this.top.set(p.x, p.y + FOX_ANIM_3D.update.setY3 * S, PARTS_3D.FOX_Z);
    this.trail.update(f, input, dt, parts, speed, facingSign);
    this.uniforms.uSoak.value *= 1 - this.shake.dry;
  }

  /** An authored fox moves to a new tier's handle: the new instance is built, then the old one disposed (M9 decision 31). */
  retarget(next: ModelHandle): void {
    const prev = this.authored;
    if (!prev) throw new Error('Only an authored fox changes handle; the procedural fox is the same at every tier');
    this.authored = new AuthoredFox(this.registry, next, this.root, this.snout);
    this.look = next.look;
    prev.dispose();
    this.bindBack();
  }

  /** Frees this fox's instance; its claim and the handle (geometry, look) go with the view and the loader. */
  dispose(): void {
    this.inst?.dispose();
    this.authored?.dispose();
  }
}

/** The legacy halo layer (`?halo=1`): one more skinned mesh on the contour hull, bound to the same skeleton. */
export function addHalo(parent: Object3D, hull: SkinnedMesh, mat: Material): void {
  const s = new SkinnedMesh(hull.geometry, mat);
  s.frustumCulled = false;
  parent.add(s);
  s.updateMatrixWorld(true);
  s.bind(hull.skeleton, new Matrix4());
}
