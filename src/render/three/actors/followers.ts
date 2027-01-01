import { Euler, Matrix4, Quaternion, Vector3, type MeshLambertMaterial } from 'three';
import { ACTOR_ART } from '../../../config/look/actors/shared';
import type { Rabbit, RabbitState } from '../../../sim/followers';
import type { RefugeLookup } from '../../../sim/refugeRegistry';
import { mapSpecies, SPECIES_ORDER, type Species } from '../../../sim/species';
import { nearness3d } from '../../shared/view3d';
import { h01, type Frame } from '../frame';
import { smoothstep } from '../colorMath';
import { airborneShadow, type ActorLook } from '../look';
import { restShake, scaleShake } from '../species/followerShake';
import { FOLLOWER_MOTION } from '../species/motion';
import type { LimbPose } from '../species/types';
import { floorY } from '../terrain';
import type { CopyTint, FollowerDraw } from './followerDraw';
import { LeaverMotion, type LeaverPools } from './leaverMotion';
import { FollowerStates } from './followerStates';
import { ACTOR_C, type ActorParts, type FollowerMem, type Placement, type StateCtx } from './parts';
import type { Riders } from './riders';
import { FOLLOWER_STATES_3D, PARTS_3D } from '../../../config/look/actors/stage';
import { FOLLOWERS_VIEW_3D } from '../../../config/look/actors/motion';
import { RENDER3D } from '../../../config/look/camera';

/**
 * Every follower's frame (architecture §3.5): its state's placement (`FollowerStates`), riders and swoops (`Riders`),
 * then its transform and `LimbPose` pushed to its species' draw, with its ground shadow and stage. Owns the per-animal
 * render memory. The arithmetic and call order are the pre-M9 `ActorsView.updateRabbits` (render parity).
 */
export class FollowerMotion {
  /** Drawn followers this frame as [x, feetY, z, topY] quads (debug contrast probe). */
  readonly pts: number[] = [];
  /** Species of each `pts` quad (R5b backdrop and the perimeter probe). */
  readonly kinds: Species[] = [];
  /** Fire nearness of the most exposed drawn follower this frame (raw; the view smooths it). */
  nearRaw = 0;
  readonly states: FollowerStates;
  /** M9.99: saved animals walking off (an `escaping` animal is drawn only as one). */
  readonly leavers: LeaverMotion;
  private readonly mem = new Map<number, FollowerMem>();
  private readonly o: Placement = { x: 0, y: 0, z: 0, yaw: 0, hop: 0, sq: 1, ear: 0, shrink: 1, sink: 0, stride: 0, fold: 0, lean: 0, headPitch: 0, headYaw: 0, beak: 0, airK: 0, jumpK: 0.5, speed: 0, mode: 0, top: 0, wade: 0, shake: restShake(), plant: null, roll: 0, flap: 0 };
  private readonly m4 = new Matrix4();
  private readonly q = new Quaternion();
  private readonly e = new Euler();
  private readonly v = new Vector3();
  private readonly s = new Vector3();
  private readonly air = { scale: 1, alpha: 1 };
  private readonly opaque: CopyTint = { alpha: 1, soak: 0 };
  private ctx: StateCtx | null = null;
  /** The species pools as the leavers see them: made once, so no closure a frame. */
  private readonly pools: LeaverPools = {
    draw: (f, kind, id, m, Sa, o, tint, over) => this.draw(f, kind, id, m, Sa, o, tint, over),
    room: (kind) => this.species[kind].room,
  };

  constructor(
    private readonly species: Readonly<Record<Species, FollowerDraw>>,
    private readonly extras: readonly FollowerDraw[],
    private readonly parentMat: MeshLambertMaterial,
    private readonly looks: Readonly<Record<Species, ActorLook>>,
    private readonly parts: ActorParts,
    private readonly riders: Riders,
    private readonly limbPose: LimbPose,
  ) {
    this.states = new FollowerStates(parts, riders, mapSpecies(() => 0));
    this.leavers = new LeaverMotion(parts, { place: (x, y) => place(this.o, x, y), blend: (m, o, dt) => blendState(m, o, 'escaping', dt) });
  }

