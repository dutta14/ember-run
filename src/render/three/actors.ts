import { type Bone, type BufferGeometry, Color, Euler, Group, Matrix4, Object3D, Quaternion, Vector3, Vector4, type Material, type MeshLambertMaterial } from 'three';
import type { Drift } from '../../sim/embers';
import type { Rabbit } from '../../sim/followers';
import { SPECIES, SPECIES_ORDER, mapSpecies, type Species } from '../../sim/species';
import type { RefugeLookup } from '../../sim/refugeRegistry';
import { refugeDanger } from '../../sim/refuges';
import { FIXED } from '../shared/palette';
import { nearness3d, springStep, tailDroop, type FoxPose, type SpringState } from '../shared/view3d';
import { Batch } from './batch';
import { h01, type Frame } from './frame';
import { ActorFx, MAX_FX } from './actorsFx';
import { LegacyHalo } from './actorsHalo';
import { ActorWater } from './actorsWater';
import { smooth01 } from './colorMath';
import type { ActorUniforms, FogUniforms } from './materials';
// ── M4.5 A1: actor look ──
import { airborneShadow, applyMood, createActorLook, DEFAULT_LOOK_SPEC, type ActorLook } from './look';
import { viewOf } from './refugeKinds';
import { floorOffset, floorY, meander } from './terrain';
import { ACTOR_ART } from '../../config/art/actors';
import { FOLLOWER, OWLET } from '../../config/animals';
import { SIM } from '../../config/engine';
import { TERRAIN } from '../../config/world';
import { DEG, lin } from './species/kit';
import { airKey, followerHz, followerStride, foxGait, foxGaitHz, foxLegTarget, landDrop, landEnvelope, landSquash, ramp01, stepAir, wadePitch, type AirState, type GaitFrame, type LegAngles, type PawPath } from './species/gait';
import { buildFoxRig, fox, FOX_BONE, FOX_LEGS, FOX_TAIL_N, type FoxRig } from './species/fox';
import { ACTOR_BUILDERS, CALL_OPEN_S, callPose, lookYaw, restPose, RIDE_SEATS, RIDE_STEADY, SpeciesInstances, swoopPose, type CallPose, type LimbPose } from './species';

const MAX_RABBITS = 48;
/** M4.9 airborne pose tuning, and the hardest landing's squash (normalises the follower touchdown dip). */
const AIR = ACTOR_ART.MOTION.air;
const LAND_MAX = ACTOR_ART.MOTION.land.base + ACTOR_ART.MOTION.land.perImpact;
/** Smoothing of the rabbits' fire nearness (s), like RENDER.NEARNESS_TAU, so the halo never pops. */
const RABBIT_NEAR_TAU = 0.5;
const HOP_IN_S = 0.45;
const CHEER_S = 2.4;
const SCATTER_S = 1.1;
/** Owlet call arcs (design spec §2): every 1.2 s, two arcs 150 ms apart, 0.9 s each. */
const CALL_EVERY_S = 1.2;
const ARC_S = 0.9;
const FOX_Z = 0.15;

const C = {
  splash: lin(0xdff6f8),
  streak: lin(0xfff3d6),
  shadow: lin(ACTOR_ART.LOOK.shadow.col),
  backdrop: lin(ACTOR_ART.LOOK.backdrop.col),
  sweep: lin(FIXED.sweep),
};
/** M4.5 A1/A2: the fox's look row lives on its builder (species/fox.ts). */
const FOX_LOOK = fox.look ?? DEFAULT_LOOK_SPEC;

/** Per-rabbit render memory (hop phase, last drawn position, hop-in start). */
interface RabbitMem extends AirState {
  phase: number;
  lastX: number;
  lastY: number;
  lastZ: number;
  fromX: number;
  fromY: number;
  fromZ: number;
  hasFrom: boolean;
  splashed: boolean;
  seen: boolean;
}

export interface ActorInput {
  pose: FoxPose;
  foxVisible: boolean;
  /** Remaining life of the carried ember, or −1. */
  carried: number;
  /** Render scale for the fox (actor scale × wide boost). */
  scale: number;
}

/**
 * Fox (hierarchical low-poly rig with spring tail), rabbits (instanced per part),
 * blob shadows, ember/drift glows and small one-shot effects.
 */
export class ActorsView {
  readonly group = new Group();
  readonly foxRoot = new Group();
  readonly uniforms: ActorUniforms = { uRim: { value: 0 }, uLift: { value: 0 }, uSoak: { value: 0 }, uEmber: { value: new Vector4() }, uEmberCol: { value: new Color() } };
  readonly rabbitUniforms: ActorUniforms = { uRim: { value: 0 }, uLift: { value: 0 }, uSoak: { value: 0 }, uEmber: { value: new Vector4() }, uEmberCol: { value: new Color() } };
  readonly glows: Batch;
  readonly shadows: Batch;
  readonly rings: Batch;
  /** World-space feet and ear tip of the fox (for the foxPx measurement). */
  readonly foxFeet = new Vector3();
  readonly foxTop = new Vector3();
  /** Drawn rabbits this frame as [x, feetY, z, topY] quads (debug contrast probe). */
  readonly rabbitPts: number[] = [];
  /** Species of each `rabbitPts` quad (R5b backdrop and the perimeter probe). */
  readonly rabbitKinds: Species[] = [];

