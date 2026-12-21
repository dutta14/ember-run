import {
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  BoxGeometry,
  Euler,
  Group,
  IcosahedronGeometry,
  Matrix4,
  Mesh,
  Object3D,
  Quaternion,
  Vector3,
  Vector4,
  type MeshBasicMaterial,
  type MeshLambertMaterial,
} from 'three';
import type { Drift } from '../../sim/embers';
import type { Rabbit } from '../../sim/followers';
import { SPECIES, SPECIES_ORDER, mapSpecies, type Species } from '../../sim/species';
import { valueNoise1D } from '../../sim/noise';
import type { RefugeLookup } from '../../sim/refugeRegistry';
import { refugeDanger } from '../../sim/refuges';
import { FIXED } from '../shared/palette';
import { smokeHaloAlpha } from '../shared/weather';
import { gaitHz, haloAlpha, legAmplitude, nearness3d, outlineK, springStep, tailDroop, type FoxPose, type SpringState } from '../shared/view3d';
import { Batch } from './batch';
import { h01, type Frame } from './frame';
import { actorLambert, haloMaterial, outlineMaterial, type ActorUniforms, type FogUniforms } from './materials';
import { viewOf } from './refugeKinds';
import { floorOffset, floorY, meander } from './terrain';
import { ART, FOLLOWER, OWLET } from '../../config';
import { DEG, ico, lin, part, shape, type Shape } from './species/kit';
import { ACTOR_BUILDERS, CALL_OPEN_S, callPose, lookYaw, restPose, RIDE_SEATS, RIDE_STEADY, SpeciesInstances, swoopPose, type CallPose, type LimbPose } from './species';

const TAIL_N = 6;
const TAIL_SEG = 0.095;
const TAIL_R = [0.06, 0.085, 0.09, 0.085, 0.065, 0.035] as const;
const MAX_RABBITS = 48;
const MAX_FX = 48;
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
  fox: lin(FIXED.fox),
  cream: lin(FIXED.foxCream),
  dark: lin(FIXED.foxDark),
  tip: lin(FIXED.foxTailTip),
  ink: lin(0x1a120d),
  foxLine: lin(ART.OUTLINE.foxColor),
  foxLineSoft: lin(ART.OUTLINE.foxSoft),
  rabbitLine: lin(ART.OUTLINE.rabbitColor),
  rabbitLineSoft: lin(ART.OUTLINE.rabbitSoft),
  emberCore: lin(FIXED.emberCore),
  emberGlow: lin(FIXED.emberGlow),
  emberFade: lin(FIXED.emberFade),
  driftCore: lin(FIXED.driftCore),
  driftGlow: lin(FIXED.driftGlow),
  splash: lin(0xdff6f8),
  drop: lin(0xbfe9ef),
  ring: lin(FIXED.rabbitTail),
  streak: lin(0xfff3d6),
  shadow: lin(0x0b0806),
  sweep: lin(FIXED.sweep),
};

function foxTorso(): Shape {
  return shape([
    part(ico(), 0.31, 0.15, 0.13, -0.02, 0.42, 0, (_x, _y, _z, _nx, ny) => (ny < -0.4 ? C.cream : C.fox)),
    part(ico(), 0.11, 0.1, 0.1, 0.18, 0.38, 0, C.cream),
    part(new CylinderGeometry(0.07, 0.07, 0.14, 6), 1, 1, 1, 0.24, 0.48, 0, C.fox, 0, 0, -40 * DEG),
  ]);
}