  reset(): void {
    this.mem.clear();
    this.states.bankedAt.clear();
    this.states.rock.reset();
    this.riders.reset();
    this.leavers.reset();
    this.nearRaw = 0;
    this.ctx = null;
  }

  private memFor(id: number, x: number, y: number): FollowerMem {
    let m = this.mem.get(id);
    if (!m) {
      m = { phase: h01(id, 3) * 6, lastX: x, lastY: y, lastZ: 0, lastYaw: 0, fromX: 0, fromY: 0, fromZ: 0, hasFrom: false, splashed: false, seen: true, air: 0, jump: 0.5, airVy: 0, landT: 9, gaitFast: false, gaitMode: Number.NaN, gaitWade: Number.NaN, group: '', blendT: 0, blendS: 0, from: POSE_CHANNELS.map(() => 0), last: POSE_CHANNELS.map(() => 0) };
      this.mem.set(id, m);
    }
    return m;
  }

  update(f: Frame, list: readonly Rabbit[], refuges: RefugeLookup, foxScale: number, dt: number, base: number = RENDER3D.ACTOR_SCALE): void {
    this.nearRaw = 0;
    const Sr = foxScale * FOLLOWERS_VIEW_3D.update.sr;
    const calm = f.flags.reducedMotion ? 0.5 : 1;
    const states = this.states;
    states.slotTotal.clear();
    states.slotCount.clear();
    for (const r of list) {
      if (r.state === 'sheltered' || r.state === 'banked' || r.state === 'escaping') states.slotTotal.set(r.refugeId, (states.slotTotal.get(r.refugeId) ?? 0) + 1);
    }
    states.rock.plan(list, refuges, f.world.terrain, foxScale / RENDER3D.ACTOR_SCALE, base);
    for (const k of SPECIES_ORDER) this.species[k].begin();
    for (const set of this.extras) set.begin();
    this.riders.begin();
    this.pts.length = 0;
    this.kinds.length = 0;
    for (const k of SPECIES_ORDER) states.lane[k] = 0;
    let rider = 0;
    for (const r of list) {
      const b = FOLLOWER_MOTION[r.kind];
      const Sa = Sr * b.scale;
      const x = r.prevX + (r.x - r.prevX) * f.alpha;
      const y = r.prevY + (r.y - r.prevY) * f.alpha;
      const m = this.memFor(r.id, x, y);
      const st = r.state;
      if (st === 'carried') {
        m.group = '';
        this.riders.drawRider(f, r, rider++);
        m.lastX = x;
        m.lastY = y;
        m.lastZ = PARTS_3D.FOX_Z;
        continue;
      }
      if (st === 'fetched') {
        m.group = '';
        this.riders.drawSwoop(f, r, m, Sa);
        continue;
      }
      if (st === 'escaping') {
        this.leavers.spawn(f, r, m, refuges, foxScale);
        continue;
      }
      const o = place(this.o, x, y);
      const c = this.ctxFor(f, r, m, Sr, Sa, calm, dt);
      if (st === 'scattered' || st === 'fled') {
        if (!states.scatter(c, o)) continue;
      } else if (st === 'sheltered' || st === 'banked') {
        if (!states.shelter(c, o, refuges)) continue;
      } else if (st === 'following' || st === 'committed') states.follow(c, o);
      else states.idle(c, o);
      blendState(m, o, st, dt);
      if (st !== 'scattered' && st !== 'fled') {
        m.lastX = o.x;
        m.lastY = o.y;
        m.lastZ = o.z;
        m.lastYaw = o.yaw;
      }
      if (o.x < f.c0 - 2 || o.x > f.c1 + 2 || o.shrink <= FOLLOWERS_VIEW_3D.update.n) continue;
      this.draw(f, r.kind, r.id, m, Sa, o, this.opaque);
    }
    // Leavers after the live followers, so a full species pool is never taken from a live one (criterion 24).
    this.leavers.update(f, Sr, calm, this.pools);
    for (const k of SPECIES_ORDER) this.species[k].end();
    for (const set of this.extras) set.end();
    this.parentMat.opacity = this.riders.parentFade;
    this.parentMat.visible = this.riders.parentFade > FOLLOWERS_VIEW_3D.update.visible;
  }