  /** LegacyHalo: only built while `?halo=1` (null otherwise); see actorsHalo.ts. */
  readonly halo: LegacyHalo | null;
  // ── M4.5 A1: one ActorLook per family (look/), replacing the per-actor line materials ──
  /** M4.5 A1: sensed background luminance per actor key (ContrastSensor), set by the renderer; null → fallback curve. */
  sensedBgL: ReadonlyMap<string, number> | null = null;
  readonly foxLook: ActorLook;
  readonly looks: Readonly<Record<Species, ActorLook>>;
  private readonly parentLook: ActorLook;
  /** R5b local backdrops: one soft dark camera-facing sprite per exposed actor (+1 draw, 0 in calm). */
  readonly backdrops: Batch;
  private readonly geos: BufferGeometry[] = [];
  // ── M4.5 A2: the fox is one skinned mesh per layer over the species/fox.ts skeleton ──
  private readonly bodyG = new Group();
  private readonly foxRig: FoxRig;
  private readonly tailSprings: SpringState[] = [];
  private readonly earSprings: SpringState[] = [{ value: 0, vel: 0 }, { value: 0, vel: 0 }];
  private readonly paw: PawPath = { x: 0, lift: 0, swing: 0, stance: true };
  private readonly legA: LegAngles = { a: 0, k: 0 };
  private readonly snout = new Object3D();
  private foxStillT = 0;
  private lastVx = 0;
  /** M4.5 A2 (A8 swim / soak): waterline clip, wake V and per-species soak (actorsWater.ts). */
  private readonly water: ActorWater;
  private foxSoak = 0;
  /** Ember, drift and one-shot glow/ring effects (actorsFx.ts). */
  private readonly fxs: ActorFx;
  /** M4 T1: one instanced set per species, from the ACTOR_BUILDERS table. */
  readonly species: Record<Species, SpeciesInstances>;
  /** The decorative parent owl has no line or halo; it fades in and out (dithered), never shrinks. */
  private readonly parents: Readonly<Record<Species, SpeciesInstances | null>>;
  private readonly parentMat: MeshLambertMaterial;
  private readonly foxMat: MeshLambertMaterial;
  private parentFade = 0;
  private readonly extras: readonly SpeciesInstances[];
  private readonly limbPose: LimbPose = restPose();
  private readonly call: CallPose = { stretch: 1, lean: 0, headPitch: 0, call: 0 };
  private readonly seat = new Vector3();
  private readonly laneIdx: Record<Species, number> = mapSpecies(() => 0);
  private readonly mem = new Map<number, RabbitMem>();
  private readonly bankedAt = new Map<number, number>();
  private readonly slotTotal = new Map<number, number>();
  private readonly slotCount = new Map<number, number>();

  private time = 0;
  /** Smoothed fire nearness of the most exposed drawn rabbit (drives the rabbit line and halo). */
  private rabbitN = 0;
  private rabbitNRaw = 0;
  private gait = 0;
  private foxRun = 0;
  /** M4.9 airborne blend 0..1 (linear ramp; eased on use) and smoothed jump phase. */
  private wadeK = 0;
  private readonly foxAir: AirState = { air: 0, jump: 0.5, airVy: 0, landT: 9 };
  private readonly gaitFrame: GaitFrame = { moving: false, u: 0, duty: 0, travel: 0, bob: 0, crouch: 0, hipH: 0, gaitPitch: 0, pitch: 0, flex: 0, calm: 1, air: 0, jump: 0.5 };
  private yawK = 0;
  private wasGrounded = true;
  private squashT = 9;
  private stretchT = 9;
  private dripClock = 0;

  // Scratch (no per-frame allocations).
  private readonly m4 = new Matrix4();
  private readonly q = new Quaternion();
  private readonly e = new Euler();
  private readonly v = new Vector3();
  private readonly s = new Vector3();
  private readonly air = { scale: 1, alpha: 1 };

  constructor(fog: FogUniforms, time: { value: number }, haloOn = false) {
    // ── LegacyHalo (delete with actorsHalo.ts) ──
    this.halo = haloOn ? new LegacyHalo() : null;
    const halo = this.halo;
    this.foxLook = createActorLook(fog, FOX_LOOK, this.uniforms, 'fox');
    this.foxMat = this.foxLook.lit;
    // One program for every follower family ('animal' key); each family keeps its own uniforms.
    // Each builder's look row carries its own body lift (art review §3.3).
    this.looks = mapSpecies((k) => createActorLook(fog, ACTOR_BUILDERS[k].look ?? DEFAULT_LOOK_SPEC, this.rabbitUniforms, 'animal'));
    const parentSpec = SPECIES_ORDER.map((k) => ACTOR_BUILDERS[k].parent?.look).find((l) => l !== undefined) ?? DEFAULT_LOOK_SPEC;
    this.parentLook = createActorLook(fog, parentSpec, this.rabbitUniforms, 'parent', false);

    // M4.5 A2: one skinned mesh per layer (lit, contour, legacy halo) sharing the fox skeleton (spec §3.5).
    const hullMats: Material[] = [];
    if (this.foxLook.contour) hullMats.push(this.foxLook.contour);
    if (halo) hullMats.push(halo.fox);
    this.foxRoot.add(this.bodyG);
    this.foxRig = buildFoxRig(this.bodyG, this.foxMat, hullMats);
    this.geos.push(...this.foxRig.geos);
    this.snout.position.set(0.205, -0.012, 0);
    this.bone(FOX_BONE.head).add(this.snout);
    for (let i = 0; i < FOX_TAIL_N; i++) this.tailSprings.push({ value: 0, vel: 0 });
    this.group.add(this.foxRoot);

    // Carried animals ride in their species' own instanced set (no extra draws), with its line and halo.
    this.species = mapSpecies((k) => {
      const look = this.looks[k];
      const mats = { lit: look.lit, outline: look.contour, halo: halo?.animal ?? null };
      return new SpeciesInstances(ACTOR_BUILDERS[k], mats, MAX_RABBITS + (SPECIES[k].carried ? RIDE_SEATS.length : 0));
    });
    this.parentMat = this.parentLook.lit;
    this.parentMat.alphaHash = true;
    this.parents = mapSpecies((k) => {
      const parent = ACTOR_BUILDERS[k].parent;
      return parent ? new SpeciesInstances(parent, { lit: this.parentMat, outline: null, halo: null }, 4) : null;
    });
    this.extras = SPECIES_ORDER.map((k) => this.parents[k]).filter((s): s is SpeciesInstances => s !== null);
    for (const set of [...SPECIES_ORDER.map((k) => this.species[k]), ...this.extras]) for (const m of set.meshes) this.group.add(m);

    this.glows = new Batch({ cap: 160, facing: 'sph', shape: 'soft', additive: true, fog, time, renderOrder: 30 });
    this.shadows = new Batch({ cap: 2 * (MAX_RABBITS + 4), facing: 'flat', shape: 'soft', additive: false, fog, time, renderOrder: 1 });
    this.rings = new Batch({ cap: MAX_FX, facing: 'flat', shape: 'ring', additive: true, fog, time, renderOrder: 29 });
    this.backdrops = new Batch({ cap: MAX_RABBITS + 4, facing: 'sph', shape: 'soft', additive: false, fog, time, renderOrder: 2 });
    this.group.add(this.glows.mesh, this.shadows.mesh, this.rings.mesh, this.backdrops.mesh);
    this.fxs = new ActorFx(this.glows, this.rings);
    this.water = new ActorWater(MAX_RABBITS + 1, this.fxs);
    this.water.clipMaterials([this.foxMat, this.foxLook.contour, halo?.fox ?? null, halo?.animal ?? null, ...SPECIES_ORDER.flatMap((k) => [this.looks[k].lit, this.looks[k].contour])]);
    this.group.add(this.water.mesh);
  }