/** Head in the head pivot's frame (pivot at (0.26, 0.5) on the body). */
function foxHead(): Shape {
  const ox = -0.26;
  const oy = -0.5;
  const snout = new ConeGeometry(0.07, 0.18, 4);
  return shape([
    part(ico(), 0.15, 0.13, 0.12, 0.33 + ox, 0.56 + oy, 0, (_x, y) => (y < -0.3 ? C.cream : C.fox)),
    part(snout, 1, 1, 1, 0.51 + ox, 0.53 + oy, 0, (_x, y, _z, _nx, ny) => (y > 0.03 || ny < -0.3 ? C.cream : C.fox), 0, 0, -90 * DEG),
    part(new IcosahedronGeometry(0.025, 0), 1, 1, 1, 0.6 + ox, 0.53 + oy, 0, C.ink),
    part(new ConeGeometry(0.055, 0.14, 3), 1, 1, 1, 0.29 + ox, 0.7 + oy, 0.06, (_x, y, z) => (y > 0.014 ? C.dark : z > 0.02 ? C.cream : C.fox), 10 * DEG, 0, 8 * DEG),
    part(new ConeGeometry(0.055, 0.14, 3), 1, 1, 1, 0.29 + ox, 0.7 + oy, -0.06, (_x, y, z) => (y > 0.014 ? C.dark : z > 0.02 ? C.cream : C.fox), -10 * DEG, 0, 8 * DEG),
    part(new IcosahedronGeometry(0.022, 0), 1, 1, 0.6, 0.42 + ox, 0.59 + oy, 0.075, C.ink),
    part(new IcosahedronGeometry(0.022, 0), 1, 1, 0.6, 0.42 + ox, 0.59 + oy, -0.075, C.ink),
  ]);
}

/** Leg hanging from its hip pivot (origin), with a dark sock and paw. */
function foxLeg(): Shape {
  return shape([
    part(new BoxGeometry(0.05, 0.26, 0.05), 1, 1, 1, 0, -0.13, 0, (_x, y) => (y < 0 ? C.dark : C.fox)),
    part(new BoxGeometry(0.07, 0.03, 0.05), 1, 1, 1, 0.012, -0.26, 0, C.dark),
  ]);
}

function tailSeg(i: number): Shape {
  const r0 = TAIL_R[i] ?? 0.05;
  const r1 = TAIL_R[i + 1] ?? 0.012;
  // Cylinder axis +y rotated to −x; local y < 0 is the tip end after rotation.
  return shape([part(new CylinderGeometry(r1, r0, TAIL_SEG * 1.12, 6, 1), 1, 1, 1, -TAIL_SEG / 2, 0, 0, (_x, y) => (i === 5 || (i === 4 && y > 0) ? C.tip : C.fox), 0, 0, 90 * DEG)]);
}

interface Fx {
  active: boolean;
  kind: 'ring' | 'drop' | 'splash' | 'droplet' | 'sparkle';
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  t: number;
  life: number;
}

/** Per-rabbit render memory (hop phase, last drawn position, hop-in start). */
interface RabbitMem {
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

  private readonly outlineW: { value: number } = { value: ART.OUTLINE.fox[0] };
  private readonly rabbitOutlineW: { value: number } = { value: ART.OUTLINE.rabbit[0] };
  private readonly haloW: { value: number } = { value: ART.OUTLINE.fox[0] };
  private readonly rabbitHaloW: { value: number } = { value: ART.OUTLINE.rabbit[0] };
  private readonly haloMat: MeshBasicMaterial;
  private readonly rabbitHaloMat: MeshBasicMaterial;
  private readonly foxMat: MeshLambertMaterial;
  private readonly rabbitMat: MeshLambertMaterial;
  private readonly outlineMat: MeshBasicMaterial;
  private readonly rabbitOutlineMat: MeshBasicMaterial;
  private readonly geos: BufferGeometry[] = [];
  private readonly bodyG = new Group();
  private readonly headG = new Group();
  private readonly legs: Group[] = [];
  private readonly tail: Group[] = [];
  private readonly tailSprings: SpringState[] = [];
  private readonly snout = new Object3D();
  /** M4 T1: one instanced set per species, from the ACTOR_BUILDERS table. */
  private readonly species: Record<Species, SpeciesInstances>;
  /** The decorative parent owl has no line or halo; it fades in and out (dithered), never shrinks. */
  private readonly parents: Readonly<Record<Species, SpeciesInstances | null>>;
  private readonly parentMat: MeshLambertMaterial;
  private parentFade = 0;
  private readonly extras: readonly SpeciesInstances[];
  private readonly limbPose: LimbPose = restPose();
  private readonly call: CallPose = { stretch: 1, lean: 0, headPitch: 0, call: 0 };
  private readonly seat = new Vector3();
  private readonly laneIdx: Record<Species, number> = mapSpecies(() => 0);
  private readonly mem = new Map<number, RabbitMem>();
  private readonly fx: Fx[] = [];
  private readonly bankedAt = new Map<number, number>();
  private readonly slotTotal = new Map<number, number>();
  private readonly slotCount = new Map<number, number>();