  /** The states' shared context, refilled per animal (no per-frame allocation). */
  private ctxFor(f: Frame, r: Rabbit, m: FollowerMem, Sr: number, Sa: number, calm: number, dt: number): StateCtx {
    const b = FOLLOWER_MOTION[r.kind];
    const c = (this.ctx ??= { f, r, m, b, Sr, Sa, calm, dt });
    c.f = f;
    c.r = r;
    c.m = m;
    c.b = b;
    c.Sr = Sr;
    c.Sa = Sa;
    c.calm = calm;
    c.dt = dt;
    return c;
  }

  /**
   * One placed animal: its transform and pose to its species' draw, then its probe quad, nearness, shadow and stage;
   * `tint` fades and wets a leaver's own copy; `over` draws a fading leaver past the cap (decision 55). False when its
   * species' pool is full.
   */
  private draw(f: Frame, kind: Species, id: number, m: FollowerMem, Sa: number, o: Placement, tint: CopyTint, over = false): boolean {
    const b = FOLLOWER_MOTION[kind];
    if (!b.squash) o.sq = 1;
    const kx = 1 / Math.sqrt(o.sq);
    const scale = Sa * o.shrink;
    // Yaw, then lean, then the roll about the body's own length (with no roll, the same turn as the plain yaw-lean).
    this.e.set(o.roll, o.yaw, o.lean, 'YZX');
    this.q.setFromEuler(this.e);
    this.v.set(o.x, o.y + o.hop - b.foldDrop * o.fold * scale, o.z);
    this.s.set(scale * kx, scale * o.sq, scale * kx);
    this.m4.compose(this.v, this.q, this.s);
    const lp = this.limbPose;
    lp.ear = o.ear;
    lp.phase = m.phase;
    lp.stride = o.stride;
    lp.air = o.airK;
    lp.jump = o.jumpK;
    lp.fold = o.fold;
    lp.t = f.time + id * FOLLOWERS_VIEW_3D.draw.t;
    lp.headPitch = o.headPitch;
    lp.headYaw = o.headYaw;
    lp.call = o.beak;
    lp.flap = o.flap;
    lp.speed = o.speed;
    lp.mode = o.mode;
    lp.top = o.top;
    lp.wade = o.wade;
    Object.assign(lp.shake, o.shake);
    lp.plant = o.plant;
    if (!this.species[kind].push(this.m4, lp, tint === this.opaque ? undefined : tint, over)) return false;
    const { x, y, z, hop } = o;
    this.pts.push(x, y, z, y + hop + b.top * scale);
    this.kinds.push(kind);
    if (f.frontX !== null) this.nearRaw = Math.max(this.nearRaw, nearness3d(x - f.frontX));
    // Shadow on the ground (not in the water).
    if (o.sink) return true;
    const { shadows } = this.parts;
    const gy = floorY(f.world.terrain, x, z);
    const air = airborneShadow(Math.max(0, y + hop - gy) / scale, this.air);
    const SH = ACTOR_ART.LOOK.shadow;
    const look = this.looks[kind];
    const len = look.spec.length * scale * air.scale;
    shadows.pushC(x, gy + FOLLOWERS_VIEW_3D.draw.pushCY, z, SH.w * len, SH.h * len, ACTOR_C.shadow, look.shadowA * air.alpha * tint.alpha, 0, 1, 0, 0);
    const ST = ACTOR_ART.LOOK.stage;
    const sw = Math.max(FOLLOWERS_VIEW_3D.draw.swMaxValues, look.spec.length * FOLLOWERS_VIEW_3D.draw.swMaxValues2) * scale;
    shadows.pushC(x, gy + FOLLOWERS_VIEW_3D.draw.pushCY2, z, ST.w * sw * 0.5, ST.h * sw * 0.5, ACTOR_C.shadow, ST.a * tint.alpha, 0, 1, 0, 0);
    return true;
  }
}

