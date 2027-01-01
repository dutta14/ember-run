import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import { OWLET } from '../../../config/rules/animals';
import type { Rabbit } from '../../../sim/followers';
import type { Species } from '../../../sim/species';
import { tierOfCaps, type Frame } from '../frame';
import { FOLLOWER_MOTION } from '../species/motion';
import { callPose, lookYaw, RIDE_SEATS, RIDE_STEADY, swoopPose, type CallPose } from '../species/owlMotion';
import type { LimbPose } from '../species/types';
import type { FollowerDraw } from './followerDraw';
import type { FoxActor } from './fox';
import { ACTOR_C, type ActorParts, type FollowerMem } from './parts';
import { RIDERS_3D, RIDER_POSES_3D } from '../../../config/look/actors/stage';
import { OWL_MOTION_3D, OWLET_POSE_3D } from '../../../config/look/actors/owlet';
import { DEG } from '../species/kit';
import { RiderSpring, type SeatIn, type SeatOut } from './riderSpring';

/**
 * Animals off their own feet (architecture §3.5): owlets riding the fox, the parent owl's fetch swoop, and a caller's
 * call pose and sound arcs. Shares the followers' `LimbPose` scratch, since each writes only the channels it owns.
 */
export class Riders {
  /** The parent owl's fade this frame (its dithered opacity), the strongest swoop wins. */
  parentFade = 0;
  private readonly call: CallPose = { stretch: 1, lean: 0, headPitch: 0, call: 0 };
  private readonly seat = new Vector3();
  private readonly m4 = new Matrix4();
  private readonly frame = new Matrix4();
  private readonly q = new Quaternion();
  private readonly e = new Euler();
  private readonly v = new Vector3();
  private readonly s = new Vector3();
  private readonly springs = RIDE_SEATS.map(() => new RiderSpring());
  /** The frame each seat was last drawn on (a seat drawn after a gap starts its spring at rest). */
  private readonly drawnAt = RIDE_SEATS.map(() => -1);
  private frameNo = 0;
  private readonly seatIn: SeatIn = { rel: 0, fore: 0, pitch: 0, S: 1, grounded: true, landImpact: 0, shake: 0, dt: 0, rigid: true, cont: false };
  private readonly seatOut: SeatOut = { dy: 0, dx: 0, pitch: 0, stub: 0 };

  constructor(
    private readonly fox: FoxActor,
    private readonly species: Readonly<Record<Species, FollowerDraw>>,
    private readonly parents: Readonly<Record<Species, FollowerDraw | null>>,
    private readonly parts: ActorParts,
    private readonly limbPose: LimbPose,
  ) {}

  /** Start a frame: clears the parent's fade and counts the frame for the seat springs. */
  begin(): void {
    this.parentFade = 0;
    this.frameNo++;
  }