  reset(): void {
    this.mem.clear();
    this.bankedAt.clear();
    this.fxs.clear();
    for (const s of [...this.tailSprings, ...this.earSprings]) {
      s.value = 0;
      s.vel = 0;
    }
    this.yawK = 0;
  }

  private bone(i: number): Bone {
    const b = this.foxRig.bones[i];
    if (!b) throw new Error(`fox bone ${i}`);
    return b;
  }

  recruitRing(x: number, y: number): void {
    this.fxs.add('ring', x, y + 0.05, 0.3, 0.35);
  }

  dropRing(x: number, y: number): void {
    this.fxs.add('drop', x, y + 0.05, FOX_Z, 0.3);
  }

  refugeBanked(id: number): void {
    this.bankedAt.set(id, this.time);
  }

  update(f: Frame, input: ActorInput, rabbits: readonly Rabbit[], refuges: RefugeLookup, drifts: readonly Drift[]): void {
    this.time = f.time;
    const dt = f.dt;
    this.halo?.setFox(f.n, f.weather.smoke);
    this.glows.begin();
    this.shadows.begin();
    this.rings.begin();
    this.backdrops.begin();
    this.water.begin(f.world.terrain, f.world.fox.x);
    this.updateFox(f, input, dt);
    this.updateRabbits(f, rabbits, refuges, input.scale, dt);
    this.water.end(dt);
    // Rabbits can be in the fire while the fox is far ahead (a failing refuge): their line and halo follow the
    // nearest drawn rabbit's own fire gap (smoothed like f.n), never less than the fox's.
    this.rabbitN += (Math.max(f.n, this.rabbitNRaw) - this.rabbitN) * (1 - Math.exp(-dt / RABBIT_NEAR_TAU));
    if (f.title) this.rabbitN = 0;
    this.halo?.setAnimals(this.rabbitN, f.weather.smoke);
    // M4.5 A1: the look follows the same smoothed nearness and smoke as the world grade (spec §2.2).
    const s = f.title ? 0 : f.weather.smoke;
    const bg = f.title ? null : this.sensedBgL;
    applyMood(this.foxLook, { n: f.n, s, soak: this.uniforms.uSoak.value, bgL: bg?.get(this.foxLook.key) ?? null, dt });
    this.foxLook.uniforms.uErFeet.value.set(this.foxFeet.y, this.foxRoot.scale.x);
    for (const k of SPECIES_ORDER) applyMood(this.looks[k], { n: this.rabbitN, s, soak: this.water.soakBy[k], bgL: bg?.get(k) ?? null, dt });
    applyMood(this.parentLook, { n: this.rabbitN, s, soak: 0, bgL: null, dt });
    this.pushBackdrops();
    this.fxs.drifts(f, drifts, input.scale, this.time);
    this.fxs.update(dt);
    this.glows.end();
    this.shadows.end();
    this.rings.end();
    this.backdrops.end();
  }

  /** Debug perimeter probe: the fox root and every follower family's instanced meshes (not the parent owls). */
  probeTargets(): { fox: Object3D; followers: Object3D[] } {
    return { fox: this.foxRoot, followers: SPECIES_ORDER.flatMap((k) => this.species[k].meshes) };
  }

  /** R5b: a soft dark sprite 0.6 m behind each exposed actor, only while its family's backdrop is fading in. */
  private pushBackdrops(): void {
    const B = ACTOR_ART.LOOK.backdrop;
    const fa = this.foxLook.backdropA;
    if (fa > 0 && this.foxRoot.visible) {
      const d = B.size * Math.hypot(this.foxTop.y - this.foxFeet.y, FOX_LOOK.length * this.foxRoot.scale.x);
      this.backdrops.pushC(this.foxFeet.x, (this.foxFeet.y + this.foxTop.y) / 2, this.foxFeet.z - B.push, d, d, C.backdrop, fa, 0, 1, 0, 0);
    }
    const p = this.rabbitPts;
    for (let i = 0; i + 3 < p.length; i += 4) {
      const kind = this.rabbitKinds[i / 4];
      const look = kind ? this.looks[kind] : undefined;
      if (!look || look.backdropA <= 0) continue;
      const y0 = p[i + 1] ?? 0;
      const y1 = p[i + 3] ?? 0;
      const d = B.size * 1.5 * (y1 - y0);
      this.backdrops.pushC(p[i] ?? 0, (y0 + y1) / 2, (p[i + 2] ?? 0) - B.push, d, d, C.backdrop, look.backdropA, 0, 1, 0, 0);
    }
  }