/** The limb channels a state change eases (criterion 29): the ones the skeleton is posed from. */
const POSE_CHANNELS = ['ear', 'stride', 'airK', 'jumpK', 'fold', 'headPitch', 'headYaw', 'beak', 'speed', 'mode', 'top', 'wade'] as const satisfies readonly (keyof Placement)[];

const STRIDE = POSE_CHANNELS.indexOf('stride');
const MODE = POSE_CHANNELS.indexOf('mode');
const TOP = POSE_CHANNELS.indexOf('top');

/** The pose a sim state draws: committed follows, fled scatters; idle (waiting to be recruited) has no blend. */
function poseGroup(st: RabbitState): keyof typeof FOLLOWER_STATES_3D.BLEND_S | null {
  switch (st) {
    case 'following':
    case 'committed':
      return 'following';
    case 'scattered':
    case 'fled':
      return 'scattered';
    case 'sheltered':
    case 'banked':
    case 'escaping':
      return st;
    default:
      return null;
  }
}

/**
 * Eases `o`'s limb channels from the pose the animal last drew when its state changes (M9.985 criterion 29, decision
 * 31), over the new state's `BLEND_S`, so no bone snaps; a steady state is untouched. From a carried or swooped
 * animal (a rider's pose) or a first frame there is nothing drawn to blend from.
 */
function blendState(m: FollowerMem, o: Placement, st: RabbitState, dt: number): void {
  const g = poseGroup(st);
  if (g && m.group && g !== m.group) {
    for (let i = 0; i < POSE_CHANNELS.length; i++) m.from[i] = m.last[i] ?? 0;
    m.blendT = 0;
    m.blendS = FOLLOWER_STATES_3D.BLEND_S[g];
  } else m.blendT += dt;
  m.group = g ?? '';
  const w = m.blendS > 0 ? smoothstep(0, 1, m.blendT / m.blendS) : 1;
  // The gait's shape (slow/fast and flat-out blends) means nothing standing still: it holds across a start or a stop.
  const moved = (m.from[STRIDE] ?? 0) > 0;
  for (let i = 0; i < POSE_CHANNELS.length; i++) {
    const k = POSE_CHANNELS[i] as (typeof POSE_CHANNELS)[number];
    if (w < 1) {
      const from = m.from[i] ?? 0;
      const shape = i === MODE || i === TOP;
      const a = shape && !moved ? o[k] : from;
      const b = shape && o.stride === 0 ? from : o[k];
      o[k] = a + (b - a) * w;
    }
    m.last[i] = o[k];
  }
}

/** Reset `o` to an animal standing at (x, y) on the gameplay plane, every pose channel at rest. */
function place(o: Placement, x: number, y: number): Placement {
  o.x = x;
  o.y = y;
  o.z = 0;
  o.yaw = 0;
  o.hop = 0;
  o.sq = 1;
  o.ear = 0;
  o.shrink = 1;
  o.sink = 0;
  o.stride = 0;
  o.fold = 0;
  o.lean = 0;
  o.headPitch = 0;
  o.headYaw = 0;
  o.beak = 0;
  o.airK = 0;
  o.jumpK = 0.5;
  o.speed = 0;
  o.mode = 0;
  o.top = 0;
  o.wade = 0;
  scaleShake(o.shake, 0);
  o.plant = null;
  o.roll = 0;
  o.flap = 0;
  return o;
}
