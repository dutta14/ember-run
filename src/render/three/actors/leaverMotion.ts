import { EXIT_3D } from '../../../config/look/actors/exit';
import { SHAKE_3D } from '../../../config/look/actors/shake';
import { PARTS_3D } from '../../../config/look/actors/stage';
import { DEG } from '../species/kit';
import { TERRAIN } from '../../../config/rules/world';
import type { Rabbit } from '../../../sim/followers';
import type { RefugeLookup } from '../../../sim/refugeRegistry';
import { SPECIES_ORDER, type Species } from '../../../sim/species';
import type { LeaverFact } from '../../diagnostics';
import { tierOfCaps, type Frame } from '../frame';
import { followerHz, followerStride } from '../species/gait';
import { gaitTop } from '../species/followerGait';
import { FOLLOWER_RIG } from '../species/followerRig';
import { scaleShake, shakeAt, shakeSeconds } from '../species/followerShake';
import { FOLLOWER_MOTION } from '../species/motion';
import { floorY, meander } from '../terrain';
import type { CopyTint } from './followerDraw';
import { stepGait } from './followerStates';
import { glance, pickGlance, puffs, spray } from './leaverFx';
import { createLeaver, groupLeavers, halting, leaverAlpha, leaverEnd, leaverFact, leaverPhase, leaverSoak, phaseAge, planLeaver, routeAt, walkStart, type ExitGround, type Leaver } from './leavers';
import type { ActorParts, FollowerMem, Placement } from './parts';

/** The followers' species pools as the leavers see them, after the live followers have drawn (criterion 24). */
export interface LeaverPools {
  /**
   * Draws one placed animal (`FollowerMotion.draw`); false when its species' pool is full. `over`: a fast-fading
   * leaver, drawn past the pool's cap for its fade (decision 55), so it never vanishes in one frame.
   */
  draw(f: Frame, kind: Species, id: number, m: FollowerMem, Sa: number, o: Placement, tint: CopyTint, over: boolean): boolean;
  /** Animals a plain draw of `kind` can still add this frame. */
  room(kind: Species): number;
}

/** The placement reset and the state blend (`FollowerMotion`'s), so a leaver eases out of its banked pose. */
export interface PlaceKit {
  place(x: number, y: number): Placement;
  blend(m: FollowerMem, o: Placement, dt: number): void;
}

/**
 * M9.99 (D17): every leaver's frame. A banked animal the sim marks `escaping` becomes a leaver on its first escaping
 * frame, from where it was drawn the frame before; it climbs out, shakes dry (stream rabbits and deer), walks off over the burnt ground and
 * fades, on the sim clock, and outlives the sim's removal. Capped per tier (the oldest fast-fade), drawn after the live
 * followers so they always win the species pools, and cleared on `reset` (P19).
 */
export class LeaverMotion {
  private readonly all = new Map<number, Leaver>();
  /** The same leavers, oldest first: the per-frame passes walk it by index (no iterator a frame, criterion 71). */
  private readonly list: Leaver[] = [];
  private readonly at = new Float64Array(3);
  private readonly tint: CopyTint = { alpha: 1, soak: 0 };
  private lastTime = Number.NaN;
  private ground: ExitGround | null = null;
  private reduced = false;

  constructor(
    private readonly parts: ActorParts,
    private readonly kit: PlaceKit,
  ) {}

  /** A leaver is drawing this animal (the sim's `escaping` entry draws nothing else). */
  has(id: number): boolean {
    return this.all.has(id);
  }

  get count(): number {
    return this.all.size;
  }

  /** Some leaver of refuge `refugeId` is still on stage (the inset lingers on it, design §1.9). */
  leaving(refugeId: number): boolean {
    for (let i = 0; i < this.list.length; i++) if (this.list[i]?.refugeId === refugeId) return true;
    return false;
  }

  reset(): void {
    this.all.clear();
    this.list.length = 0;
    this.lastTime = Number.NaN;
    this.ground = null;
  }

