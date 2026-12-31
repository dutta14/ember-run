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
import { blendKeys, gaitHz, gaitKeys, gaitTop, stepGaitMode, type GaitProfile } from '../species/followerGait';
import { FOLLOWER_RIG } from '../species/followerRig';
import { DEG } from '../species/kit';
import { lookYaw } from '../species/owlMotion';
import { floorOffset, floorY, meander } from '../terrain';
import type { ActorParts, Placement, StateCtx } from './parts';
import type { Riders } from './riders';
import { RockCrawl } from './rockCrawl';
import { FOLLOWER_STATES_3D, FOLLOWER_POSES_3D } from '../../../config/look/actors/stage';

/** M4.9 airborne pose tuning. */
const AIR = ACTOR_ART.MOTION.air;
const KEYS = gaitKeys();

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
  /** M9.98: followers in a rock's crack crawl in to slots, not perches. */
  readonly rock = new RockCrawl();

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
    o.x = m.lastX + FOLLOWER_POSES_3D.scatter.x * tt;
    o.z = m.lastZ - FOLLOWER_POSES_3D.scatter.z * tt;
    const ground = floorY(f.world.terrain, o.x, o.z);
    const lift = tt < FOLLOWER_POSES_3D.scatter.lift ? (1 - tt / FOLLOWER_POSES_3D.scatter.lift) * (m.lastY - ground) : 0;
    o.y = ground + lift;
    o.yaw = FOLLOWER_POSES_3D.scatter.yaw * Math.min(1, tt / FOLLOWER_POSES_3D.scatter.yawMinValues);
    o.ear = FOLLOWER_POSES_3D.scatter.ear * DEG;
    const g = FOLLOWER_RIG[r.kind]?.gait;
    if (g) this.gait(c, o, g, Math.hypot(FOLLOWER_POSES_3D.scatter.x, FOLLOWER_POSES_3D.scatter.z), 0, true);
    else {
      const hp = tt * FOLLOWER_POSES_3D.scatter.hopRate + r.id;
      o.hop = FOLLOWER_POSES_3D.scatter.hopHeightBy * b.hop * Sa * Math.abs(Math.sin(hp)) * calm;
      o.stride = 1;
      m.phase = hp;
    }
    o.shrink = tt > FOLLOWER_POSES_3D.scatter.shrink ? Math.max(0, 1 - (tt - FOLLOWER_POSES_3D.scatter.shrink) / 0.5) : 1;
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
    if (ref.def.kind === 'rock') return this.rock.pose(c, o, ref);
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
    const ht = (simTime - r.stateT - (k % 6) * FOLLOWER_POSES_3D.shelter.ht) / FOLLOWER_STATES_3D.HOP_IN_S;
    if (st === 'sheltered' && ht < 1) {
      const e = Math.max(0, ht);
      o.x = m.fromX + (sx - m.fromX) * e;
      o.z = m.fromZ + (sz - m.fromZ) * e;
      const apex = Math.max(m.fromY, sy) + 0.5 * Sr;
      const up = e < 0.5 ? 1 - (1 - e * 2) * (1 - e * 2) : 1 - (e * 2 - 1) * (e * 2 - 1);
      o.y = e < 0.5 ? m.fromY + (apex - m.fromY) * up : sy + (apex - sy) * up;
      o.sq = e < FOLLOWER_POSES_3D.shelter.sq ? FOLLOWER_POSES_3D.shelter.sq2 : e > FOLLOWER_POSES_3D.shelter.sq3 ? FOLLOWER_POSES_3D.shelter.sq4 : FOLLOWER_POSES_3D.shelter.sq5;
      o.ear = FOLLOWER_POSES_3D.shelter.ear * DEG;
      o.yaw = 0;
      return true;
    }
    const { fxs, water } = this.parts;
    if (!m.splashed && perch.wet) {
      m.splashed = true;
      fxs.add('splash', sx, d.waterY + FOLLOWER_POSES_3D.shelter.addY, sz, FOLLOWER_POSES_3D.shelter.addLife);
      if (!f.flags.reducedMotion) for (let i = 0; i < 8; i++) fxs.add('droplet', sx, d.waterY + FOLLOWER_POSES_3D.shelter.addY2, sz, 0.5, (h01(r.id, i) - 0.5) * FOLLOWER_POSES_3D.shelter.addVx, FOLLOWER_POSES_3D.shelter.addVy);
    }
    // Shuffle (not snap) when the perches re-spread: an arrival, or the fox stepping off.
    o.x = ht < FOLLOWER_POSES_3D.shelter.x ? sx : m.lastX + (sx - m.lastX) * (1 - Math.exp(-dt / FOLLOWER_POSES_3D.shelter.xExpX));
    o.y = sy;
    o.z = sz;
    o.sink = perch.wet ? 1 : 0;
    // A8: sheltering in a stream sits half under the waterline (the clip plane cuts the rest).
    if (perch.wet) {
      o.y -= FOLLOWER_POSES_3D.shelter.y * b.top * Sa * Math.min(1, Math.max(0, ht));
      water.markWet(r.kind);
    }
    o.fold = Math.min(1, Math.max(0, ht - 1) / FOLLOWER_POSES_3D.shelter.foldMinValues);
    o.yaw = FOLLOWER_POSES_3D.shelter.yaw;
    o.hop = FOLLOWER_POSES_3D.shelter.hop * Sr * Math.sin(2 * Math.PI * FOLLOWER_POSES_3D.shelter.hopSinX * f.time + r.id) * calm;
    const period = 2 + 2 * h01(r.id, 17);
    o.ear = (f.time + h01(r.id, 19) * period) % period < FOLLOWER_POSES_3D.shelter.ear2 ? FOLLOWER_POSES_3D.shelter.ear3 * DEG : 0;
    if (st === 'sheltered') {
      const danger = refugeDanger(ref);
      if (danger > 0.5 && !f.flags.reducedMotion) o.x += FOLLOWER_POSES_3D.shelter.x2 * Sr * danger * Math.sin(f.time * FOLLOWER_POSES_3D.shelter.xSinX * 2 * Math.PI + r.id * FOLLOWER_POSES_3D.shelter.xSinX2);
      o.ear += FOLLOWER_POSES_3D.shelter.ear4 * DEG * danger;
    } else {
      o.fold = 0;
      const age = f.time - (this.bankedAt.get(r.refugeId) ?? -99) - FOLLOWER_POSES_3D.shelter.age - k * FOLLOWER_POSES_3D.shelter.age2;
      if (age > 0 && age < FOLLOWER_POSES_3D.shelter.cheerS) {
        const cc = Math.abs(Math.sin((age / FOLLOWER_POSES_3D.shelter.cheerHopS) * Math.PI));
        o.hop = FOLLOWER_POSES_3D.shelter.cheerHop * Sr * cc * calm;
        o.sq = 1 + FOLLOWER_POSES_3D.shelter.sq6 * cc;
        o.ear = FOLLOWER_POSES_3D.shelter.ear5 * DEG;
        o.sink = cc > FOLLOWER_POSES_3D.shelter.sink ? 0 : 1;
        o.yaw = FOLLOWER_POSES_3D.shelter.yaw2;
      } else if (age >= FOLLOWER_POSES_3D.shelter.n2 && age < FOLLOWER_STATES_3D.CHEER_S) o.yaw = FOLLOWER_POSES_3D.shelter.yaw3;
    }
    if (st === 'escaping') {
      // D6: swim off down the stream channel toward the camera (+z), following its meander, then fade out downstream.
      const tt = Math.max(0, simTime - r.stateT - (k % 4) * FOLLOWER_POSES_3D.shelter.ttMaxValues);
      const dz = FOLLOWER_POSES_3D.shelter.dz * tt * Math.min(1, FOLLOWER_POSES_3D.shelter.dzMinValues + tt);
      o.z = sz + dz;
      const cx0 = (d.x0 + d.x1) / 2;
      o.x = sx + meander(o.z) - meander(sz);
      o.y = d.waterY + floorOffset(cx0 + meander(o.z), o.z) - FOLLOWER_POSES_3D.shelter.y2 * FOLLOWER_POSES_3D.shelter.y3 * Sr;
      o.hop = FOLLOWER_POSES_3D.shelter.hop3 * Sr * Math.abs(Math.sin(tt * FOLLOWER_POSES_3D.shelter.hopSinX2 + r.id)) * calm;
      o.yaw = -Math.PI / 2 + FOLLOWER_POSES_3D.shelter.yaw4 * Math.sin(tt * FOLLOWER_POSES_3D.shelter.yawSinX + r.id);
      o.ear = FOLLOWER_POSES_3D.shelter.ear6 * DEG;
      o.sink = 1;
      o.fold = 0;
      const left = FOLLOWER.ESCAPE_S - (simTime - r.stateT);
      o.shrink = Math.max(0, Math.min(1, left / FOLLOWER_POSES_3D.shelter.shrinkMinValues));
    }
    return true;
  }

  /** Following or committed: the gait (or the airborne pose off the ground), its lane, and swimming in a stream. */
  follow(c: StateCtx, o: Placement): void {
    const { f, r, m, b, Sa, calm, dt } = c;
    const { water } = this.parts;
    const movingR = Math.abs(r.vx) > FOLLOWER_POSES_3D.follow.movingR;
    // M4.9 owner bug: off the ground (a breadcrumb jump) the gait clock holds and an airborne pose takes over.
    const vy = (r.y - r.prevY) / SIM.DT;
    const airborne = o.y - f.world.terrain.heightAt(o.x) > AIR.airH;
    const jump = m.jump;
    const air = stepAir(m, airborne, vy, dt);
    // Criterion 29: on the ground the airborne keys hold their landing phase while they blend out (not swing back
    // through the apex as the vertical speed settles), then rest at the apex for the next take-off.
    if (!airborne) m.jump = m.air > 0 ? jump : 0.5;
    const g = FOLLOWER_RIG[r.kind]?.gait;
    if (g) {
      // M9.985: a planted-feet gait. The legs carry the body, so no whole-body hop, squash or lean on the ground.
      this.gait(c, o, g, r.vx, water.inStream(o.x) ? Math.min(1, TERRAIN.WATER_DEPTH / (b.top * Sa)) : 0, movingR, airborne, b.air.legs ? air : 0);
      o.lean = airKey(b.air.pitch, m.jump) * calm * air;
      o.ear = AIR.earBack * air;
      o.sq = 1;
    } else {
      // M4.9: cadence and stride from the actual ground speed (a wading 0.45× follower slows its legs, not slides).
      const hz = followerHz(b.cadence, r.vx);
      if (!airborne && (movingR || Math.abs(Math.sin(m.phase)) > FOLLOWER_POSES_3D.follow.n)) m.phase += dt * 2 * Math.PI * hz;
      const s = Math.abs(Math.sin(m.phase));
      o.hop = b.hop * Sa * s * calm * (1 - air);
      o.stride = movingR ? followerStride(r.vx, hz, b.strideM, Sa) * calm : 0;
      // M4.5 A7 half-bound (spec §5.2): a 6% squash at the plant, nose-up on the push and nose-down into the
      // landing (sin 2φ is + while rising), ears trailing on the arc.
      o.sq = f.flags.reducedMotion ? 1 : s < FOLLOWER_POSES_3D.follow.sq ? FOLLOWER_POSES_3D.follow.sq2 : 1 + FOLLOWER_POSES_3D.follow.sq3 * s;
      if (b.squash) o.lean = FOLLOWER_POSES_3D.follow.lean * DEG * Math.sin(2 * m.phase) * o.stride * calm;
      o.ear = FOLLOWER_POSES_3D.follow.ear * DEG * s * o.stride;
      o.lean += (airKey(b.air.pitch, m.jump) * calm - o.lean) * air;
      o.ear += (AIR.earBack - o.ear) * air;
      o.sq += (1 - o.sq) * air;
    }
    // Touchdown: dip (and squash, if the body squashes) by the impact speed.
    const drop = landDrop(m, calm);
    o.sq *= 1 - drop;
    o.y -= AIR.landDip * b.top * Sa * (drop / (ACTOR_ART.MOTION.land.base + ACTOR_ART.MOTION.land.perImpact));
    o.airK = air;
    o.jumpK = m.jump;
    if (r.vx < FOLLOWER_POSES_3D.follow.n2) o.yaw = Math.PI;
    const lanes = b.lanes;
    o.z = lanes[this.lane[r.kind]++ % lanes.length] ?? 0;
    // Ease into the lane from wherever it was.
    o.z = m.lastZ + (o.z - m.lastZ) * Math.min(1, dt * FOLLOWER_POSES_3D.follow.zMinValues);
    // A8: animals shorter than ~1.6× the water depth swim (body half under, a slow paddle bob, a wake V);
    // taller ones wade on the bed. Table-driven by the motion spec's height, no species switch.
    if (water.inStream(o.x) && b.top * Sa < FOLLOWER_POSES_3D.follow.n3 * TERRAIN.WATER_DEPTH) {
      o.y = Math.max(o.y, water.span.y - 0.5 * b.top * Sa);
      o.hop = FOLLOWER_POSES_3D.follow.hop * Sa * Math.sin(m.phase * 2) * calm;
      o.wade = 0;
      o.lean = 0;
      o.sq = 1;
      o.sink = 1;
      water.markWet(r.kind);
      water.pushWake(f, f.time, o.x + (r.vx < FOLLOWER_POSES_3D.follow.pushWakeX ? -1 : 1) * FOLLOWER_POSES_3D.follow.pushWakeX2 * b.top * Sa, o.z, r.vx < FOLLOWER_POSES_3D.follow.pushWakeX ? -1 : 1, FOLLOWER_POSES_3D.follow.pushWakeLen * b.top * Sa, Math.abs(r.vx), 0);
    } else if (water.inStream(o.x)) water.markWet(r.kind);
  }

  /**
   * A planted-feet gait at world speed `v` (M9.985 WP-3): the cycle runs at the profile's rate for the animal's own
   * speed (so stride × cadence is the ground speed), the slow/fast switch steps with hysteresis, and wading eases in.
   * Off the ground (criterion 29, decision 31) the cycle and the slow/fast blend hold at their take-off values, so the
   * legs land on the stride they left; `air` (0 for a species with no airborne leg keys) is how fully the keys cover
   * the legs, and once they do the cycle is set to the first forefoot's touchdown, so the landing blends into the plant.
   */
  private gait(c: StateCtx, o: Placement, g: GaitProfile, v: number, depth: number, moving: boolean, airborne = false, air = 0): void {
    const { m, Sa, dt } = c;
    m.gaitWade = Number.isNaN(m.gaitWade) ? depth : m.gaitWade + (depth - m.gaitWade) * Math.min(1, dt / g.blendS);
    o.speed = moving ? Math.abs(v) / Sa : 0;
    o.mode = airborne && !Number.isNaN(m.gaitMode) ? m.gaitMode : stepGaitMode(m, g, moving ? v : 0, dt);
    o.top = gaitTop(g, v);
    o.wade = m.gaitWade;
    o.stride = moving ? followerStride(v, 1, undefined, Sa) : 0;
    o.hop = 0;
    if (airborne) {
      if (air >= 1) m.phase = 2 * Math.PI * (Math.floor(m.phase / (2 * Math.PI)) + (blendKeys(g, o.mode, o.top, KEYS).touch[0] ?? 0));
    } else if (moving) m.phase += dt * 2 * Math.PI * gaitHz(g, o.speed, o.wade);
  }

  /** Waiting to be recruited: ear flicks, and a calling species' call pose and look-abouts. */
  idle(c: StateCtx, o: Placement): void {
    const { f, r, b, Sa } = c;
    const period = 2 + 2 * h01(r.id, 17);
    o.ear = (f.time + h01(r.id, 19) * period) % period < FOLLOWER_POSES_3D.idle.ear ? FOLLOWER_POSES_3D.idle.ear2 * DEG : 0;
    o.yaw = -0.5;
    o.z = FOLLOWER_POSES_3D.idle.z;
    if (!SPECIES[r.kind].calls) return;
    const cp = this.riders.callPose(f, o.x, o.y + b.top * Sa, o.z);
    o.sq = cp.stretch;
    o.lean = cp.lean;
    o.headPitch = cp.headPitch;
    o.beak = cp.call;
    // O6: between calls the chick looks about (toward the camera and back).
    // The head rests half-turned to the camera (owls turn heads, not bodies).
    const look = !f.flags.reducedMotion && cp.call === 0 && cp.stretch === 1 ? FOLLOWER_POSES_3D.idle.look * lookYaw(f.time, r.id, 0) : 0;
    o.headYaw = Math.sign(Math.cos(o.yaw) || 1) * (look - 0.5);
  }
}
