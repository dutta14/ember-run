import { Matrix3, Matrix4, SkinnedMesh, Vector3, type Bone } from 'three';
import { LEG_SOLVE_3D } from '../../../config/look/actors/rig';
import { blendKeys, gaitHz, gaitKeys, wave, type GaitProfile } from '../species/followerGait';
import { airKey, legIK, pawPath, type AirLegs, type LegAngles, type PawPath } from '../species/gait';
import { smooth } from '../species/kit';
import type { LegKeys } from '../species/followerRig';
import type { FootPlant, LimbPose } from '../species/types';
import type { Joint, QuadrupedJoints } from './poseQuadruped';
import type { ContentInstance } from './types';

/**
 * M9.985 WP-3 (architecture §3.3): the followers' shared planted-feet gait. Every length is read from the rig's own
 * bones at bind (hip, knee, sole), so an authored model, a procedural body or a test skeleton with longer shins is
 * posed by the same code with no retuning. Planar: every rotation is about the animal's lateral axis.
 */

const LEGS = ['fore_upper_r', 'fore_upper_l', 'hind_upper_r', 'hind_upper_l'] as const;
const SHINS = ['fore_lower_r', 'fore_lower_l', 'hind_lower_r', 'hind_lower_l'] as const;
/** Physical constants of the solve, not looks: the bend read as "straight" at bind, the sole-height tie and the reach margin. */

type XY = { x: number; y: number };

interface LegBind {
  readonly upper: Joint;
  readonly lower: Joint;
  readonly fore: boolean;
  /** Root-space rest pivots of the upper and lower bones and the sole (the foot's lowest, then foremost, point). */
  readonly hip: XY;
  readonly sole: XY;
  /** The sole in the lower bone's own frame (what tests read back from the posed skeleton). */
  readonly soleLocal: Vector3;
  readonly l1: number;
  readonly l2: number;
  /** Rest angles of each bone from straight down (+ toward the nose), and the knee's bend side (+1 a hock). */
  readonly thetaU: number;
  readonly thetaL: number;
  readonly bend: number;
  /** Whether the leg hangs from the `hind` bone (it then takes the spine's flex too). */
  readonly underHind: boolean;
}

/** One copy's leg geometry, read once at bind: four legs (null where the rig lacks one), the body and spine pivots. */
export interface GaitBind {
  readonly legs: readonly (LegBind | null)[];
  readonly body: Joint | null;
  readonly bodyPivot: XY;
  readonly bodyRest: Vector3;
  /** Root-space up (one unit) in the body bone's parent frame. */
  readonly bodyUp: Vector3;
  readonly hind: Joint | null;
  readonly hindPivot: XY;
}

const angleDown = (dx: number, dy: number): number => Math.atan2(dx, -dy);

function rootPoint(o: { getWorldPosition(v: Vector3): Vector3 }, toRoot: Matrix4): XY {
  const v = o.getWorldPosition(new Vector3()).applyMatrix4(toRoot);
  return { x: v.x, y: v.y };
}

/** The lowest (then foremost) root-space point of the body mesh weighted mostly to `lower`, or null if none is. */
function soleOf(inst: ContentInstance, lower: Bone, toRoot: Matrix4): Vector3 | null {
  const meshes: SkinnedMesh[] = [];
  inst.root.traverse((o) => {
    if (o instanceof SkinnedMesh) meshes.push(o);
  });
  const m = meshes[0];
  if (!m) return null;
  const idx = m.skeleton.bones.indexOf(lower);
  if (idx < 0) return null;
  const si = m.geometry.getAttribute('skinIndex');
  const sw = m.geometry.getAttribute('skinWeight');
  const n = m.geometry.getAttribute('position').count;
  const v = new Vector3();
  let best: Vector3 | null = null;
  for (let i = 0; i < n; i++) {
    let j = 0;
    for (let c = 1; c < 4; c++) if (sw.getComponent(i, c) > sw.getComponent(i, j)) j = c;
    if (si.getComponent(i, j) !== idx) continue;
    m.getVertexPosition(i, v);
    m.localToWorld(v).applyMatrix4(toRoot);
    if (!best || v.y < best.y - LEG_SOLVE_3D.soleTie || (v.y < best.y + LEG_SOLVE_3D.soleTie && v.x > best.x)) best = v.clone();
  }
  return best;
}