  private time = 0;
  /** Smoothed fire nearness of the most exposed drawn rabbit (drives the rabbit line and halo). */
  private rabbitN = 0;
  private rabbitNRaw = 0;
  private gait = 0;
  private foxRun = 0;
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

  constructor(fog: FogUniforms, time: { value: number }) {
    this.foxMat = actorLambert(fog, this.uniforms, 'fox');
    this.rabbitMat = actorLambert(fog, this.rabbitUniforms, 'rabbit');
    this.outlineMat = outlineMaterial(this.outlineW, 'fox', ART.OUTLINE.foxColor);
    this.rabbitOutlineMat = outlineMaterial(this.rabbitOutlineW, 'rabbit', ART.OUTLINE.rabbitColor);
    this.haloMat = haloMaterial(this.haloW, 'fox', ART.HALO.color);
    this.rabbitHaloMat = haloMaterial(this.rabbitHaloW, 'rabbit', ART.HALO.color);

    // Every fox part, legs included, gets the same dark line and halo (M3.6: consistent coverage).
    const add = (sh: Shape, parent: Object3D, own = true): void => {
      if (own) this.geos.push(sh.geo, sh.hull);
      for (const [g, mat] of [
        [sh.geo, this.foxMat],
        [sh.hull, this.outlineMat],
        [sh.hull, this.haloMat],
      ] as const) {
        const m = new Mesh(g, mat);
        m.frustumCulled = false;
        parent.add(m);
      }
    };
    this.foxRoot.add(this.bodyG);
    add(foxTorso(), this.bodyG);
    this.headG.position.set(0.26, 0.5, 0);
    this.bodyG.add(this.headG);
    add(foxHead(), this.headG);
    this.snout.position.set(0.34, 0.03, 0);
    this.headG.add(this.snout);
    const legShape = foxLeg();
    this.geos.push(legShape.geo, legShape.hull);
    for (const [x, z] of [
      [0.16, 0.06],
      [0.16, -0.06],
      [-0.2, 0.06],
      [-0.2, -0.06],
    ] as const) {
      const g = new Group();
      g.position.set(x, 0.32, z);
      add(legShape, g, false);
      this.bodyG.add(g);
      this.legs.push(g);
    }
    let parent: Object3D = this.bodyG;
    for (let i = 0; i < TAIL_N; i++) {
      const g = new Group();
      if (i === 0) g.position.set(-0.3, 0.46, 0);
      else g.position.set(-TAIL_SEG, 0, 0);
      parent.add(g);
      add(tailSeg(i), g);
      this.tail.push(g);
      this.tailSprings.push({ value: 0, vel: 0 });
      parent = g;
    }
    this.group.add(this.foxRoot);

    // Carried animals ride in their species' own instanced set (no extra draws), with its line and halo.
    const animalMats = { lit: this.rabbitMat, outline: this.rabbitOutlineMat, halo: this.rabbitHaloMat };
    this.species = mapSpecies((k) => new SpeciesInstances(ACTOR_BUILDERS[k], animalMats, MAX_RABBITS + (SPECIES[k].carried ? RIDE_SEATS.length : 0)));
    this.parentMat = actorLambert(fog, this.rabbitUniforms, 'parent');
    this.parentMat.alphaHash = true;
    this.parents = mapSpecies((k) => {
      const parent = ACTOR_BUILDERS[k].parent;
      return parent ? new SpeciesInstances(parent, { lit: this.parentMat, outline: null, halo: null }, 4) : null;
    });
    this.extras = SPECIES_ORDER.map((k) => this.parents[k]).filter((s): s is SpeciesInstances => s !== null);
    for (const set of [...SPECIES_ORDER.map((k) => this.species[k]), ...this.extras]) for (const m of set.meshes) this.group.add(m);

    this.glows = new Batch({ cap: 160, facing: 'sph', shape: 'soft', additive: true, fog, time, renderOrder: 30 });
    this.shadows = new Batch({ cap: MAX_RABBITS + 4, facing: 'flat', shape: 'soft', additive: false, fog, time, renderOrder: 1 });
    this.rings = new Batch({ cap: MAX_FX, facing: 'flat', shape: 'ring', additive: true, fog, time, renderOrder: 29 });
    this.group.add(this.glows.mesh, this.shadows.mesh, this.rings.mesh);
    for (let i = 0; i < MAX_FX; i++) this.fx.push({ active: false, kind: 'ring', x: 0, y: 0, z: 0, vx: 0, vy: 0, t: 0, life: 1 });
  }