  // ───────────────────────────── fox ─────────────────────────────

  private updateFox(f: Frame, input: ActorInput, dt: number): void {
    const p = input.pose;
    const S = input.scale;
    const root = this.foxRoot;
    root.visible = input.foxVisible;
    this.uniforms.uEmber.value.w = 0;
    if (!input.foxVisible) return;
    const calm = f.flags.reducedMotion ? 0.5 : 1;
    const speed = Math.abs(p.vx);
    const moving = speed > 0.2;
    this.foxRun = Math.min(1, speed / 4);
    // M4 design spec §2: a heavier gait per carried animal (k ≤ 2), mirroring the sim's speed and jump loss.
    const load = Math.min(RIDE_SEATS.length, f.world.followers.carried.length);
    // M4.9: cadence from the actual ground speed, capped so the stride lengthens at a gallop (no foot slide).
    const hz = foxGaitHz(p.vx) / (1 + 0.08 * load);
    // Owner bug (M4.9): the gait clock holds in the air, so the stride resumes cleanly on landing.
    if (p.grounded) this.gait += dt * 2 * Math.PI * hz;
    const foxAirK = stepAir(this.foxAir, !p.grounded, p.vy, dt);
    const ph = this.gait;

    // Facing: a real 3D turn through the camera side (160 ms).
    this.yawK = ramp01(this.yawK, p.facing < 0, dt / 0.16);
    const yk = 0.5 - 0.5 * Math.cos(this.yawK * Math.PI);
    root.rotation.set(0, -Math.PI * yk, 0);
    root.position.set(p.x, p.y, FOX_Z);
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
    const B = this.bodyG;
    const facingSign = p.facing < 0 ? -1 : 1;
    let pitch: number;
    if (p.grounded) pitch = Math.atan(p.slope * facingSign) * 0.8;
    else pitch = Math.max(-20 * DEG, Math.min(20 * DEG, Math.atan2(p.vy, Math.max(0.5, speed)) * 0.4));
    // Gate P1-2: at a stream bank the slope-follow pitch is clamped (eased), so the exit reads as a step, not a sit-up.
    this.wadeK = ramp01(this.wadeK, this.water.nearStream(p.x, ACTOR_ART.MOTION.wade.margin), dt / ACTOR_ART.MOTION.wade.easeS);
    pitch = wadePitch(pitch, this.wadeK);
    // ── M4.5 A2 (spec §3.4, §5.1): rotary gallop with spine flex, planted paws, head stabilisation, spring ears/tail ──
    const G = this.gaitFrame;
    G.moving = moving;
    G.calm = calm;
    foxGait(G, FOX_LEGS, speed, S, hz, ph / (2 * Math.PI), load, p.grounded, this.foxRun);
    if (p.grounded && !moving) {
      // Breathing: a 0.6% chest scale at 0.3 Hz.
      sy *= 1 + 0.006 * Math.sin(this.time * 2 * Math.PI * 0.3) * calm;
      this.foxStillT += dt;
    } else this.foxStillT = 0;
    pitch += G.gaitPitch;
    B.position.set(0, G.hipH, 0);
    B.rotation.set(0, 0, pitch);
    B.scale.set(sx, sy, 1 / Math.sqrt(Math.max(0.5, sx * sy)));
    const hind = this.bone(FOX_BONE.hind);
    hind.rotation.set(0, 0, G.flex);
    // Head stabilisation: counter 70% of the gait pitch and spine flex and most of the bob, so the eyes travel level.
    // Idle look-back toward the fire every ~6 s once still for 1.5 s (yaw 35° over 400 ms, hold 600, back 500).
    const head = this.bone(FOX_BONE.head);
    const lookT = this.foxStillT > 1.5 && !f.flags.reducedMotion ? (this.foxStillT - 1.5) % 6 : 9;
    const look = lookT < 0.4 ? smooth01(lookT / 0.4) : lookT < 1 ? 1 : lookT < 1.5 ? 1 - smooth01((lookT - 1) / 0.5) : 0;
    head.rotation.set(0, -35 * DEG * look, -(pitch - G.gaitPitch) * 0.6 - G.gaitPitch * 0.7 - G.flex * 0.3 - 3 * DEG * load);
    head.position.y = 0.13 - G.bob * 0.6;

    // Legs: two-bone IK onto planted paws in stance (no slide, no float), a lifted swing; airborne reach and tuck.
    G.pitch = pitch;
    G.air = foxAirK;
    G.jump = this.foxAir.jump;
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
      let target = droop * (i < 3 ? 1 : 0.4) + (i === 0 ? 10 * DEG : 0) + (i >= FOX_TAIL_N - 3 ? 2.7 * DEG * this.foxRun : 0);
      if (moving && p.grounded) target += 4 * DEG * Math.sin(ph - 0.55 * i) * calm;
      else if (!moving) target += 8 * DEG * Math.sin(this.time * 2 * Math.PI * 0.3 - i * 0.45) * (i === 0 ? 1 : 0.35) * calm;
      if (i < 3) target += 5 * DEG * brake - Math.max(-0.12, Math.min(0.12, p.vy * 0.03));
      const s = this.tailSprings[i] as SpringState;
      const val = reduced ? (s.value = target) : springStep(s, target, k, 0.85, dt);
      this.bone(FOX_BONE.tail + i).rotation.set(0, 0.12 * val, -val);
    }