  /**
   * `r` is `escaping` and has no leaver yet: start one if it was drawn at its refuge on the previous frame (criterion 2;
   * an animal never drawn there, say past a fast-forward, never pops in).
   */
  spawn(f: Frame, r: Rabbit, m: FollowerMem, refuges: RefugeLookup, S: number): void {
    if (this.all.has(r.id) || (m.group !== 'sheltered' && m.group !== 'banked')) return;
    const ref = refuges.get(r.refugeId);
    if (!ref) return;
    let lane = 0;
    for (const l of this.list) if (l.refugeId === r.refugeId && l.t0 === r.stateT) lane++;
    const l = createLeaver(r.id, r.kind, ref.def.kind, r.refugeId, r.stateT, lane, m, m.lastX, m.lastY, m.lastZ, m.lastYaw);
    pickGlance(l, this.list);
    planLeaver(l, ref.def, this.groundOf(f, S), shakeSeconds(r.kind));
    this.all.set(r.id, l);
    this.list.push(l);
    groupLeavers(this.list, r.refugeId, f.world.time, S);
    this.capTo(f);
  }

  /** Place and draw every leaver (after the live followers). `Sr`: the followers' base render scale. */
  update(f: Frame, Sr: number, calm: number, pools: LeaverPools): void {
    const time = f.world.time;
    if (time < this.lastTime) {
      this.all.clear();
      this.list.length = 0;
    }
    const dt = Number.isNaN(this.lastTime) ? 0 : time - this.lastTime;
    this.lastTime = time;
    this.reduced = f.flags.reducedMotion;
    const low = tierOfCaps(f.caps) === 'low';
    this.capTo(f);
    this.fitPools(time, pools);
    const t = f.world.terrain;
    const { water } = this.parts;
    for (let i = 0; i < this.list.length; i++) {
      const l = this.list[i];
      if (!l) continue;
      const age = time - l.t0;
      if (age >= leaverEnd(l)) {
        this.all.delete(l.id);
        this.list.splice(i--, 1);
        continue;
      }
      const settle = routeAt(l, age, this.at);
      const x = this.at[0] ?? 0;
      const z = this.at[1] ?? 0;
      const ground = floorY(t, x, z);
      // Reduced motion during the shake makes it a still pause for good (criterion 42: never a late shake); on before the
      // shake starts, the pause is still from its first frame (criterion 41), with no rolls to ease out.
      if (this.reduced && age >= l.climbEnd && age < l.shakeEnd && !l.still) {
        if (l.age < l.climbEnd) l.shakeK = 0;
        l.still = true;
      }
      const phase = leaverPhase(l, age, this.reduced);
      // Criterion 14: never into fire; a burning column under the walk starts the fade at once.
      if ((phase === 'walkOff' || phase === 'fade') && Number.isNaN(l.fastAt) && f.world.fire.isBurning(Math.floor(x - meander(z)))) l.fastAt = age;
      const b = FOLLOWER_MOTION[l.kind];
      const Sa = Sr * b.scale;
      const m = l.mem;
      const o = this.kit.place(x, ground + (l.y0 - ground) * (1 - settle));
      o.z = z;
      o.yaw = this.at[2] ?? 0;
      // Feet plant once it stands on the bank (the climb swims and scrambles; its feet latch afresh where they land).
      if (phase === 'climbOut') l.plant.on.fill(0);
      o.plant = phase === 'climbOut' ? null : l.plant;
      // A paused frame (no sim time) keeps the last pace, so the pose holds still rather than dropping to a stand.
      const v = dt > 0 ? Math.hypot(x - l.x, z - l.z) / dt : l.v;
      l.v = v;
      l.plant.odo += v * dt;
      const moving = v > 0;
      const wet = water.inStream(x);
      o.sink = wet && phase === 'climbOut' ? 1 : 0;
      const g = FOLLOWER_RIG[l.kind]?.gait;
      if (g) {
        stepGait(m, Sa, dt, o, g, v, wet ? Math.min(1, TERRAIN.WATER_DEPTH / (b.top * Sa)) : 0, moving);
        // A halting deer keeps its walking stance (the cycle slows to a stop): easing the pose to a stand would drag its planted feet.
        if (phase !== 'climbOut' && halting(l, age - walkStart(l))) {
          o.speed = l.walkV / Sa;
          o.stride = followerStride(l.walkV, 1, undefined, Sa);
          o.top = gaitTop(g, l.walkV);
        }
      } else {
        // A bird (the owlet) bobs along on its hop, like its scatter.
        const hz = followerHz(b.cadence, v);
        if (moving) m.phase += dt * 2 * Math.PI * hz;
        o.hop = b.hop * Sa * Math.abs(Math.sin(m.phase)) * calm;
        o.stride = moving ? followerStride(v, hz, b.strideM, Sa) * calm : 0;
      }
      this.kit.blend(m, o, dt);
      if (!g && phase !== 'climbOut') {
        // Design §1.6: an owlet waddles off, rolling side to side with each hop, its wing stubs out.
        const W = EXIT_3D.owlet;
        o.roll = this.reduced ? 0 : W.ROLL * DEG * Math.sin(m.phase) * calm;
        o.flap = W.STUB * DEG;
      }
      if (phase === 'walkOff' || phase === 'fade') glance(l, age - walkStart(l), this.reduced, f.world.fox.x, PARTS_3D.FOX_Z, o);
      if (l.shakeS > 0 && (phase === 'shake' || phase === 'pause')) {
        l.shakeK = l.still ? Math.max(0, l.shakeK - dt / SHAKE_3D.BLEND_S) : 1;
        if (l.shakeK > 0) scaleShake(shakeAt(l.kind, phaseAge(l, age, phase), o.shake), l.shakeK);
        // Droplets only in a real shake (none in the still pause, criterion 41).
        const d = l.kind === 'deer' ? SHAKE_3D.drops.deer : SHAKE_3D.drops.rabbit;
        if (phase === 'shake' && dt > 0) l.drops = spray(this.parts.fxs, d, phaseAge(l, age, phase), l.drops, l.id, o.x, o.y + b.top * Sa * 0.5, o.z, o.yaw, b.top * Sa, this.ground?.S ?? Sr);
      }
      m.lastX = l.x = o.x;
      m.lastY = l.y = o.y;
      m.lastZ = l.z = o.z;
      m.lastYaw = o.yaw;
      l.age = age;
      l.ground = ground;
      if (o.x < f.c0 - 2 || o.x > f.c1 + 2) continue;
      this.tint.alpha = leaverAlpha(l, age);
      this.tint.soak = leaverSoak(l, age);
      l.soak = this.tint.soak;
      // Criterion 24: live followers come first (`fitPools` has already faded the oldest a full pool can't hold). A
      // fading leaver draws past the cap; should a plain draw still miss, it fades from here rather than popping.
      if (!pools.draw(f, l.kind, l.id, m, Sa, o, this.tint, !Number.isNaN(l.fastAt))) {
        l.fastAt = age;
        pools.draw(f, l.kind, l.id, m, Sa, o, this.tint, true);
      }
      if (o.plant) puffs(this.parts.fxs, l, o.plant.on, age, o.x, ground, o.z, this.ground?.S ?? Sr, dt > 0 && !low && !this.reduced && (phase === 'walkOff' || phase === 'fade'));
    }
  }

