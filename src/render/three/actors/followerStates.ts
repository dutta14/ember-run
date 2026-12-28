import { FOLLOWER } from '../../../config/rules/animals';
import { ACTOR_ART } from '../../../config/look/actors/shared';
import { SIM } from '../../../config/rules/engine';
import { TERRAIN } from '../../../config/rules/world';
import type { RefugeLookup } from '../../../sim/refugeRegistry';
import { refugeDanger } from '../../../sim/refuges';
import { SPECIES, type Species } from '../../../sim/species';
import { h01 } from '../frame';
import { viewOf } from '../refugeKinds';
import { airKey, followerHz, followerStride, landDrop, stepAir } from '../species/gait';
import { DEG } from '../species/kit';
import { lookYaw } from '../species/owlMotion';
import { floorOffset, floorY, meander } from '../terrain';
import type { ActorParts, Placement, StateCtx } from './parts';
import type { Riders } from './riders';
import { FOLLOWER_STATES_3D } from '../../../config/look/actors/stage';

/** M4.9 airborne pose tuning, and the hardest landing's squash (normalises the follower touchdown dip). */
const AIR = ACTOR_ART.MOTION.air;
const LAND_MAX = ACTOR_ART.MOTION.land.base + ACTOR_ART.MOTION.land.perImpact;

/**
 * The follower states (architecture §3.5, `FollowerMotion`): each writes a `Placement` from the sim state and the
 * animal's memory. Hop-in, perches, cheer and the stream escape; following with lanes, air and swimming; scatter;
 * idle and owlet calls. The arithmetic is the pre-M9 `ActorsView.updateRabbits`, unchanged (render parity).
 */
export class FollowerStates {
  readonly bankedAt = new Map<number, number>();
  readonly slotTotal = new Map<number, number>();
  readonly slotCount = new Map<number, number>();
  readonly lane: Record<Species, number>;

  constructor(
    private readonly parts: ActorParts,
    private readonly riders: Riders,
    lane: Record<Species, number>,
  ) {
    this.lane = lane;
  }

  /** Hop off away from the fire and the camera into the near forest; fog swallows them. False once gone. */
  scatter(c: StateCtx, o: Placement): boolean {
    const { f, r, m, b, Sa, calm } = c;
    const tt = f.world.time - r.stateT;
    if (tt > FOLLOWER_STATES_3D.SCATTER_S + 0.5) return false;
    o.x = m.lastX + 5.4 * tt;
    o.z = m.lastZ - 7.2 * tt;
    const ground = floorY(f.world.terrain, o.x, o.z);
    const lift = tt < 0.3 ? (1 - tt / 0.3) * (m.lastY - ground) : 0;
    o.y = ground + lift;
    const hp = tt * 16 + r.id;
    o.hop = 2.5 * b.hop * Sa * Math.abs(Math.sin(hp)) * calm;
    o.yaw = 0.927 * Math.min(1, tt / 0.15);
    o.ear = 15 * DEG;
    o.stride = 1;
    m.phase = hp;
    o.shrink = tt > 0.6 ? Math.max(0, 1 - (tt - 0.6) / 0.5) : 1;
    return true;
  }