  reset(): void {
    this.mem.clear();
    this.bankedAt.clear();
    for (const f of this.fx) f.active = false;
    for (const s of this.tailSprings) {
      s.value = 0;
      s.vel = 0;
    }
    this.yawK = 0;
  }

  private addFx(kind: Fx['kind'], x: number, y: number, z: number, life: number, vx = 0, vy = 0): void {
    for (const f of this.fx) {
      if (f.active) continue;
      f.active = true;
      f.kind = kind;
      f.x = x;
      f.y = y;
      f.z = z;
      f.vx = vx;
      f.vy = vy;
      f.t = 0;
      f.life = life;
      return;
    }
  }

  recruitRing(x: number, y: number): void {
    this.addFx('ring', x, y + 0.05, 0.3, 0.35);
  }

  dropRing(x: number, y: number): void {
    this.addFx('drop', x, y + 0.05, FOX_Z, 0.3);
  }

  refugeBanked(id: number): void {
    this.bankedAt.set(id, this.time);
  }

  update(f: Frame, input: ActorInput, rabbits: readonly Rabbit[], refuges: RefugeLookup, drifts: readonly Drift[]): void {
    this.time = f.time;
    const dt = f.dt;
    this.uniforms.uRim.value = 0.25 + 0.75 * f.n;
    this.rabbitUniforms.uRim.value = 0.15 + 0.85 * f.n;
    // Readability lift: the smoke darkens the world, never the animals.
    // M3.5 §G.3: the calm lift keeps the fox ≥ 3:1 against the darker, richer meadow (probe-verified).
    this.uniforms.uLift.value = 0.8 + 0.6 * f.n;
    // M3.6 owner bug: a thin, soft line and no halo in calm; both ramp in with fire nearness (§G, WCAG 1.4.11).
    const k = outlineK(f.n);
    const O = ART.OUTLINE;
    this.outlineW.value = O.fox[0] + (O.fox[1] - O.fox[0]) * k;
    this.outlineMat.color.lerpColors(C.foxLineSoft, C.foxLine, k);
    // M4 A11: the halo is on in thick smoke even when the fire is far (design spec §6).
    const smokeHalo = smokeHaloAlpha(f.weather.smoke);
    const ha = Math.max(haloAlpha(f.n), smokeHalo);
    this.haloW.value = this.outlineW.value + ART.HALO.fox * ha;
    this.haloMat.opacity = ha;
    this.haloMat.visible = ha > 0.002;
    this.glows.begin();
    this.shadows.begin();
    this.rings.begin();
    this.updateFox(f, input, dt);
    this.updateRabbits(f, rabbits, refuges, input.scale, dt);
    // Rabbits can be in the fire while the fox is far ahead (a failing refuge): their line and halo follow the
    // nearest drawn rabbit's own fire gap (smoothed like f.n), never less than the fox's.
    this.rabbitN += (Math.max(f.n, this.rabbitNRaw) - this.rabbitN) * (1 - Math.exp(-dt / RABBIT_NEAR_TAU));
    if (f.title) this.rabbitN = 0;
    // M3.6: a touch more fire lift now the rabbit halo ring is thinner (small portrait rabbits stay ≥ 3:1).
    this.rabbitUniforms.uLift.value = 0.2 + 0.45 * this.rabbitN;
    const rk = outlineK(this.rabbitN);
    const rha = Math.max(haloAlpha(this.rabbitN), smokeHalo);
    this.rabbitOutlineW.value = O.rabbit[0] + (O.rabbit[1] - O.rabbit[0]) * rk;
    this.rabbitOutlineMat.color.lerpColors(C.rabbitLineSoft, C.rabbitLine, rk);
    this.rabbitHaloW.value = this.rabbitOutlineW.value + ART.HALO.rabbit * rha;
    this.rabbitHaloMat.opacity = rha;
    this.rabbitHaloMat.visible = rha > 0.002;
    this.updateDrifts(f, drifts, input.scale);
    this.updateFx(f, dt);
    this.glows.end();
    this.shadows.end();
    this.rings.end();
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
    this.gait += (dt * 2 * Math.PI * gaitHz(p.vx)) / (1 + 0.08 * load);
    const ph = this.gait;

    // Facing: a real 3D turn through the camera side (160 ms).
    const want = p.facing < 0 ? 1 : 0;
    const step = dt / 0.16;
    this.yawK = want > this.yawK ? Math.min(want, this.yawK + step) : Math.max(want, this.yawK - step);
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
    let sy = 1;
    const squash = 0.15 * (1 + 0.12 * load);
    if (this.squashT < 0.09) sy = 1 - squash;
    else if (this.squashT < 0.23) sy = 1 - squash + squash * ((this.squashT - 0.09) / 0.14);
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
    let bob = 0;
    if (p.grounded && moving) {
      bob = 0.03 * (1 + 0.2 * load) * Math.abs(Math.sin(ph)) * calm;
      pitch += 4 * DEG * Math.sin(ph) * calm;
      sx *= 1 + 0.04 * Math.sin(2 * ph) * calm;
    } else if (p.grounded) {
      sy *= 1 + 0.015 * Math.sin(this.time * 2 * Math.PI * 0.4) * calm;
    }
    B.position.set(0, bob, 0);
    B.rotation.set(0, 0, pitch);
    B.scale.set(sx, sy, 1 / Math.sqrt(Math.max(0.5, sx * sy)));
    this.headG.rotation.set(0, 0, -pitch * 0.6 - 3 * DEG * load);

    // Legs: front vs back antiphase, left/right offset 0.12 cycle.
    const amp = legAmplitude(p.vx) * calm;
    for (let i = 0; i < 4; i++) {
      const leg = this.legs[i] as Group;
      const front = i < 2;
      let a: number;
      if (!p.grounded) a = front ? 40 * DEG : -30 * DEG;
      else if (moving) {
        const lp = ph + (front ? 0 : Math.PI) + (i & 1 ? 0.12 * 2 * Math.PI : 0);
        a = amp * Math.sin(lp);
        leg.scale.y = Math.cos(lp) > 0 ? 0.88 : 1;
      } else a = 0;
      leg.rotation.z = a;
      if (!moving || !p.grounded) leg.scale.y = 1;
    }

    // Tail: damped springs per segment toward droop + running wave (+ lag on vertical motion).
    const droop = tailDroop(p.vx) - 5 * DEG * load;
    const reduced = f.flags.reducedMotion;
    for (let i = 0; i < TAIL_N; i++) {
      const k = 180 - (90 * i) / (TAIL_N - 1);
      let target = droop + (i === 0 ? 14 * DEG : 0);
      if (moving && p.grounded) target += 6 * DEG * Math.sin(ph - 0.9 * i) * calm;
      else if (!moving) target += 10 * DEG * Math.sin(this.time * 2 * Math.PI * 0.3 - i * 0.5) * (i === 0 ? 1 : 0.3) * calm;
      target -= Math.max(-0.25, Math.min(0.25, p.vy * 0.02));
      const s = this.tailSprings[i] as SpringState;
      const val = reduced ? (s.value = target) : springStep(s, target, k, 0.55, dt);
      const g = this.tail[i] as Group;
      g.rotation.set(0, 0.3 * val, -val);
    }

    // Feet / ear tip for the on-screen size check.
    this.foxFeet.set(p.x, p.y, FOX_Z);
    this.foxTop.set(p.x, p.y + 0.77 * S, FOX_Z);

    // Soak: albedo dims and a cool fresnel, easing back over the last second.
    this.uniforms.uSoak.value = p.soakT > 0 ? Math.min(1, p.soakT) : 0;
    if (p.soakT > 0 && !f.flags.reducedMotion) {
      this.dripClock += dt;
      if (this.dripClock > 1 / 3) {
        this.dripClock = 0;
        this.addFx('droplet', p.x + (h01(Math.floor(this.time * 10), 3) - 0.5) * 0.6 * S, p.y + 0.45 * S, FOX_Z + 0.1, 0.5, 0, 0);
      }
    }

    // Blob shadow (fades with height above ground).
    const gy = f.world.terrain.heightAt(p.x);
    const hAbove = Math.max(0, p.y - gy);
    const sk = Math.max(0, 1 - hAbove / 3);
    if (sk > 0) this.shadows.pushC(p.x, gy + 0.04, FOX_Z, 1.0 * S, 0.5 * S, C.shadow, 0.45 * sk, 0, 1, 0, 0);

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
      const fading = input.carried <= 3;
      let flick = 1;
      if (!f.flags.reducedFlash) flick = fading ? 1 + 0.35 * Math.sin(this.time * 12 * Math.PI) : 0.85 + 0.15 * valueNoise1D(this.time * 6, 5);
      const r = (fading ? 0.2 : 0.35) * S;
      const glowA = Math.max(0, Math.min(1, (f.flags.reducedFlash && fading ? 0.5 : 0.85) * flick));
      this.glows.pushC(this.v.x, this.v.y, this.v.z + 0.05, r * 2, r * 2, fading ? C.emberFade : C.emberGlow, glowA, 0, 1.4, 0, 1);
      this.glows.pushC(this.v.x, this.v.y, this.v.z + 0.06, 0.1 * S, 0.1 * S, C.emberCore, Math.min(1, flick), 0, 6, 0, 2);
      this.uniforms.uEmber.value.set(this.v.x, this.v.y, this.v.z, glowA * (fading ? 0.5 : 1));
      this.uniforms.uEmberCol.value.copy(fading ? C.emberFade : C.emberGlow);
    }
  }

  // ───────────────────────────── rabbits ─────────────────────────────

  private memFor(id: number, x: number, y: number): RabbitMem {
    let m = this.mem.get(id);
    if (!m) {
      m = { phase: h01(id, 3) * 6, lastX: x, lastY: y, lastZ: 0, fromX: 0, fromY: 0, fromZ: 0, hasFrom: false, splashed: false, seen: true };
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
            this.addFx('splash', sx, d.waterY + 0.02, sz, 0.4);
            if (!f.flags.reducedMotion) for (let i = 0; i < 8; i++) this.addFx('droplet', sx, d.waterY + 0.05, sz, 0.5, (h01(r.id, i) - 0.5) * 2.4, 2.5);
          }
          // Shuffle (not snap) when the perches re-spread: an arrival, or the fox stepping off.
          x = ht < 1.3 ? sx : m.lastX + (sx - m.lastX) * (1 - Math.exp(-dt / 0.2));
          y = sy;
          z = sz;
          sink = perch.wet ? 1 : 0;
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
        if (movingR || Math.abs(Math.sin(m.phase)) > 0.08) m.phase += dt * 2 * Math.PI * (2 + Math.abs(r.vx) / 3) * 0.5;
        const s = Math.abs(Math.sin(m.phase));
        hop = b.hop * Sa * s * calm;
        sq = f.flags.reducedMotion ? 1 : s < 0.15 ? 0.8 : 1 + 0.15 * s;
        ear = 15 * DEG * s;
        stride = movingR ? Math.min(1, Math.abs(r.vx) / 2.5) * calm : 0;
        if (r.vx < -0.3) yaw = Math.PI;
        const lanes = b.lanes;
        z = lanes[lane[r.kind]++ % lanes.length] ?? 0;
        // Ease into the lane from wherever it was.
        z = m.lastZ + (z - m.lastZ) * Math.min(1, dt * 4);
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
      lp.fold = fold;
      lp.t = f.time + r.id * 1.37;
      lp.headPitch = headPitch;
      lp.headYaw = headYaw;
      lp.call = beak;
      lp.flap = 0;
      if (!this.species[r.kind].push(this.m4, lp)) continue;
      this.rabbitPts.push(x, y, z, y + hop + b.top * scale);
      if (f.frontX !== null) this.rabbitNRaw = Math.max(this.rabbitNRaw, nearness3d(x - f.frontX));
      // Shadow on the ground (not in the water).
      if (!sink) {
        const gy = floorY(t, x, z);
        const sk = Math.max(0, 1 - (y + hop - gy) / 2);
        if (sk > 0) this.shadows.pushC(x, gy + 0.04, z, 0.45 * Sa * shrink, 0.25 * Sa * shrink, C.shadow, 0.4 * sk, 0, 1, 0, 0);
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
    lp.headYaw = f.flags.reducedMotion ? 0 : lookYaw(f.time, r.id, 0) * cam;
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

  // ───────────────────────────── drifts & fx ─────────────────────────────

  private updateDrifts(f: Frame, drifts: readonly Drift[], S: number): void {
    for (const d of drifts) {
      if (d.x < f.c0 - 2 || d.x > f.c1 + 2) continue;
      let a = 1;
      let x = d.x;
      if (!d.landed && !f.flags.reducedMotion) x += 0.3 * Math.sin((f.world.time - d.bornT) * 1.5);
      if (d.landed) {
        const left = d.smolderT;
        if (left < 3) a = 0.3 + 0.7 * (left / 3);
        if (left < 0.2) a *= left / 0.2;
      }
      const pulse = d.landed && !f.flags.reducedMotion ? 1 + (f.flags.reducedFlash ? 0.05 : 0.1) * Math.sin(this.time * 1.2 * 2 * Math.PI) : 1;
      const y = d.y + 0.12 * S;
      // Small spark, not an orb: tight halo with gain under the bloom threshold, bright core only.
      this.glows.pushC(x, y, 0.4, 0.5 * pulse, 0.5 * pulse, C.driftGlow, 0.45 * a, 0, 0.8, 0, 3);
      this.glows.pushC(x, y, 0.42, 0.1 * S, 0.13 * S, C.driftCore, a, Math.PI / 4, 1.4, 0, 4);
    }
  }

  private updateFx(_f: Frame, dt: number): void {
    for (const e of this.fx) {
      if (!e.active) continue;
      e.t += dt;
      if (e.t >= e.life) {
        e.active = false;
        continue;
      }
      const k = e.t / e.life;
      if (e.kind === 'ring') {
        const r = 0.2 + 0.4 * k;
        this.rings.pushC(e.x, e.y, e.z, r * 2, r * 2 * 0.55, C.ring, 0.6 * (1 - k), 0, 0.18, 1, 0);
      } else if (e.kind === 'drop') {
        const r = 0.3 + 0.9 * k;
        this.rings.pushC(e.x, e.y, e.z, r * 2, r * 2 * 0.55, C.emberGlow, 0.7 * (1 - k), 0, 0.15, 1, 0);
      } else if (e.kind === 'splash') {
        const ek = 1 - (1 - k) * (1 - k) * (1 - k);
        const r = 0.1 + 0.8 * ek;
        this.rings.pushC(e.x, e.y, e.z, r * 2, r * 2, C.splash, 0.8 * (1 - k), 0, 0.2, 1, 0);
      } else if (e.kind === 'droplet') {
        e.vy -= 9.8 * dt;
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        this.glows.pushC(e.x, e.y, e.z, 0.08, 0.08, C.drop, 0.9 * (1 - k), 0, 1.4, 0, 5);
      }
    }
  }

  dispose(): void {
    for (const g of this.geos) g.dispose();
    this.foxMat.dispose();
    this.rabbitMat.dispose();
    this.outlineMat.dispose();
    this.rabbitOutlineMat.dispose();
    this.haloMat.dispose();
    this.rabbitHaloMat.dispose();
    this.parentMat.dispose();
    for (const k of SPECIES_ORDER) this.species[k].dispose();
    for (const set of this.extras) set.dispose();
    this.glows.dispose();
    this.shadows.dispose();
    this.rings.dispose();
  }
}