/** Read a skinned copy's leg geometry at rest (call before any pose). */
export function bindGait(inst: ContentInstance, joints: QuadrupedJoints): GaitBind {
  const { root } = inst;
  root.updateMatrixWorld(true);
  const toRoot = root.matrixWorld.clone().invert();
  const hindBone = joints.hind?.bone ?? null;
  const legs = LEGS.map((name, i): LegBind | null => {
    const upper = joints[name];
    const lower = joints[SHINS[i] ?? 'fore_lower_r'];
    if (!upper || !lower) return null;
    const fore = i < 2;
    const hip = rootPoint(upper.bone, toRoot);
    const knee = rootPoint(lower.bone, toRoot);
    const s = soleOf(inst, lower.bone, toRoot) ?? new Vector3(knee.x, 0, 0);
    const sole = { x: s.x, y: s.y };
    const soleLocal = lower.bone.worldToLocal(s.clone().applyMatrix4(root.matrixWorld));
    const thetaU = angleDown(knee.x - hip.x, knee.y - hip.y);
    const thetaL = angleDown(sole.x - knee.x, sole.y - knee.y);
    const k0 = thetaL - thetaU;
    let underHind = false;
    upper.bone.traverseAncestors((a) => {
      if (a === hindBone) underHind = true;
    });
    return {
      upper,
      lower,
      fore,
      hip,
      sole,
      soleLocal,
      l1: Math.hypot(knee.x - hip.x, knee.y - hip.y),
      l2: Math.hypot(sole.x - knee.x, sole.y - knee.y),
      thetaU,
      thetaL,
      bend: Math.abs(k0) > LEG_SOLVE_3D.straight ? Math.sign(k0) : fore ? -1 : 1,
      underHind,
    };
  });
  const body = joints.body ?? null;
  const parent = body?.bone.parent ?? null;
  const toParent = parent ? new Matrix3().setFromMatrix4(new Matrix4().multiplyMatrices(toRoot, parent.matrixWorld).invert()) : new Matrix3();
  return {
    legs,
    body,
    bodyPivot: body ? rootPoint(body.bone, toRoot) : { x: 0, y: 0 },
    bodyRest: body ? body.bone.position.clone() : new Vector3(),
    bodyUp: new Vector3(0, 1, 0).applyMatrix3(toParent),
    hind: joints.hind ?? null,
    hindPivot: joints.hind ? rootPoint(joints.hind.bone, toRoot) : { x: 0, y: 0 },
  };
}

/** One frame's solved body: where the pose layer reads the body bob, pitch and spine flex (radians, model units). */
export interface GaitBody {
  dy: number;
  pitch: number;
  flex: number;
}

const K = gaitKeys();
const PAW: PawPath = { x: 0, lift: 0, swing: 0, stance: true };
const IK: LegAngles = { a: 0, k: 0 };
const HIP: XY = { x: 0, y: 0 };
const OUT: GaitBody = { dy: 0, pitch: 0, flex: 0 };
const AT: GaitBody = { dy: 0, pitch: 0, flex: 0 };

/** `p` rotated by `a` about `c`, then lifted by `dy`, into `out`. */
function about(p: XY, c: XY, a: number, dy: number, out: XY): XY {
  const dx = p.x - c.x;
  const dz = p.y - c.y;
  const cs = Math.cos(a);
  const sn = Math.sin(a);
  out.x = c.x + dx * cs - dz * sn;
  out.y = c.y + dy + dx * sn + dz * cs;
  return out;
}