  /**
   * Spec O2/O5: carried animal `i` stands upright on the fox's shoulders, facing forward, its feet on the seat: the seat
   * rides the fox's `socket_back` (P15), placed so the rest pose puts it where it always stood. Its body cancels most of
   * the fox's pitch and its head 90% of what is left, so the eyes ride level while the fox gallops underneath; every few
   * seconds it looks round toward the camera. P21: the seat rides a spring on the socket's height (`RiderSpring`).
   */
  drawRider(f: Frame, r: Rabbit, i: number): void {
    const seat = RIDE_SEATS[i];
    const riders = this.species[r.kind];
    if (!seat || !this.fox.root.visible) return;
    const B = this.fox.body;
    const back = this.fox.back;
    back.updateWorldMatrix(true, false);
    // Fox-local "toward the camera" flips while the fox faces left.
    const cam = Math.cos(this.fox.root.rotation.y);
    const pitch = B.rotation.z;
    const run = this.fox.run;
    const S = this.fox.root.scale;
    const sway = this.sway(f, i, S.x, pitch, cam);
    const bodyPitch = -pitch * RIDE_STEADY.body - RIDE_STEADY.lean * run + sway.pitch;
    // The seat is in the body's rest frame; back.matrixWorld · seatFrame puts that frame on the socket (decision 34).
    this.frame.multiplyMatrices(back.matrixWorld, this.fox.seatFrame);
    this.seat.set(seat.x, seat.y, seat.z * cam);
    this.e.set(0, seat.yaw * cam, bodyPitch);
    this.q.setFromEuler(this.e);
    // Undo the fox's squash (seatFrame already undid an authored model's fit) so the chick keeps its own shape.
    this.v.setFromMatrixScale(this.frame);
    this.s.set((seat.scale * S.x) / this.v.x, (seat.scale * S.y) / this.v.y, (seat.scale * S.z) / this.v.z);
    this.m4.compose(this.seat, this.q, this.s).premultiply(this.frame);
    this.m4.elements[12] += sway.dx * cam;
    this.m4.elements[13] += sway.dy;
    const lp = this.limbPose;
    lp.ear = 0;
    lp.stride = 0;
    lp.fold = 0;
    lp.call = 0;
    lp.flap = (OWLET_POSE_3D.rideWing + sway.stub) * DEG;
    lp.headPitch = -(pitch + bodyPitch) * RIDE_STEADY.head;
    // M4.5 N7: the face rests 40° toward the camera so the disc, eyes and tufts read (edge-on it was a beige ball).
    lp.headYaw = (RIDER_POSES_3D.drawRider.headYaw + (f.flags.reducedMotion ? 0 : 0.5 * lookYaw(f.time, r.id, 0))) * cam;
    riders.push(this.m4, lp);
    lp.flap = 0;
  }
  /**
   * Seat `i`'s spring offsets this frame: the socket's height above the fox's root, its place ahead of it along the
   * facing (`cam`) and the back's `pitch`, each sprung; rigid under reduced motion and at Low (design §7).
   */
  private sway(f: Frame, i: number, S: number, pitch: number, cam: number): SeatOut {
    const out = this.seatOut;
    const spring = this.springs[i];
    if (!spring) return Object.assign(out, { dy: 0, dx: 0, pitch: 0, stub: 0 });
    const p = this.seatIn;
    p.cont = this.drawnAt[i] === this.frameNo - 1;
    this.drawnAt[i] = this.frameNo;
    this.v.copy(this.fox.backAt).applyMatrix4(this.fox.back.matrixWorld);
    p.rel = this.v.y - this.fox.root.position.y;
    p.fore = (this.v.x - this.fox.root.position.x) * cam;
    p.pitch = pitch;
    p.S = S;
    p.grounded = this.fox.grounded;
    p.landImpact = this.fox.landImpact;
    p.shake = this.fox.shake.weight;
    p.dt = f.dt;
    p.rigid = f.flags.reducedMotion || tierOfCaps(f.caps) === 'low';
    return spring.step(p, out);
  }

  /** As built (P19), and every seat spring at rest. */
  reset(): void {
    this.parentFade = 0;
    for (const sp of this.springs) sp.reset();
    this.drawnAt.fill(-1);
    Object.assign(this.call, { stretch: 1, lean: 0, headPitch: 0, call: 0 });
  }

