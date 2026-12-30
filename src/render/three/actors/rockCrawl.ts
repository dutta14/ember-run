import { FOLLOWER, REFUGE_KINDS } from '../../../config/rules/animals';
import { RENDER3D } from '../../../config/look/camera';
import { ROCK_OUTCROP_3D, ROCK_SHELTER_3D } from '../../../config/look/three/refuges';
import { FOLLOWER_POSES_3D } from '../../../config/look/actors/stage';
import type { Rabbit } from '../../../sim/followers';
import type { RefugeLookup } from '../../../sim/refugeRegistry';
import { refugeDanger, type Refuge } from '../../../sim/refuges';
import type { Species } from '../../../sim/species';
import type { RefugeDefOf } from '../../../sim/terrain';
import { crackFloor, crawlRise, planRockSlots, type RockSlot } from '../../shared/rockShelter';
import { smoothstep } from '../colorMath';
import { h01 } from '../frame';
import { followerHz, followerStride } from '../species/gait';
import { DEG } from '../species/kit';
import type { BaseHeightSource } from '../terrain';
import type { ShelterFact } from '../../diagnostics';
import type { Placement, StateCtx } from './parts';

/** One rock's crack this frame: its sheltered animals in arrival order and their slots. */
interface Crack {
  def: RefugeDefOf<'rock'>;
  floor: number;
  readonly members: Rabbit[];
  readonly kinds: Species[];
  readonly slots: RockSlot[];
  /** Diagnostics: sheltered or banked members, and how many of them were drawn inside the mouth this frame. */
  held: number;
  inside: number;
}

const HALF_PI = Math.PI / 2;
/** The settled yaw, taken the short way round from facing into the crack (+π/2). */
const OUT_YAW = (): number => FOLLOWER_POSES_3D.shelter.yaw + 2 * Math.PI;

/**
 * Followers sheltering in a rock (M9.98 design-spec §4): each crawls in over exactly `CRAWL_S` from its own arrival
 * (turn in to the threshold, crawl through the opening, turn and settle), to a slot laid out from the def, then idles
 * under the lip, cheers small when banked and eases deeper out of sight while escaping. No ground shadow anywhere in
 * the crack. Render only: the sim holds the animals in the span.
 */
export class RockCrawl {
  /** Sim time each animal first sheltered (its `stateT` then; banking resets `stateT`, the crawl must not). */
  private readonly arrived = new Map<number, number>();
  private readonly cracks = new Map<number, Crack>();
  private readonly slotOf = new Map<number, RockSlot>();
  private ground: BaseHeightSource | null = null;
  /** The same height source as the outcrop's foot (`RefugeGround.footAt`), so the crack floor meets the drawn rock. */
  private readonly footAt = (x: number): number => this.ground?.baseHeight(x) ?? 0;
  private readonly byArrival = (a: Rabbit, b: Rabbit): number => (this.arrived.get(a.id) ?? a.stateT) - (this.arrived.get(b.id) ?? b.stateT) || a.id - b.id;

  reset(): void {
    this.arrived.clear();
    this.cracks.clear();
    this.slotOf.clear();
  }

  /**
   * Lay out every rock's slots for this frame (`scale`: the actor scale over the ×1 the capacities are set at; `base`:
   * the actor base scale the outcrops are built at, whose openings the slots fit).
   */
  plan(list: readonly Rabbit[], refuges: RefugeLookup, ground: BaseHeightSource, scale: number, base = scale * RENDER3D.ACTOR_SCALE): void {
    this.ground = ground;
    this.slotOf.clear();
    for (const c of this.cracks.values()) c.members.length = 0;
    for (const r of list) {
      if (r.state !== 'sheltered' && r.state !== 'banked' && r.state !== 'escaping') {
        this.arrived.delete(r.id);
        continue;
      }
      const ref = refuges.get(r.refugeId);
      if (!ref || ref.def.kind !== 'rock') continue;
      if (!this.arrived.has(r.id)) this.arrived.set(r.id, r.stateT);
      let c = this.cracks.get(ref.def.id);
      if (!c || c.def !== ref.def) {
        c = { def: ref.def, floor: 0, members: [], kinds: [], slots: [], held: 0, inside: 0 };
        this.cracks.set(ref.def.id, c);
      }
      c.members.push(r);
    }
    for (const c of this.cracks.values()) {
      if (c.members.length === 0) {
        this.cracks.delete(c.def.id);
        continue;
      }
      c.members.sort(this.byArrival);
      c.held = 0;
      c.inside = 0;
      for (const r of c.members) if (r.state !== 'escaping') c.held++;
      c.kinds.length = 0;
      for (const r of c.members) c.kinds.push(r.kind);
      planRockSlots(c.def, c.kinds, c.slots, scale, base);
      c.floor = crackFloor(c.def, this.footAt);
      for (let i = 0; i < c.members.length; i++) {
        const r = c.members[i];
        const s = c.slots[i];
        if (r && s) this.slotOf.set(r.id, s);
      }
    }
  }

  /** Each rock's sheltered and banked followers this frame, and how many were drawn inside its mouth (diagnostics). */
  facts(): ShelterFact[] {
    const out: ShelterFact[] = [];
    for (const c of this.cracks.values()) if (c.held > 0) out.push({ id: c.def.id, sheltered: c.held, drawnInShelter: c.inside });
    return out;
  }