/** The body's bob, pitch and flex at cycle position `u` (before the crouch), scaled by `on`. */
function bodyAt(g: GaitProfile, u: number, on: number, rest: number, out: GaitBody): GaitBody {
  out.dy = wave(K.bob, u, K.bobU, g.beats) * on;
  out.pitch = wave(K.pitch, u, K.pitchU, g.beats) * on;
  out.flex = (K.spineMid + wave(K.spine, u, K.spineU, 1)) * on + rest;
  return out;
}

/** Leg `L`'s hip in root space for body state `s`, into HIP. */
function hipAt(b: GaitBind, L: LegBind, s: GaitBody): XY {
  if (!L.underHind || !b.hind) return about(L.hip, b.bodyPivot, s.pitch, s.dy, HIP);
  about(b.hindPivot, b.bodyPivot, s.pitch, s.dy, HIP);
  const hx = HIP.x - b.hindPivot.x;
  const hy = HIP.y - b.hindPivot.y;
  about(L.hip, b.hindPivot, s.pitch + s.flex, 0, HIP);
  HIP.x += hx;
  HIP.y += hy;
  return HIP;
}

/** Where leg `L`'s stance is centred: under its sole at rest, under its hip once moving (`k` 0..1). */
const centreOf = (L: LegBind, k: number): number => L.sole.x + (L.hip.x - L.sole.x) * k;

/**
 * Where foot `i` goes along the body (root units), given the gait's `x` for it: with no plant, `x`; while it is down (in
 * stance, or a swing with no lift, standing still), where it touched down, less what the animal has walked since; once
 * it lifts, easing from there onto the gait's path over the rest of its swing (at least `plantEase` of one), and it
 * lands wherever it has got to (M9.99).
 */
function planted(f: FootPlant | null, i: number, x: number, down: boolean): number {
  if (!f) return x;
  const odo = f.odo / f.unit;
  let out: number;
  if (down) {
    if (f.on[i] !== 1) f.at[i] = f.on[i] === 2 ? (f.was[i] ?? 0) : x + odo;
    f.on[i] = 1;
    out = (f.at[i] ?? 0) - odo;
  } else {
    if (f.on[i] !== 2) {
      // Lift off from where it stood (or first appears mid-swing on its path).
      f.lift[i] = f.on[i] === 1 ? (f.at[i] ?? 0) - odo - x : 0;
      f.from[i] = PAW.swing;
      f.on[i] = 2;
    }
    const s0 = f.from[i] ?? 0;
    out = x + (f.lift[i] ?? 0) * (1 - smooth(0, 1, (PAW.swing - s0) / Math.max(LEG_SOLVE_3D.plantEase, 1 - s0)));
  }
  f.was[i] = out + odo;
  return out;
}

/** The setter for a joint's rest-relative pitch (supplied by the pose layer so the joint maths stays in one place). */
export type SetPitch = (j: Joint, pitch: number) => void;

/**
 * Pose the legs and body of one copy for `p`: each foot on its path (planted for its duty, then lifted forward), the
 * body bobbing, pitching and flexing on the profile's curves and sinking just enough that every foot reaches the ground
 * throughout its stance (sampled over the cycle, so the sink is constant at a constant speed); the airborne keys and the
 * fold blend over the solved angles. Returns the body's motion (head steadying reads it). Allocates nothing.
 */