    // Ears: springs on the head's bob, flat back 25° near the fire (n > 0.6), an idle flick every 3–7 s.
    for (let j = 0; j < 2; j++) {
      const back = f.n > 0.6 ? -25 * DEG * Math.min(1, (f.n - 0.6) / 0.2) : 0;
      const period = 3 + 4 * h01(j, Math.floor(this.time / 7) + 11);
      const flick = !moving && (this.time + j * 1.7) % period < 0.14 ? -0.35 : 0;
      const target = back + flick - 6 * DEG * Math.max(-1, Math.min(1, G.bob * 60)) * calm;
      const s = this.earSprings[j] as SpringState;
      const val = reduced ? (s.value = target) : springStep(s, target, 300, 0.6, dt);
      this.bone(j === 0 ? FOX_BONE.earN : FOX_BONE.earF).rotation.set((j === 0 ? 1 : -1) * 0.12, 0, val);
    }

    // Feet / ear tip for the on-screen size check.
    this.foxFeet.set(p.x, p.y, FOX_Z);
    this.foxTop.set(p.x, p.y + 0.77 * S, FOX_Z);

    // Soak: albedo dims and a cool fresnel, easing back over the last second.
    // A8: the full soak (albedo ×0.72, cool sheen) only while in the water, a light damp after leaving it.
    this.foxSoak += ((p.inWater ? 1 : Math.min(0.3, p.soakT)) - this.foxSoak) * Math.min(1, dt * 6);
    this.uniforms.uSoak.value = this.foxSoak;
    if (p.inWater && this.water.span.on) this.water.pushWake(f, this.time, p.x + facingSign * 0.55 * S, FOX_Z, facingSign, 0.6 * S, speed, dt);
    if (p.soakT > 0 && !f.flags.reducedMotion) {
      this.dripClock += dt;
      if (this.dripClock > 1 / 3) {
        this.dripClock = 0;
        this.fxs.add('droplet', p.x + (h01(Math.floor(this.time * 10), 3) - 0.5) * 0.6 * S, p.y + 0.45 * S, FOX_Z + 0.1, 0.5, 0, 0);
      }
    }

    // R4 contact shadow: shrinks and fades with height above the ground (spec §2.3).
    const gy = f.world.terrain.heightAt(p.x);
    const air = airborneShadow(Math.max(0, p.y - gy) / S, this.air);
    const SH = ACTOR_ART.LOOK.shadow;
    const len = FOX_LOOK.length * S * air.scale;
    this.shadows.pushC(p.x, gy + 0.04, FOX_Z, SH.w * len, SH.h * len, C.shadow, this.foxLook.shadowA * air.alpha, 0, 1, 0, 0);
    // M4.5 A1 fix: contact-zone stage, a wide feathered ellipse darkening the ground ≈ 15% under the actor (art review §3.1).
    const ST = ACTOR_ART.LOOK.stage;
    this.shadows.pushC(p.x, gy + 0.035, FOX_Z, ST.w * S, ST.h * S, C.shadow, ST.a, 0, 1, 0, 0);

    // Dash streaks.
    if (p.dashing && !f.flags.reducedMotion) {
      for (let i = 0; i < 5; i++) {
        const len = (0.6 + 0.6 * h01(i, 77)) * S;
        this.glows.pushC(p.x - facingSign * (0.6 * S + len / 2), p.y + (0.2 + 0.1 * i) * S, FOX_Z, len, 0.05 * S, C.streak, 0.5, 0, 1.2, 0, i);
      }
    }