  /** Every leaver's facts (`diagnostics({ leavers: true })`). */
  facts(): LeaverFact[] {
    const g = this.ground;
    if (!g) return [];
    return this.list.map((l) => leaverFact(l, g, this.reduced));
  }

  /** The tier's cap: past it, the oldest leavers not yet fading start a fast fade (criteria 23, 28). */
  private capTo(f: Frame): void {
    const cap = EXIT_3D.CAP[tierOfCaps(f.caps)];
    let live = 0;
    for (const l of this.list) if (Number.isNaN(l.fastAt)) live++;
    for (const l of this.list) {
      if (live <= cap) break;
      if (!Number.isNaN(l.fastAt)) continue;
      l.fastAt = Math.max(0, f.world.time - l.t0);
      live--;
    }
  }

  /**
   * Criterion 24: where a species' pool has less room than it has unfaded leavers, the oldest of them start a fast fade
   * (drawn past the cap while they fade), so the youngest keep their copies. Off-screen leavers count too, so the room
   * always holds every plain draw.
   */
  private fitPools(time: number, pools: LeaverPools): void {
    for (const k of SPECIES_ORDER) {
      let live = 0;
      for (const l of this.list) if (l.kind === k && Number.isNaN(l.fastAt)) live++;
      let over = live - pools.room(k);
      for (let i = 0; over > 0 && i < this.list.length; i++) {
        const l = this.list[i];
        if (!l || l.kind !== k || !Number.isNaN(l.fastAt)) continue;
        l.fastAt = Math.max(0, time - l.t0);
        over--;
      }
    }
  }

  private groundOf(f: Frame, S: number): ExitGround {
    const g = this.ground;
    if (g && g.terrain === f.world.terrain && g.fire === f.world.fire && g.S === S) return g;
    return (this.ground = { terrain: f.world.terrain, fire: f.world.fire, S });
  }
}