  /** Sheltered, banked or escaping: hop in to a perch on the refuge, settle, cheer, swim off. False without a refuge. */
  shelter(c: StateCtx, o: Placement, refuges: RefugeLookup): boolean {
    const { f, r, m, b, Sr, Sa, calm, dt } = c;
    const t = f.world.terrain;
    const simTime = f.world.time;
    const st = r.state;
    const ref = refuges.get(r.refugeId);
    if (!ref) return false;
    const d = ref.def;
    const k = this.slotCount.get(r.refugeId) ?? 0;
    this.slotCount.set(r.refugeId, k + 1);
    const total = this.slotTotal.get(r.refugeId) ?? 1;
    // M4: each refuge kind places its sheltered animals on its own surface (water, rock tops, ash).
    const perch = viewOf(d).perch(d, k, total, Sr, t, f.world.fox.x);
    const sx = perch.x;
    const sz = perch.z;
    const sy = perch.y;
    if (!m.hasFrom) {
      m.hasFrom = true;
      m.fromX = m.lastX;
      m.fromY = m.lastY;
      m.fromZ = m.lastZ;
    }
    const ht = (simTime - r.stateT - (k % 6) * 0.12) / FOLLOWER_STATES_3D.HOP_IN_S;
    if (st === 'sheltered' && ht < 1) {
      const e = Math.max(0, ht);
      o.x = m.fromX + (sx - m.fromX) * e;
      o.z = m.fromZ + (sz - m.fromZ) * e;
      const apex = Math.max(m.fromY, sy) + 0.5 * Sr;
      const up = e < 0.5 ? 1 - (1 - e * 2) * (1 - e * 2) : 1 - (e * 2 - 1) * (e * 2 - 1);
      o.y = e < 0.5 ? m.fromY + (apex - m.fromY) * up : sy + (apex - sy) * up;
      o.sq = e < 0.1 ? 0.85 : e > 0.9 ? 0.85 : 1.12;
      o.ear = 15 * DEG;
      o.yaw = 0;
      return true;
    }
    const { fxs, water } = this.parts;
    if (!m.splashed && perch.wet) {
      m.splashed = true;
      fxs.add('splash', sx, d.waterY + 0.02, sz, 0.4);
      if (!f.flags.reducedMotion) for (let i = 0; i < 8; i++) fxs.add('droplet', sx, d.waterY + 0.05, sz, 0.5, (h01(r.id, i) - 0.5) * 2.4, 2.5);
    }
    // Shuffle (not snap) when the perches re-spread: an arrival, or the fox stepping off.
    o.x = ht < 1.3 ? sx : m.lastX + (sx - m.lastX) * (1 - Math.exp(-dt / 0.2));
    o.y = sy;
    o.z = sz;
    o.sink = perch.wet ? 1 : 0;
    // A8: sheltering in a stream sits half under the waterline (the clip plane cuts the rest).
    if (perch.wet) {
      o.y -= 0.4 * b.top * Sa * Math.min(1, Math.max(0, ht));
      water.markWet(r.kind);
    }
    o.fold = Math.min(1, Math.max(0, ht - 1) / 1.5);
    o.yaw = -2.61;
    o.hop = 0.025 * Sr * Math.sin(2 * Math.PI * 0.6 * f.time + r.id) * calm;
    const period = 2 + 2 * h01(r.id, 17);
    o.ear = (f.time + h01(r.id, 19) * period) % period < 0.15 ? 8 * DEG : 0;
    if (st === 'sheltered') {
      const danger = refugeDanger(ref);
      if (danger > 0.5 && !f.flags.reducedMotion) o.x += 0.01 * Sr * danger * Math.sin(f.time * 14 * 2 * Math.PI + r.id * 3);
      o.ear += 30 * DEG * danger;
    } else {
      o.fold = 0;
      const age = f.time - (this.bankedAt.get(r.refugeId) ?? -99) - 0.2 - k * 0.08;
      if (age > 0 && age < 0.64) {
        const cc = Math.abs(Math.sin((age / 0.32) * Math.PI));
        o.hop = 0.35 * Sr * cc * calm;
        o.sq = 1 + 0.12 * cc;
        o.ear = -10 * DEG;
        o.sink = cc > 0.3 ? 0 : 1;
        o.yaw = -1.22;
      } else if (age >= 0.64 && age < FOLLOWER_STATES_3D.CHEER_S) o.yaw = -1.22;
    }
    if (st === 'escaping') {
      // D6: swim off down the stream channel toward the camera (+z), following its meander, then fade out downstream.
      const tt = Math.max(0, simTime - r.stateT - (k % 4) * 0.12);
      const dz = 5.2 * tt * Math.min(1, 0.35 + tt);
      o.z = sz + dz;
      const cx0 = (d.x0 + d.x1) / 2;
      o.x = sx + meander(o.z) - meander(sz);
      o.y = d.waterY + floorOffset(cx0 + meander(o.z), o.z) - 0.4 * 0.22 * Sr;
      o.hop = 0.06 * Sr * Math.abs(Math.sin(tt * 7 + r.id)) * calm;
      o.yaw = -Math.PI / 2 + 0.15 * Math.sin(tt * 3 + r.id);
      o.ear = 10 * DEG;
      o.sink = 1;
      o.fold = 0;
      const left = FOLLOWER.ESCAPE_S - (simTime - r.stateT);
      o.shrink = Math.max(0, Math.min(1, left / 1.1));
    }
    return true;
  }