    // Carried ember at the snout tip + warm glow on the face.
    if (input.carried >= 0) {
      this.foxRoot.updateMatrixWorld(true);
      this.snout.getWorldPosition(this.v);
      this.fxs.carriedEmber(f, this.v, input.carried, S, this.time, this.uniforms.uEmber.value, this.uniforms.uEmberCol.value);
    }
  }

  // ───────────────────────────── rabbits ─────────────────────────────

  private memFor(id: number, x: number, y: number): RabbitMem {
    let m = this.mem.get(id);
    if (!m) {
      m = { phase: h01(id, 3) * 6, lastX: x, lastY: y, lastZ: 0, fromX: 0, fromY: 0, fromZ: 0, hasFrom: false, splashed: false, seen: true, air: 0, jump: 0.5, airVy: 0, landT: 9 };
      this.mem.set(id, m);
    }
    return m;
  }

  private updateRabbits(f: Frame, list: readonly Rabbit[], refuges: RefugeLookup, foxScale: number, dt: number): void {
    this.rabbitNRaw = 0;
    const Sr = foxScale * 1.5;
    const t = f.world.terrain;
    const simTime = f.world.time;
    const calm = f.flags.reducedMotion ? 0.5 : 1;
    this.slotTotal.clear();
    this.slotCount.clear();
    for (const r of list) {
      if (r.state === 'sheltered' || r.state === 'banked' || r.state === 'escaping') this.slotTotal.set(r.refugeId, (this.slotTotal.get(r.refugeId) ?? 0) + 1);
    }
    for (const k of SPECIES_ORDER) this.species[k].begin();
    for (const set of this.extras) set.begin();
    this.parentFade = 0;
    this.rabbitPts.length = 0;
    this.rabbitKinds.length = 0;
    const lane = this.laneIdx;
    for (const k of SPECIES_ORDER) lane[k] = 0;
    let rider = 0;
    for (const r of list) {
      const b = ACTOR_BUILDERS[r.kind];
      const Sa = Sr * b.scale;
      let x = r.prevX + (r.x - r.prevX) * f.alpha;
      let y = r.prevY + (r.y - r.prevY) * f.alpha;
      let z = 0;
      const m = this.memFor(r.id, x, y);
      let yaw = 0;
      let hop = 0;
      let sq = 1;
      let ear = 0;
      let shrink = 1;
      let sink = 0;
      let stride = 0;
      let fold = 0;
      let lean = 0;
      let headPitch = 0;
      let headYaw = 0;
      let beak = 0;
      let airK = 0;
      let jumpK = 0.5;
      const st = r.state;
      if (st === 'carried') {
        this.drawRider(f, r, rider++);
        m.lastX = x;
        m.lastY = y;
        m.lastZ = FOX_Z;
        continue;
      }
      if (st === 'fetched') {
        this.drawSwoop(f, r, m, Sa);
        continue;
      }
      if (st === 'scattered' || st === 'fled') {
        // Hop off away from the fire and the camera into the near forest; fog swallows them.
        const tt = simTime - r.stateT;
        if (tt > SCATTER_S + 0.5) continue;
        x = m.lastX + 5.4 * tt;
        z = m.lastZ - 7.2 * tt;
        const ground = floorY(t, x, z);
        const lift = tt < 0.3 ? (1 - tt / 0.3) * (m.lastY - ground) : 0;
        y = ground + lift;
        const hp = tt * 16 + r.id;
        hop = 2.5 * b.hop * Sa * Math.abs(Math.sin(hp)) * calm;
        yaw = 0.927 * Math.min(1, tt / 0.15);
        ear = 15 * DEG;
        stride = 1;
        m.phase = hp;
        shrink = tt > 0.6 ? Math.max(0, 1 - (tt - 0.6) / 0.5) : 1;
      } else if (st === 'sheltered' || st === 'banked' || st === 'escaping') {
        const ref = refuges.get(r.refugeId);
        if (!ref) continue;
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
        const ht = (simTime - r.stateT - (k % 6) * 0.12) / HOP_IN_S;
        if (st === 'sheltered' && ht < 1) {
          const e = Math.max(0, ht);
          x = m.fromX + (sx - m.fromX) * e;
          z = m.fromZ + (sz - m.fromZ) * e;
          const apex = Math.max(m.fromY, sy) + 0.5 * Sr;
          const up = e < 0.5 ? 1 - (1 - e * 2) * (1 - e * 2) : 1 - (e * 2 - 1) * (e * 2 - 1);
          y = e < 0.5 ? m.fromY + (apex - m.fromY) * up : sy + (apex - sy) * up;
          sq = e < 0.1 ? 0.85 : e > 0.9 ? 0.85 : 1.12;
          ear = 15 * DEG;
          yaw = 0;
        } else {
          if (!m.splashed && perch.wet) {
            m.splashed = true;
            this.fxs.add('splash', sx, d.waterY + 0.02, sz, 0.4);
            if (!f.flags.reducedMotion) for (let i = 0; i < 8; i++) this.fxs.add('droplet', sx, d.waterY + 0.05, sz, 0.5, (h01(r.id, i) - 0.5) * 2.4, 2.5);
          }
          // Shuffle (not snap) when the perches re-spread: an arrival, or the fox stepping off.
          x = ht < 1.3 ? sx : m.lastX + (sx - m.lastX) * (1 - Math.exp(-dt / 0.2));
          y = sy;
          z = sz;
          sink = perch.wet ? 1 : 0;
          // A8: sheltering in a stream sits half under the waterline (the clip plane cuts the rest).
          if (perch.wet) {
            y -= 0.4 * b.top * Sa * Math.min(1, Math.max(0, ht));
            this.water.markWet(r.kind);
          }
          fold = Math.min(1, Math.max(0, ht - 1) / 1.5);
          yaw = -2.61;
          hop = 0.025 * Sr * Math.sin(2 * Math.PI * 0.6 * f.time + r.id) * calm;
          const period = 2 + 2 * h01(r.id, 17);
          ear = (f.time + h01(r.id, 19) * period) % period < 0.15 ? 8 * DEG : 0;
          if (st === 'sheltered') {
            const danger = refugeDanger(ref);
            if (danger > 0.5 && !f.flags.reducedMotion) x += 0.01 * Sr * danger * Math.sin(f.time * 14 * 2 * Math.PI + r.id * 3);
            ear += 30 * DEG * danger;
          } else {
            fold = 0;
            const age = this.time - (this.bankedAt.get(r.refugeId) ?? -99) - 0.2 - k * 0.08;
            if (age > 0 && age < 0.64) {
              const c = Math.abs(Math.sin((age / 0.32) * Math.PI));
              hop = 0.35 * Sr * c * calm;
              sq = 1 + 0.12 * c;
              ear = -10 * DEG;
              sink = c > 0.3 ? 0 : 1;
              yaw = -1.22;
            } else if (age >= 0.64 && age < CHEER_S) yaw = -1.22;
          }
          if (st === 'escaping') {
            // D6: swim off down the stream channel toward the camera (+z), following its meander,
            // then fade out downstream.
            const tt = Math.max(0, simTime - r.stateT - (k % 4) * 0.12);
            const dz = 5.2 * tt * Math.min(1, 0.35 + tt);
            z = sz + dz;
            const cx0 = (d.x0 + d.x1) / 2;
            x = sx + meander(z) - meander(sz);
            y = d.waterY + floorOffset(cx0 + meander(z), z) - 0.4 * 0.22 * Sr;
            hop = 0.06 * Sr * Math.abs(Math.sin(tt * 7 + r.id)) * calm;
            yaw = -Math.PI / 2 + 0.15 * Math.sin(tt * 3 + r.id);
            ear = 10 * DEG;
            sink = 1;
            fold = 0;
            const left = FOLLOWER.ESCAPE_S - (simTime - r.stateT);
            shrink = Math.max(0, Math.min(1, left / 1.1));
          }
        }
      } else if (st === 'following' || st === 'committed') {
        const movingR = Math.abs(r.vx) > 0.2;
        // M4.9 owner bug: off the ground (a breadcrumb jump) the gait clock holds and an airborne pose takes over.
        const vy = (r.y - r.prevY) / SIM.DT;
        const airborne = y - t.heightAt(x) > AIR.airH;
        const air = stepAir(m, airborne, vy, dt);
        // M4.9: cadence and stride from the actual ground speed (a wading 0.45× follower slows its legs, not slides).
        const hz = followerHz(b.cadence, r.vx);
        if (!airborne && (movingR || Math.abs(Math.sin(m.phase)) > 0.08)) m.phase += dt * 2 * Math.PI * hz;
        const s = Math.abs(Math.sin(m.phase));
        hop = b.hop * Sa * s * calm * (1 - air);
        stride = movingR ? followerStride(r.vx, hz, b.strideM, Sa) * calm : 0;
        // M4.5 A7 half-bound (spec §5.2): a 6% squash at the plant, nose-up on the push and nose-down into the
        // landing (sin 2φ is + while rising), ears trailing on the arc.
        sq = f.flags.reducedMotion ? 1 : s < 0.15 ? 0.94 : 1 + 0.06 * s;
        if (b.squash) lean = 12 * DEG * Math.sin(2 * m.phase) * stride * calm;
        ear = -10 * DEG * s * stride;
        lean += (airKey(b.air.pitch, m.jump) * calm - lean) * air;
        ear += (AIR.earBack - ear) * air;
        sq += (1 - sq) * air;
        // Touchdown: dip (and squash, if the body squashes) by the impact speed.
        const drop = landDrop(m, calm);
        sq *= 1 - drop;
        y -= AIR.landDip * b.top * Sa * (drop / LAND_MAX);
        airK = air;
        jumpK = m.jump;
        if (r.vx < -0.3) yaw = Math.PI;
        const lanes = b.lanes;
        z = lanes[lane[r.kind]++ % lanes.length] ?? 0;
        // Ease into the lane from wherever it was.
        z = m.lastZ + (z - m.lastZ) * Math.min(1, dt * 4);
        // A8: animals shorter than ~1.6× the water depth swim (body half under, a slow paddle bob, a wake V);
        // taller ones wade on the bed. Table-driven by the builder's height, no species switch.
        if (this.water.inStream(x) && b.top * Sa < 1.6 * TERRAIN.WATER_DEPTH) {
          y = Math.max(y, this.water.span.y - 0.5 * b.top * Sa);
          hop = 0.02 * Sa * Math.sin(m.phase * 2) * calm;
          lean = 0;
          sq = 1;
          sink = 1;
          this.water.markWet(r.kind);
          this.water.pushWake(f, this.time, x + (r.vx < -0.3 ? -1 : 1) * 0.3 * b.top * Sa, z, r.vx < -0.3 ? -1 : 1, 0.9 * b.top * Sa, Math.abs(r.vx), 0);
        } else if (this.water.inStream(x)) this.water.markWet(r.kind);
      } else {
        const period = 2 + 2 * h01(r.id, 17);
        ear = (f.time + h01(r.id, 19) * period) % period < 0.15 ? 8 * DEG : 0;
        yaw = -0.5;
        z = 0.2;
        if (SPECIES[r.kind].calls) {
          const c = this.callPose(f, x, y + b.top * Sa, z);
          sq = c.stretch;
          lean = c.lean;
          headPitch = c.headPitch;
          beak = c.call;
          // O6: between calls the chick looks about (toward the camera and back).
          // The head rests half-turned to the camera (owls turn heads, not bodies).
          const look = !f.flags.reducedMotion && c.call === 0 && c.stretch === 1 ? 0.6 * lookYaw(f.time, r.id, 0) : 0;
          headYaw = Math.sign(Math.cos(yaw) || 1) * (look - 0.5);
        }
      }
      if (st !== 'scattered' && st !== 'fled') {
        m.lastX = x;
        m.lastY = y;
        m.lastZ = z;
      }
      if (x < f.c0 - 2 || x > f.c1 + 2 || shrink <= 0.01) continue;
      if (!b.squash) sq = 1;
      const kx = 1 / Math.sqrt(sq);
      const scale = Sa * shrink;
      this.e.set(0, yaw, lean);
      this.q.setFromEuler(this.e);
      this.v.set(x, y + hop - b.foldDrop * fold * scale, z);
      this.s.set(scale * kx, scale * sq, scale * kx);
      this.m4.compose(this.v, this.q, this.s);
      const lp = this.limbPose;
      lp.ear = ear;
      lp.phase = m.phase;
      lp.stride = stride;
      lp.air = airK;
      lp.jump = jumpK;
      lp.fold = fold;
      lp.t = f.time + r.id * 1.37;
      lp.headPitch = headPitch;
      lp.headYaw = headYaw;
      lp.call = beak;
      lp.flap = 0;
      if (!this.species[r.kind].push(this.m4, lp)) continue;
      this.rabbitPts.push(x, y, z, y + hop + b.top * scale);
      this.rabbitKinds.push(r.kind);
      if (f.frontX !== null) this.rabbitNRaw = Math.max(this.rabbitNRaw, nearness3d(x - f.frontX));
      // Shadow on the ground (not in the water).
      if (!sink) {
        const gy = floorY(t, x, z);
        const air = airborneShadow(Math.max(0, y + hop - gy) / scale, this.air);
        const SH = ACTOR_ART.LOOK.shadow;
        const look = this.looks[r.kind];
        const len = look.spec.length * scale * air.scale;
        this.shadows.pushC(x, gy + 0.04, z, SH.w * len, SH.h * len, C.shadow, look.shadowA * air.alpha, 0, 1, 0, 0);
        const ST = ACTOR_ART.LOOK.stage;
        const sw = Math.max(1.2, look.spec.length * 2.5) * scale;
        this.shadows.pushC(x, gy + 0.035, z, ST.w * sw * 0.5, ST.h * sw * 0.5, C.shadow, ST.a, 0, 1, 0, 0);
      }
    }
    for (const k of SPECIES_ORDER) this.species[k].end();
    for (const set of this.extras) set.end();
    this.parentMat.opacity = this.parentFade;
    this.parentMat.visible = this.parentFade > 0.01;
  }

  /**
   * Spec O2/O5: carried animal `i` stands upright on the fox's shoulders, facing forward. Its legs soak up
   * most of the fox's bob and pitch, and its head cancels 90% of what is left, so the eyes ride level while
   * the fox gallops underneath; every few seconds it looks round toward the camera.
   */
  private drawRider(f: Frame, r: Rabbit, i: number): void {
    const seat = RIDE_SEATS[i];
    const riders = this.species[r.kind];
    if (!seat || !this.foxRoot.visible) return;
    const B = this.bodyG;
    B.updateWorldMatrix(true, false);
    // Fox-local "toward the camera" flips while the fox faces left.
    const cam = Math.cos(this.foxRoot.rotation.y);
    const pitch = B.rotation.z;
    const run = this.foxRun;
    const bodyPitch = -pitch * RIDE_STEADY.body - RIDE_STEADY.lean * run;
    this.seat.set(seat.x, seat.y - B.position.y * RIDE_STEADY.bob, seat.z * cam);
    this.e.set(0, seat.yaw * cam, bodyPitch);
    this.q.setFromEuler(this.e);
    // Undo the fox's squash so the chick keeps its own shape.
    this.s.set(seat.scale / B.scale.x, seat.scale / B.scale.y, seat.scale / B.scale.z);
    this.m4.compose(this.seat, this.q, this.s).premultiply(B.matrixWorld);
    const lp = this.limbPose;
    lp.ear = 0;
    lp.stride = 0;
    lp.fold = 0;
    lp.call = 0;
    lp.flap = 0;
    lp.headPitch = -(pitch + bodyPitch) * RIDE_STEADY.head;
    // M4.5 N7: the face rests 40° toward the camera so the disc, eyes and tufts read (edge-on it was a beige ball).
    lp.headYaw = (-0.7 + (f.flags.reducedMotion ? 0 : 0.5 * lookYaw(f.time, r.id, 0))) * cam;
    riders.push(this.m4, lp);
  }

  /** A2: the parent owl glides in, picks the owlet and climbs away (neutral, never alarming). */
  private drawSwoop(f: Frame, r: Rabbit, m: RabbitMem, Sa: number): void {
    const tt = f.world.time - r.stateT;
    const sp = swoopPose(tt, OWLET.SWOOP_S, f.flags.reducedMotion);
    if (tt > OWLET.SWOOP_S || (sp.parent <= 0.01 && sp.owlet <= 0.01)) return;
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
    const builder = ACTOR_BUILDERS[r.kind];
    const parents = this.parents[r.kind];
    const ps = (builder.parent?.scale ?? 0) * (Sa / builder.scale);
    if (parents && sp.parent > 0.01) {
      // P3: banked toward the camera in flight so the wing tops and fingered primaries read; standing when reduced.
      const reduced = f.flags.reducedMotion;
      this.e.set(reduced ? 0 : 0.45, reduced ? -0.5 : sp.px < 0 ? 0 : -0.4, 0);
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
    if (os > 0.01) {
      const k = sp.pick;
      this.v.set(ox + (px - ox) * k, oy + (py - 0.05 * ps - oy) * k, oz + (pz - oz) * k);
      this.q.identity();
      this.s.setScalar(os);
      this.m4.compose(this.v, this.q, this.s);
      this.species[r.kind].push(this.m4, lp);
    }
  }

  /**
   * A calling animal (spec O6): two half-arcs rise above it every 1.2 s (static in reduced motion) while it
   * leans in, puffs, then lifts its head and opens its beak. The clock is sim time, so the beak opens on
   * the same beat as the audio's call (feel.ts fires `animalCall` every OWLET.CALL_EVERY_S of sim time).
   */
  private callPose(f: Frame, x: number, topY: number, z: number): CallPose {
    const out = this.call;
    out.stretch = 1;
    out.lean = 0;
    out.headPitch = 0;
    out.call = 0;
    if (x < f.c0 - 2 || x > f.c1 + 2) return out;
    if (f.flags.reducedMotion) {
      this.rings.pushC(x, topY + 0.3, z, 1.2, 1.2, C.sweep, 0.45, 0, 0.12, 1, 0);
      return out;
    }
    const age = (f.world.time + CALL_OPEN_S) % CALL_EVERY_S;
    for (let a = 0; a < 2; a++) {
      const k = (age - CALL_OPEN_S - 0.15 * a) / ARC_S;
      if (k < 0 || k >= 1) continue;
      const e = 1 - (1 - k) * (1 - k) * (1 - k);
      const rad = 0.25 + 0.85 * e;
      this.rings.pushC(x, topY + 0.15 + 0.4 * e, z, rad * 2, rad, C.sweep, 0.7 * (1 - k), 0, 0.05 / rad, 1, 0);
    }
    return callPose(age, out);
  }

  dispose(): void {
    for (const g of this.geos) g.dispose();
    this.foxLook.dispose();
    for (const k of SPECIES_ORDER) this.looks[k].dispose();
    this.parentLook.dispose();
    this.halo?.dispose();
    this.water.dispose();
    this.backdrops.dispose();
    for (const k of SPECIES_ORDER) this.species[k].dispose();
    for (const set of this.extras) set.dispose();
    this.glows.dispose();
    this.shadows.dispose();
    this.rings.dispose();
  }
}
