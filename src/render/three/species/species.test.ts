import { Euler, type BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { OWLET } from '../../../config';
import { SPECIES_ORDER } from '../../../sim/species';
import { fox } from './fox';
import { lin, loft, plantedLeg } from './kit';
import { ACTOR_BUILDERS, CALL_OPEN_S, callPose, parentOwl, restPose, RIDE_SEATS, swoopPose } from '.';

const tris = (g: BufferGeometry): number => (g.index ? g.index.count : g.getAttribute('position').count) / 3;

describe('species render table', () => {
  it('has a builder for every species in the sim table', () => {
    for (const k of SPECIES_ORDER) expect(ACTOR_BUILDERS[k]).toBeDefined();
  });

  it('keeps each body within the design-spec triangle budget', () => {
    const budget = { rabbit: 1000, deer: 620, owlet: 200 } as const;
    for (const k of SPECIES_ORDER) {
      const sh = ACTOR_BUILDERS[k].body();
      expect(tris(sh.geo), k).toBeLessThanOrEqual(budget[k]);
    }
    expect(tris(parentOwl.body().geo)).toBeLessThanOrEqual(380);
  });

  it('keeps the M4.5 fox within 1200 triangles and the whole rabbit (body and ears) within 380', () => {
    expect(tris(fox.body().geo)).toBeLessThanOrEqual(1200);
    const r = ACTOR_BUILDERS.rabbit;
    let n = tris(r.body().geo);
    for (const l of r.limbs()) n += l.anchors.length * tris(l.geo);
    expect(n).toBeLessThanOrEqual(380);
  });

  it('winds lofted surfaces outward so their faces are lit from outside', () => {
    const g = loft([[0, 0, 0, 0.1, 0.1], [0.2, 0, 0, 0.12, 0.1], [0.4, 0, 0, 0.05, 0.05]], 6, lin(0x808080));
    const pos = g.getAttribute('position');
    const nor = g.getAttribute('normal');
    let outward = 0;
    for (let i = 0; i < pos.count; i++) if (pos.getY(i) * nor.getY(i) + pos.getZ(i) * nor.getZ(i) + (pos.getX(i) - 0.2) * nor.getX(i) > 0) outward++;
    expect(outward).toBe(pos.count);
  });

  it('holds a planted paw still through the stance so the foot does not slide', () => {
    const reach = 0.3;
    const travel = 0.12;
    const duty = 0.5;
    const out = { a: 0, lift: 0 };
    // Paw x relative to the hip plus the body's travel since footfall must stay constant during stance.
    const ground = (u: number): number => reach * Math.sin(plantedLeg(u, duty, travel, reach, out).a) + (travel * u) / duty;
    const x0 = ground(0);
    for (const u of [0.1, 0.25, 0.4, 0.49]) expect(ground(u)).toBeCloseTo(x0, 6);
    expect(plantedLeg(0.75, duty, travel, reach, out).lift).toBeCloseTo(1, 6);
  });

  it('keeps the whole owlet rig (body, head, beak) within 240 triangles and the parent with wings within 640', () => {
    const rig = (b: typeof parentOwl): number => {
      let n = tris(b.body().geo);
      for (const l of b.limbs()) n += l.anchors.length * (tris(l.geo) + (l.lower ? tris(l.lower.geo) : 0));
      return n;
    };
    expect(rig(ACTOR_BUILDERS.owlet)).toBeLessThanOrEqual(240);
    expect(rig(parentOwl)).toBeLessThanOrEqual(640);
  });

  it('draws the deer taller than the fox shoulder and behind the gameplay plane', () => {
    const d = ACTOR_BUILDERS.deer;
    const geo = d.body().geo;
    geo.computeBoundingBox();
    expect(geo.boundingBox?.max.y).toBeGreaterThan(0.8);
    for (const z of d.lanes) expect(z).toBeLessThan(-0.5);
  });

  it('swings the deer legs in diagonal pairs and tucks them when lying down', () => {
    const [legs] = ACTOR_BUILDERS.deer.limbs();
    if (!legs) throw new Error('deer has legs');
    const pose = (i: number, phase: number, stride: number, fold = 0): number => {
      const e = new Euler();
      legs.pose(i, { ...restPose(), phase, stride, fold }, e);
      return e.z;
    };
    const swing = (i: number): number => pose(i, Math.PI / 2, 1) - pose(i, Math.PI / 2, 0);
    expect(swing(0)).toBeCloseTo(swing(3));
    expect(swing(1)).toBeCloseTo(-swing(0));
    expect(Math.abs(swing(0))).toBeGreaterThan(0.2);
    expect(Math.abs(pose(0, 0, 1, 1))).toBeGreaterThan(0.2);
    expect(Math.abs(pose(2, 0, 1, 1))).toBeGreaterThan(1);
  });

  it('bends the deer hind hock backward at rest and keeps the whole rig within budget', () => {
    const [legs, neck] = ACTOR_BUILDERS.deer.limbs();
    const lower = legs?.lower;
    if (!legs || !lower || !neck?.lower) throw new Error('deer has jointed legs, neck and ears');
    const up = new Euler();
    const lo = new Euler();
    legs.pose(2, restPose(), up);
    lower.pose(2, 0, restPose(), lo);
    expect(up.z).toBeLessThan(0);
    expect(up.z + lo.z).toBeCloseTo(0);
    const total =
      tris(ACTOR_BUILDERS.deer.body().geo) +
      4 * (tris(legs.geo) + tris(lower.geo)) +
      tris(neck.geo) +
      2 * tris(neck.lower.geo);
    expect(total).toBeLessThanOrEqual(900);
  });

  it('stands carried owlets upright with their heads clear above the fox back line (y 0.62)', () => {
    const top = ACTOR_BUILDERS.owlet.top;
    for (const seat of RIDE_SEATS) {
      expect(seat.y).toBeGreaterThanOrEqual(0.5);
      expect(seat.y + top * seat.scale).toBeGreaterThan(0.74);
    }
  });

  it('opens the calling owlet beak on the call beat and closes it between calls', () => {
    const out = { stretch: 1, lean: 0, headPitch: 0, call: 0 };
    expect(callPose(0, out).call).toBe(0);
    expect(callPose(CALL_OPEN_S + 0.08, out).call).toBeGreaterThan(0.8);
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
    const flaps = [0.4, 0.5, 0.6, 0.7].map((t) => swoopPose(t, OWLET.SWOOP_S, false).flap);
    expect(Math.max(...flaps) - Math.min(...flaps)).toBeGreaterThan(0.5);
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