  /** Following or committed: the gait (or the airborne pose off the ground), its lane, and swimming in a stream. */
  follow(c: StateCtx, o: Placement): void {
    const { f, r, m, b, Sa, calm, dt } = c;
    const { water } = this.parts;
    const movingR = Math.abs(r.vx) > 0.2;
    // M4.9 owner bug: off the ground (a breadcrumb jump) the gait clock holds and an airborne pose takes over.
    const vy = (r.y - r.prevY) / SIM.DT;
    const airborne = o.y - f.world.terrain.heightAt(o.x) > AIR.airH;
    const air = stepAir(m, airborne, vy, dt);
    // M4.9: cadence and stride from the actual ground speed (a wading 0.45× follower slows its legs, not slides).
    const hz = followerHz(b.cadence, r.vx);
    if (!airborne && (movingR || Math.abs(Math.sin(m.phase)) > 0.08)) m.phase += dt * 2 * Math.PI * hz;
    const s = Math.abs(Math.sin(m.phase));
    o.hop = b.hop * Sa * s * calm * (1 - air);
    o.stride = movingR ? followerStride(r.vx, hz, b.strideM, Sa) * calm : 0;
    // M4.5 A7 half-bound (spec §5.2): a 6% squash at the plant, nose-up on the push and nose-down into the
    // landing (sin 2φ is + while rising), ears trailing on the arc.
    o.sq = f.flags.reducedMotion ? 1 : s < 0.15 ? 0.94 : 1 + 0.06 * s;
    if (b.squash) o.lean = 12 * DEG * Math.sin(2 * m.phase) * o.stride * calm;
    o.ear = -10 * DEG * s * o.stride;
    o.lean += (airKey(b.air.pitch, m.jump) * calm - o.lean) * air;
    o.ear += (AIR.earBack - o.ear) * air;
    o.sq += (1 - o.sq) * air;
    // Touchdown: dip (and squash, if the body squashes) by the impact speed.
    const drop = landDrop(m, calm);
    o.sq *= 1 - drop;
    o.y -= AIR.landDip * b.top * Sa * (drop / LAND_MAX);
    o.airK = air;
    o.jumpK = m.jump;
    if (r.vx < -0.3) o.yaw = Math.PI;
    const lanes = b.lanes;
    o.z = lanes[this.lane[r.kind]++ % lanes.length] ?? 0;
    // Ease into the lane from wherever it was.
    o.z = m.lastZ + (o.z - m.lastZ) * Math.min(1, dt * 4);
    // A8: animals shorter than ~1.6× the water depth swim (body half under, a slow paddle bob, a wake V);
    // taller ones wade on the bed. Table-driven by the motion spec's height, no species switch.
    if (water.inStream(o.x) && b.top * Sa < 1.6 * TERRAIN.WATER_DEPTH) {
      o.y = Math.max(o.y, water.span.y - 0.5 * b.top * Sa);
      o.hop = 0.02 * Sa * Math.sin(m.phase * 2) * calm;
      o.lean = 0;
      o.sq = 1;
      o.sink = 1;
      water.markWet(r.kind);
      water.pushWake(f, f.time, o.x + (r.vx < -0.3 ? -1 : 1) * 0.3 * b.top * Sa, o.z, r.vx < -0.3 ? -1 : 1, 0.9 * b.top * Sa, Math.abs(r.vx), 0);
    } else if (water.inStream(o.x)) water.markWet(r.kind);
  }

  /** Waiting to be recruited: ear flicks, and a calling species' call pose and look-abouts. */
  idle(c: StateCtx, o: Placement): void {
    const { f, r, b, Sa } = c;
    const period = 2 + 2 * h01(r.id, 17);
    o.ear = (f.time + h01(r.id, 19) * period) % period < 0.15 ? 8 * DEG : 0;
    o.yaw = -0.5;
    o.z = 0.2;
    if (!SPECIES[r.kind].calls) return;
    const cp = this.riders.callPose(f, o.x, o.y + b.top * Sa, o.z);
    o.sq = cp.stretch;
    o.lean = cp.lean;
    o.headPitch = cp.headPitch;
    o.beak = cp.call;
    // O6: between calls the chick looks about (toward the camera and back).
    // The head rests half-turned to the camera (owls turn heads, not bodies).
    const look = !f.flags.reducedMotion && cp.call === 0 && cp.stretch === 1 ? 0.6 * lookYaw(f.time, r.id, 0) : 0;
    o.headYaw = Math.sign(Math.cos(o.yaw) || 1) * (look - 0.5);
  }
}
