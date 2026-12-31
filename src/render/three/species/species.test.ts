import type { BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { ACTOR_ART } from '../../../config/look/actors/shared';
import { FIRE_ART } from '../../../config/look/fire';
import { OWLET } from '../../../config/rules/animals';
import { SPECIES_ORDER } from '../../../sim/species';
import { deerRig } from '../content/generators/procedural/deer/body';
import { foxGeometry } from '../content/generators/procedural/fox/body';
import { FOX_LIMB, FOX_REACH } from './foxSkeleton';
import { crouchFor, followerHz, followerStride, foxDuty, foxGaitHz, landDrop, landSquash, legIK, pawPath, stepAir, wadePitch, type AirState } from './gait';
import { DEG, lin, loft } from './kit';
import { emberHaloSide } from '../actorsFx';
import { FOLLOWER_MOTION } from './motion';
import { callPose, RIDE_SEATS, swoopPose } from './owlMotion';
import { owletRig } from '../content/generators/procedural/owlet/body';
import { parentOwl } from '../content/generators/procedural/parent-owl/body';
import { rabbitRig } from '../content/generators/procedural/rabbit/body';
import { rigTriangles, type RigidBody } from '../content/rigidSkin';
import { QUADRUPED_BONES } from '../../../content/contract';
import { FOX_SKELETON_3D } from '../../../config/look/actors/fox';
import { OWL_MOTION_3D } from '../../../config/look/actors/owlet';

/** Follower geometry by species: rigid-skinned rigs (the rabbit and deer on the quadruped skeleton, the owlet on the bird's; M9.985). */
const RIGS = { rabbit: rabbitRig, deer: deerRig } as const;
const BODIES = { rabbit: () => rabbitRig().geo, deer: () => deerRig().geo, owlet: () => owletRig().geo } as const;

const tris = (g: BufferGeometry): number => (g.index ? g.index.count : g.getAttribute('position').count) / 3;

describe('species render table', () => {
  it('has geometry and a motion spec for every species in the sim table', () => {
    for (const k of SPECIES_ORDER) {
      expect(BODIES[k]).toBeDefined();
      expect(FOLLOWER_MOTION[k]).toBeDefined();
    }
  });

  it('keeps each body within the design-spec triangle budget (decision 14 for the rigged rabbit and deer)', () => {
    expect(rigTriangles(rabbitRig())).toBeLessThanOrEqual(700);
    expect(rigTriangles(deerRig())).toBeLessThanOrEqual(1100);
    expect(tris(parentOwl.body().geo)).toBeLessThanOrEqual(380);
    expect(tris(foxGeometry(false).geo)).toBeLessThanOrEqual(1200);
  });

  it('builds the rabbit and deer on the quadruped skeleton, every vertex weighted 1 to the one bone its piece rides', () => {
    const names = QUADRUPED_BONES.map(([n]) => n);
    for (const [k, build] of Object.entries(RIGS)) {
      const r: RigidBody = build();
      for (const [n, parent] of QUADRUPED_BONES) expect(r.bones.find((b) => b.name === n)?.parent ?? null, `${k} ${n}`).toBe(parent);
      expect(r.bones.filter((b) => b.name.startsWith('tail_')).length, k).toBeGreaterThanOrEqual(2);
      expect(r.bones.every((b) => names.includes(b.name) || b.name.startsWith('tail_')), k).toBe(true);
      for (const g of [r.geo, r.hull]) {
        if (!g) continue;
        const w = g.getAttribute('skinWeight');
        const idx = g.getAttribute('skinIndex');
        for (let i = 0; i < w.count; i++) {
          expect([w.getX(i), w.getY(i), w.getZ(i), w.getW(i)]).toEqual([1, 0, 0, 0]);
          expect(idx.getX(i)).toBeLessThan(r.bones.length);
        }
      }
    }
  });

  it('gives the rabbit four legs: a foreleg and paw, and a haunch, shank and long foot each side, one piece per bone', () => {
    const r = rabbitRig();
    const idx = r.geo.getAttribute('skinIndex');
    const on = new Set<string>();
    for (let i = 0; i < idx.count; i++) on.add(r.bones[idx.getX(i)]?.name ?? '');
    for (const s of ['r', 'l']) for (const b of ['fore_upper', 'fore_lower', 'hind_upper', 'hind_lower']) expect(on.has(`${b}_${s}`), `${b}_${s}`).toBe(true);
    expect(on.has('hind')).toBe(true);
  });

  it('winds lofted surfaces outward so their faces are lit from outside', () => {
    const g = loft([[0, 0, 0, 0.1, 0.1], [0.2, 0, 0, 0.12, 0.1], [0.4, 0, 0, 0.05, 0.05]], 6, lin(0x808080));
    const pos = g.getAttribute('position');
    const nor = g.getAttribute('normal');
    let outward = 0;
    for (let i = 0; i < pos.count; i++) if (pos.getY(i) * nor.getY(i) + pos.getZ(i) * nor.getZ(i) + (pos.getX(i) - 0.2) * nor.getX(i) > 0) outward++;
    expect(outward).toBe(pos.count);
  });

  it('holds a galloping paw still on the ground through the stance (no slide, no float) at the speed cap', () => {
    const v = 16;
    const S = 1.9;
    const hz = foxGaitHz(v);
    const duty = foxDuty(v);
    const travel = (v / S) * (duty / hz);
    const g = FOX_LIMB.fore;
    const crouch = crouchFor(travel, g.x0, FOX_REACH.fore, g.l1 + g.l2, 0);
    const P = { x: 0, lift: 0, swing: 0, stance: true };
    const L = { a: 0, k: 0 };
    // Rebuild the paw from the solved angles: world x (hip offset + body travel) and height must hold still.
    const paw = (u: number): [number, number] => {
      pawPath(u, duty, travel, P);
      legIK(g.x0 + P.x, -(FOX_REACH.fore - crouch), g.l1, g.l2, 1, L);
      const x = g.l1 * Math.sin(L.a) + g.l2 * Math.sin(L.a + L.k);
      const y = -g.l1 * Math.cos(L.a) - g.l2 * Math.cos(L.a + L.k);
      return [x + (travel * u) / duty, y];
    };
    const [x0, y0] = paw(0);
    for (const u of [0.25, 0.5, 0.75, 0.99].map((k) => k * duty)) {
      const [x, y] = paw(u);
      expect(x).toBeCloseTo(x0, 3);
      expect(y).toBeCloseTo(y0, 3);
    }
    expect(pawPath(duty + (1 - duty) / 2, duty, travel, P).lift).toBeCloseTo(1, 6);
  });

  it('reproduces the hind rest pose from its rest paw position', () => {
    const g = FOX_LIMB.hind;
    const L = legIK(g.x0, -FOX_REACH.hind, g.l1, g.l2, 1, { a: 0, k: 0 });
    expect(L.a).toBeCloseTo(FOX_SKELETON_3D.FOX_HOCK.up, 4);
    expect(L.k).toBeCloseTo(FOX_SKELETON_3D.FOX_HOCK.lo, 4);
  });

  it('caps the gallop cadence so stride length carries top speed, and slows the cycle with the ground speed', () => {
    expect(foxGaitHz(16)).toBeLessThanOrEqual(ACTOR_ART.MOTION.fox.hzMax);
    expect(foxGaitHz(16) - foxGaitHz(14)).toBeLessThan(0.05);
    expect(foxGaitHz(16 * 0.45)).toBeLessThan(foxGaitHz(16) - 0.5);
  });

  it('scales the landing squash with the impact speed', () => {
    expect(landSquash(16, 0)).toBeGreaterThan(2 * landSquash(6, 0));
    expect(landSquash(30, 0)).toBeCloseTo(landSquash(16, 0), 6);
  });

  it('hops a running rabbit at about 4 Hz and strides a deer so its hooves keep pace with the ground', () => {
    expect(2 * followerHz(FOLLOWER_MOTION.rabbit.cadence, 7.5)).toBeGreaterThan(3.7);
    expect(2 * followerHz(FOLLOWER_MOTION.rabbit.cadence, 7.5)).toBeLessThan(4.5);
    const d = FOLLOWER_MOTION.deer;
    const hz = followerHz(d.cadence, 5);
    const Sa = 1.9 * 1.5 * d.scale;
    expect(hz * (d.strideM ?? 0) * Sa * followerStride(5, hz, d.strideM, Sa)).toBeCloseTo(5, 6);
  });

  it('keeps the whole owlet rig (body, head, beak) within 240 triangles and the parent with wings within 640', () => {
    const rig = (b: typeof parentOwl): number => {
      let n = tris(b.body().geo);
      for (const l of b.limbs()) n += l.anchors.length * (tris(l.geo) + (l.lower ? tris(l.lower.geo) : 0));
      return n;
    };
    expect(rigTriangles(owletRig())).toBeLessThanOrEqual(240);
    expect(rig(parentOwl)).toBeLessThanOrEqual(640);
  });

  it('draws the deer taller than the fox shoulder and behind the gameplay plane', () => {
    const geo = deerRig().geo;
    geo.computeBoundingBox();
    expect(geo.boundingBox?.max.y).toBeGreaterThan(0.8);
    for (const z of FOLLOWER_MOTION.deer.lanes) expect(z).toBeLessThan(-0.5);
  });

  it('stands carried owlets upright with their heads clear above the fox back line (y 0.62)', () => {
    const top = FOLLOWER_MOTION.owlet.top;
    for (const seat of RIDE_SEATS) {
      expect(seat.y).toBeGreaterThanOrEqual(0.5);
      expect(seat.y + top * seat.scale).toBeGreaterThan(0.74);
    }
  });

  it('opens the calling owlet beak on the call beat and closes it between calls', () => {
    const out = { stretch: 1, lean: 0, headPitch: 0, call: 0 };
    expect(callPose(0, out).call).toBe(0);
    expect(callPose(OWL_MOTION_3D.CALL_OPEN_S + 0.08, out).call).toBeGreaterThan(0.8);
    expect(out.stretch).toBeGreaterThan(1);
    expect(callPose(1.1, out).call).toBe(0);
  });
});

describe('swoopPose', () => {
  it('glides in from high behind, picks the owlet at 0.5 s and climbs away', () => {
    const start = swoopPose(0, OWLET.SWOOP_S, false);
    expect(start.py).toBeGreaterThan(5);
    expect(start.pz).toBeLessThan(0);
    expect(swoopPose(0.45, OWLET.SWOOP_S, false).pick).toBe(0);
    expect(swoopPose(0.65, OWLET.SWOOP_S, false).pick).toBe(1);
    const end = swoopPose(OWLET.SWOOP_S, OWLET.SWOOP_S, false);
    expect(end.px).toBeGreaterThan(4);
    expect(end.parent).toBe(0);
  });

  it('flaps the parent wings during the swoop', () => {
    const flaps = [0.7, 0.8, 0.9, 1.0].map((t) => swoopPose(t, OWLET.SWOOP_S, false).flap);
    expect(Math.max(...flaps) - Math.min(...flaps)).toBeGreaterThan(0.5);
  });

  it('plays the climb-out beat inside the swoop, continuous from the power beat with no step over 5° per 60 Hz frame across the switch (P17, decision 21)', () => {
    const switchT = OWL_MOTION_3D.PICK_S + ACTOR_ART.OWL_WING.holdS + OWL_MOTION_3D.BEAT_S;
    expect(switchT).toBeLessThan(OWLET.SWOOP_S);
    const at = (t: number): number => swoopPose(t, OWLET.SWOOP_S, false).flap / DEG;
    // Fine steps: the angle is continuous at the switch (no snap hidden between frames).
    for (let t = switchT - 0.02; t < switchT + 0.02; t += 0.001) expect(Math.abs(at(t + 0.001) - at(t))).toBeLessThan(1);
    // The 60 Hz frame that spans the switch, at every phase offset (the beat's own speed either side is the saved motion).
    for (let t = switchT - 1 / 60; t <= switchT; t += 1 / 600) expect(Math.abs(at(t + 1 / 60) - at(t))).toBeLessThanOrEqual(5);
    // The climb beats: its wing angle swings through the saved climb mean ± amplitude before the swoop ends.
    const climb = Array.from({ length: 20 }, (_, i) => at(switchT + 0.1 + (i * (OWLET.SWOOP_S - switchT - 0.1)) / 19));
    expect(Math.max(...climb) - Math.min(...climb)).toBeGreaterThan(15);
  });

  it('holds the wings fully spread through the pickup so the leading edge reads (M96-10)', () => {
    for (const t of [0.4, 0.5, 0.6]) expect(swoopPose(t, OWLET.SWOOP_S, false).flap).toBe(0);
  });

  it('has no arc in reduced motion: the parent fades in beside the owlet (never shrinks), then both fade', () => {
    const mid = swoopPose(0.4, OWLET.SWOOP_S, true);
    expect(mid.py).toBe(0);
    expect(mid.parent).toBe(1);
    expect(swoopPose(0.1, OWLET.SWOOP_S, true).parent).toBeGreaterThan(0);
    expect(swoopPose(0.1, OWLET.SWOOP_S, true).parent).toBeLessThan(1);
    expect(swoopPose(1, OWLET.SWOOP_S, true).owlet).toBe(0);
  });
});

describe('airborne state and bank pitch', () => {
  it('holds the take-off speed in the air and starts the touchdown squash on landing', () => {
    const m: AirState = { air: 0, jump: 0.5, airVy: 0, landT: 9 };
    for (let i = 0; i < 30; i++) stepAir(m, true, -10, 1 / 60);
    expect(m.air).toBe(1);
    expect(landDrop(m, 1)).toBe(0);
    stepAir(m, false, 0, 1 / 60);
    expect(m.airVy).toBe(-10);
    expect(landDrop(m, 1)).toBeCloseTo(landSquash(10, 0));
  });

  it('clamps the body pitch at a stream bank only once the bank blend is in', () => {
    expect(wadePitch(0.8, 0)).toBe(0.8);
    expect(wadePitch(0.8, 1)).toBeCloseTo(ACTOR_ART.MOTION.wade.pitchMax);
    expect(wadePitch(-0.8, 1)).toBeCloseTo(-ACTOR_ART.MOTION.wade.pitchMax);
  });
});

describe('carried ember halo (M96-4: a glint at the mouth, not a ball on the face)', () => {
  // Visible glow: where the soft card's (1 − r²)² falloff × α stays above 5%; the fox head is 0.26 long (back of skull → nose).
  const visible = (side: number, a: number): number => side * Math.sqrt(1 - Math.sqrt(0.05 / a));

  it('keeps the fresh halo smaller than the fox head', () => {
    expect(visible(emberHaloSide(1, false), FIRE_ART.EMBER_CARRY.haloA)).toBeLessThan(0.26);
  });

  it('shrinks the halo when the ember is fading so the two states read apart', () => {
    expect(emberHaloSide(1, true)).toBeLessThan(0.7 * emberHaloSide(1, false));
  });
});

describe('carried ember and owlet render limits (M4.96 QA: M96-4, M96-10)', () => {
  it('draws the carried-ember halo behind the head at about 0.8 r with alpha at most 0.45 in every state', () => {
    const E = FIRE_ART.EMBER_CARRY;
    expect(E.haloZ).toBeLessThan(0);
    expect(E.haloK).toBeCloseTo(0.8, 5);
    for (const a of [E.haloA, E.haloAFade, E.haloARfFade]) expect(a).toBeLessThanOrEqual(0.45);
  });

  it('renders the owlet 1.3× larger than before (1/1.5) without changing the parent owl size', () => {
    expect(FOLLOWER_MOTION.owlet.scale).toBeCloseTo(1.3 / 1.5, 6);
    expect(FOLLOWER_MOTION['parent-owl'].scale).toBeCloseTo((1 / 1.5) * 2.2, 6);
  });
});

// pm-spec criterion 22: the ActorBuilder motion fields as they were at b631926 (literals, not the config they read).
// Cadence, air pose and rim lift are references to ACTOR_ART, whose file is unchanged since b631926.
describe('FOLLOWER_MOTION equals the pre-M9 ActorBuilder snapshot (b631926)', () => {
  const owletRow = { scale: 1.3 / 1.5, hop: 0.02, squash: true, lanes: [0.3], top: 0.32, foldDrop: 0 };
  it.each([
    ['rabbit', { scale: 1, hop: 0.12, squash: true, lanes: [0.3, -0.3, 0.5, -0.1, 0.2, -0.4], top: 0.3, foldDrop: 0 }],
    ['deer', { scale: 1 / 1.5, hop: 0.025, squash: false, lanes: [-0.55, -0.75], top: 1.2121286541724774, foldDrop: 0.36, strideM: 0.9133834148534372 }],
    ['owlet', owletRow],
    ['parent-owl', { ...owletRow, scale: (1 / 1.5) * 2.2 }],
  ] as const)('keeps the %s motion values', (id, want) => {
    const spec = FOLLOWER_MOTION[id];
    for (const [k, v] of Object.entries(want)) {
      if (typeof v === 'number') expect(spec[k as keyof typeof spec], k).toBeCloseTo(v, 12);
      else expect(spec[k as keyof typeof spec], k).toEqual(v);
    }
    if (id !== 'deer') expect(spec.strideM, 'hoppers and owls have no stride').toBeUndefined();
  });

  it('keeps each follower look row and its config references', () => {
    const { rabbit, deer, owlet, 'parent-owl': parent } = FOLLOWER_MOTION;
    expect(rabbit.look).toEqual({ contour: 'small', coat: 0xd8c8b0, length: 0.38, lift: ACTOR_ART.LOOK.liftBy.rabbit, senseW: 0.6 });
    expect(deer.look).toEqual({ contour: 'large', coat: 0xc9a27a, length: 0.9, lift: ACTOR_ART.LOOK.liftBy.deer, senseW: 0.6 });
    expect(owlet.look).toEqual({ contour: 'small', coat: 0x7a6a58, length: 0.22, lift: ACTOR_ART.LOOK.liftBy.owlet, senseW: 0.5 });
    expect(parent.look).toEqual({ contour: 'large', coat: ACTOR_ART.LOOK.parentCoat, length: 1 });
    for (const id of ['rabbit', 'deer', 'owlet'] as const) {
      expect(FOLLOWER_MOTION[id].cadence, id).toBe(ACTOR_ART.MOTION.cadence[id]);
      expect(FOLLOWER_MOTION[id].air, id).toBe(ACTOR_ART.MOTION.air[id]);
    }
    expect([owlet.parent, rabbit.parent, deer.parent, parent.parent]).toEqual(['parent-owl', undefined, undefined, undefined]);
  });
});