  /** A2: the parent owl glides in, picks the owlet and climbs away (neutral, never alarming). */
  drawSwoop(f: Frame, r: Rabbit, m: FollowerMem, Sa: number): void {
    const tt = f.world.time - r.stateT;
    const sp = swoopPose(tt, OWLET.SWOOP_S, f.flags.reducedMotion);
    if (tt > OWLET.SWOOP_S || (sp.parent <= RIDER_POSES_3D.drawSwoop.n && sp.owlet <= RIDER_POSES_3D.drawSwoop.n2)) return;
    const ox = m.lastX;
    const oy = m.lastY;
    const oz = m.lastZ;
    const px = ox + sp.px;
    const py = oy + sp.py;
    const pz = oz + sp.pz;
    const lp = this.limbPose;
    lp.ear = 0;
    lp.stride = 0;
    lp.fold = 0;
    lp.call = 0;
    lp.headPitch = 0;
    lp.headYaw = 0;
    const spec = FOLLOWER_MOTION[r.kind];
    const parents = this.parents[r.kind];
    const ps = (spec.parent ? FOLLOWER_MOTION[spec.parent].scale : 0) * (Sa / spec.scale);
    if (parents && sp.parent > RIDER_POSES_3D.drawSwoop.n3) {
      // P3: banked toward the camera in flight so the wing tops and fingered primaries read; standing when reduced.
      const reduced = f.flags.reducedMotion;
      this.e.set(reduced ? 0 : RIDER_POSES_3D.drawSwoop.setX, reduced ? -0.5 : sp.px < 0 ? 0 : RIDER_POSES_3D.drawSwoop.setY, 0);
      this.q.setFromEuler(this.e);
      this.v.set(px, py, pz);
      this.s.setScalar(ps);
      this.m4.compose(this.v, this.q, this.s);
      lp.flap = sp.flap;
      parents.push(this.m4, lp);
      this.parentFade = Math.max(this.parentFade, sp.parent);
      lp.flap = 0;
    }
    const os = Sa * sp.owlet;
    if (os > RIDER_POSES_3D.drawSwoop.n4) {
      const k = sp.pick;
      this.v.set(ox + (px - ox) * k, oy + (py - RIDER_POSES_3D.drawSwoop.setY2 * ps - oy) * k, oz + (pz - oz) * k);
      this.q.identity();
      this.s.setScalar(os);
      this.m4.compose(this.v, this.q, this.s);
      // Carried, the owlet's stubs echo the parent's beat a little.
      lp.flap = sp.flap * OWLET_POSE_3D.carryFlap;
      this.species[r.kind].push(this.m4, lp);
      lp.flap = 0;
    }
  }

  /**
   * A calling animal (spec O6): two half-arcs rise above it every 1.2 s (static in reduced motion) while it
   * leans in, puffs, then lifts its head and opens its beak. The clock is sim time, so the beak opens on
   * the same beat as the audio's call (feel.ts fires `animalCall` every OWLET.CALL_EVERY_S of sim time).
   */
  callPose(f: Frame, x: number, topY: number, z: number): CallPose {
    const out = this.call;
    out.stretch = 1;
    out.lean = 0;
    out.headPitch = 0;
    out.call = 0;
    if (x < f.c0 - 2 || x > f.c1 + 2) return out;
    const { rings } = this.parts;
    if (f.flags.reducedMotion) {
      rings.pushC(x, topY + RIDER_POSES_3D.callPose.pushCY, z, RIDER_POSES_3D.callPose.pushCW, RIDER_POSES_3D.callPose.pushCH, ACTOR_C.sweep, RIDER_POSES_3D.callPose.pushCA, 0, RIDER_POSES_3D.callPose.pushCM1, 1, 0);
      return out;
    }
    const age = (f.world.time + OWL_MOTION_3D.CALL_OPEN_S) % RIDERS_3D.CALL_EVERY_S;
    for (let a = 0; a < 2; a++) {
      const k = (age - OWL_MOTION_3D.CALL_OPEN_S - RIDER_POSES_3D.callPose.k * a) / RIDERS_3D.ARC_S;
      if (k < 0 || k >= 1) continue;
      const e = 1 - (1 - k) * (1 - k) * (1 - k);
      const rad = RIDER_POSES_3D.callPose.rad + RIDER_POSES_3D.callPose.rad2 * e;
      rings.pushC(x, topY + RIDER_POSES_3D.callPose.pushCY2 + RIDER_POSES_3D.callPose.pushCY3 * e, z, rad * 2, rad, ACTOR_C.sweep, RIDER_POSES_3D.callPose.pushCA2 * (1 - k), 0, RIDER_POSES_3D.callPose.pushCM12 / rad, 1, 0);
    }
    return callPose(age, out);
  }
}