export function solveGait(p: LimbPose, g: GaitProfile, b: GaitBind, air: AirLegs | undefined, fold: LegKeys['fold'], hock: number, set: SetPitch): GaitBody {
  blendKeys(g, p.mode, p.top, K);
  const u = p.phase / (2 * Math.PI) - Math.floor(p.phase / (2 * Math.PI));
  const on = (1 - p.air) * (1 - p.fold);
  const hz = gaitHz(g, p.speed, p.wade);
  const moveK = Math.min(1, p.stride);
  // The spine's rest bend that gives the hind legs their standing hock (a straight-legged bind has none).
  let hockFlex = 0;
  let legLen = 0;
  let n = 0;
  for (const L of b.legs) {
    if (!L) continue;
    legLen += L.l1 + L.l2;
    n++;
    const lever = b.hindPivot.x - L.hip.x;
    if (!L.fore && hock !== 0 && b.hind && Math.abs(lever) > LEG_SOLVE_3D.soleTie) hockFlex = Math.max(hockFlex, Math.asin(Math.min(1, ((L.l1 + L.l2) * (1 - Math.cos(hock / 2))) / lever)));
  }
  let crouch = 0;
  for (let i = 0; i < 4; i++) {
    const L = b.legs[i];
    if (!L) continue;
    const duty = K.duty[i] ?? 0;
    const travel = (p.speed * duty) / hz;
    const c0 = centreOf(L, moveK);
    const reach = (L.l1 + L.l2) * LEG_SOLVE_3D.reach;
    for (let s = 0; s < LEG_SOLVE_3D.samples; s++) {
      const f = s / (LEG_SOLVE_3D.samples - 1);
      const h = hipAt(b, L, bodyAt(g, (K.touch[i] ?? 0) + duty * f, on, hockFlex, AT));
      const dx = c0 + travel * (0.5 - f) - h.x;
      crouch = Math.max(crouch, h.y - Math.sqrt(Math.max(0, reach * reach - dx * dx)));
    }
  }
  if (n > 0) crouch = Math.min(crouch, (LEG_SOLVE_3D.crouchMax * legLen) / n);
  const sink = n > 0 ? (g.wade.sink * p.wade * legLen) / n : 0;
  bodyAt(g, u, on, hockFlex, OUT);
  // M9.99: the rabbit's shake crouch (a share of leg length) lowers the body; the IK below keeps its feet planted.
  OUT.dy -= crouch + sink + (p.shake.crouch * legLen) / Math.max(1, n);
  if (b.body) {
    set(b.body, OUT.pitch);
    b.body.bone.position.copy(b.bodyRest).addScaledVector(b.bodyUp, OUT.dy);
  }
  if (b.hind) set(b.hind, OUT.flex);
  for (let i = 0; i < 4; i++) {
    const L = b.legs[i];
    if (!L) continue;
    const duty = K.duty[i] ?? 0;
    pawPath(u - (K.touch[i] ?? 0), duty, (p.speed * duty) / hz, PAW);
    const parent = OUT.pitch + (L.underHind && b.hind ? OUT.flex : 0);
    const h = hipAt(b, L, OUT);
    const lift = PAW.lift * moveK * (L.fore ? g.lift.fore : g.lift.hind) * (L.l1 + L.l2);
    legIK(planted(p.plant, i, centreOf(L, moveK) + PAW.x, PAW.stance || lift <= 0) - h.x, lift - h.y, L.l1, L.l2, L.bend, IK);
    let up = IK.a - L.thetaU - parent;
    let lo = IK.k - (L.thetaL - L.thetaU);
    if (air) {
      up += (airKey(L.fore ? air.foreUp : air.hindUp, p.jump) - up) * p.air;
      lo += (airKey(L.fore ? air.foreLo : air.hindLo, p.jump) - lo) * p.air;
    }
    set(L.upper, up + ((L.fore ? fold.fore : fold.hind) - up) * p.fold);
    set(L.lower, lo + ((L.fore ? fold.foreLo : fold.hindLo) - lo) * p.fold);
  }
  return OUT;
}

/** Head pitch (rad, rest-relative) that steadies the head against the body's pitch, softly limited to `clamp`. */
export function steadyHead(g: GaitProfile, body: GaitBody, p: LimbPose): number {
  const u = p.phase / (2 * Math.PI);
  const nod = wave(g.head.nod, u, g.head.nodU, g.beats) * (1 - p.mode) * Math.min(1, p.stride) * (1 - p.air) * (1 - p.fold);
  const c = g.head.clamp;
  return c * Math.tanh((-g.head.gain * body.pitch + nod) / c);
}