  /** Place a follower sheltered, banked or escaping at rock `ref`; false when it has no slot this frame. */
  pose(c: StateCtx, o: Placement, ref: Refuge): boolean {
    if (!this.place(c, o, ref)) return false;
    const crack = this.cracks.get(ref.def.id);
    const sh = ref.def.kind === 'rock' ? ref.def.shelter : null;
    if (crack && sh && c.r.state !== 'escaping' && o.x >= sh.x0 && o.x < sh.x1 && o.z <= ROCK_OUTCROP_3D.FACE_Z) crack.inside++;
    return true;
  }

  private place(c: StateCtx, o: Placement, ref: Refuge): boolean {
    const { f, r, m, b, Sr, Sa, calm, dt } = c;
    const slot = this.slotOf.get(r.id);
    const crack = this.cracks.get(ref.def.id);
    if (!slot || !crack) return false;
    const S = ROCK_SHELTER_3D;
    const O = ROCK_OUTCROP_3D;
    const P = FOLLOWER_POSES_3D.shelter;
    const rm = f.flags.reducedMotion;
    const simTime = f.world.time;
    const crawlS = REFUGE_KINDS.rock.CRAWL_S;
    const e = (simTime - (this.arrived.get(r.id) ?? r.stateT)) / crawlS;
    const tz = O.FACE_Z + S.THRESHOLD;
    const sy = crack.floor + slot.rise;
    if (!m.hasFrom) {
      m.hasFrom = true;
      m.fromX = m.lastX;
      m.fromY = m.lastY;
      m.fromZ = m.lastZ;
    }
    o.sink = 1;
    if (e < S.CRAWL_END) {
      const turnIn = e < S.TURN_END;
      const u = turnIn ? smoothstep(0, S.TURN_END, e) : (e - S.TURN_END) / (S.CRAWL_END - S.TURN_END);
      if (turnIn) {
        const ty = this.footAt(slot.x);
        o.x = m.fromX + (slot.x - m.fromX) * u;
        o.z = m.fromZ + (tz - m.fromZ) * u;
        o.y = m.fromY + (ty - m.fromY) * u;
        o.yaw = HALF_PI * u;
      } else {
        const k = rm ? smoothstep(0, 1, u) : u;
        o.x = slot.x;
        o.z = tz + (slot.z - tz) * k;
        const depth = O.FACE_Z - o.z;
        const lift = slot.row === 3 ? slot.rise * smoothstep(0, S.LEDGE_DEPTH, depth) : crawlRise(depth);
        o.y = crack.floor + lift;
        o.yaw = HALF_PI;
        o.sq = S.CRAWL_SQ;
        o.ear = FOLLOWER_POSES_3D.scatter.ear * DEG;
      }
      // The gait carries on at the path's own speed (slower through the opening, and lower: `CRAWL_GAIT` of the
      // bound); reduced motion keeps the translate, not the bounce.
      const v = turnIn ? Math.hypot(slot.x - m.fromX, tz - m.fromZ) / (S.TURN_END * crawlS) : (tz - slot.z) / ((S.CRAWL_END - S.TURN_END) * crawlS);
      const hz = followerHz(b.cadence, v);
      m.phase += dt * 2 * Math.PI * hz;
      const gait = turnIn ? 1 : S.CRAWL_GAIT;
      o.stride = rm ? 0 : followerStride(v, hz, b.strideM, Sa) * calm;
      o.hop = rm ? 0 : gait * b.hop * Sa * Math.abs(Math.sin(m.phase)) * calm;
      return true;
    }
    o.x = slot.x;
    o.y = sy;
    o.z = slot.z;
    if (e < 1) {
      // Turn to face out and settle into the species pose.
      const u = smoothstep(S.CRAWL_END, 1, e);
      o.yaw = HALF_PI + (OUT_YAW() - HALF_PI) * u;
      o.sq = S.CRAWL_SQ + (1 - S.CRAWL_SQ) * u;
      o.fold = u;
      return true;
    }
    o.yaw = P.yaw;
    o.fold = 1;
    o.hop = rm ? 0 : S.IDLE_K * P.hop * Sr * Math.sin(2 * Math.PI * P.hopSinX * f.time + r.id) * calm;
    const period = 2 + 2 * h01(r.id, 17);
    o.ear = (f.time + h01(r.id, 19) * period) % period < P.ear2 ? P.ear3 * DEG : 0;
    if (r.state === 'sheltered') {
      // The one in-crack sign that heat reached the mouth: the shiver and ears back.
      const danger = refugeDanger(ref);
      if (danger > 0.5 && !rm) o.x += P.x2 * Sr * danger * Math.sin(f.time * P.xSinX * 2 * Math.PI + r.id * P.xSinX2);
      o.ear += P.ear4 * DEG * danger;
      return true;
    }
    o.fold = 0;
    if (r.state === 'banked') {
      // Heads lift, ears up; a small hop under the rock, no spin.
      const age = simTime - r.stateT - P.age;
      if (age > 0 && age < P.cheerS) {
        o.hop = rm ? 0 : Math.min(S.CHEER_MAX * Sr, P.cheerHop * Sr * Math.abs(Math.sin((age / P.cheerHopS) * Math.PI)) * calm);
        o.ear = P.ear5 * DEG;
      }
      return true;
    }
    // Escaping (until M9.99): ease deeper into the dark and fade over the last FADE_S.
    const tt = simTime - r.stateT;
    o.z = slot.z - S.DEEPER * smoothstep(0, FOLLOWER.ESCAPE_S, tt);
    o.shrink = Math.max(0, Math.min(1, (FOLLOWER.ESCAPE_S - tt) / S.FADE_S));
    o.hop = 0;
    return true;
  }
}
