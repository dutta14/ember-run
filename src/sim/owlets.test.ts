import { PINE_FIRE } from '../biomes/pine/fire';
import { OWLET } from '../config/rules/animals';
import { LAYER } from '../config/rules/engine';
import { FireGrid } from './fire';
import { createFollowers, type FollowerState } from './followers';
import { createOwletState, owletCandidates, stepOwlets, type OwletState } from './owlets';
import { flatTerrain } from './testHelpers';
import type { Terrain } from './terrain';
import type { GameEvent } from './types';

interface Rig {
  t: Terrain;
  fire: FireGrid;
  f: FollowerState;
  s: OwletState;
  events: GameEvent[];
}

/** Flat strip with a tree every 4 m from x = 20. */
function rig(seed = 1): Rig {
  const t = flatTerrain();
  for (let c = 20; c < 380; c += 4) {
    t.trees.push({ x: c + 0.5, col: c, height: 8, trunkW: 0.4 });
    t.treeAt[t.idx(c)] = t.trees.length;
    t.canopyFuel[t.idx(c)] = 0.8;
  }
  const fire = new FireGrid(t, PINE_FIRE);
  fire.setWindow(-60, 380);
  return { t, fire, f: createFollowers(), s: createOwletState(seed), events: [] };
}

function step(r: Rig, distance: number, foxX: number, frontX: number, time: number): void {
  stepOwlets(r.s, { followers: r.f, terrain: r.t, fire: r.fire, distance, foxX, wildFrontX: frontX, time, events: r.events });
}

describe('owlet scheduler (A2)', () => {
  it('places nothing before 250 m', () => {
    const r = rig();
    for (let t = 0; t < 200; t += 1) step(r, OWLET.FROM_M - 1, 200, 150, t);
    expect(r.f.rabbits).toHaveLength(0);
  });

  it('places a calling owlet at an unburnt tree 8–30 m ahead of the front and ≥ 6 m behind the fox', () => {
    const r = rig();
    step(r, OWLET.FROM_M, 200, 150, 10);
    const o = r.f.rabbits[0];
    expect(o?.kind).toBe('owlet');
    expect(o?.state).toBe('idle');
    const x = o?.x ?? 0;
    expect(x).toBeGreaterThanOrEqual(158);
    expect(x).toBeLessThanOrEqual(181);
    expect(x).toBeLessThanOrEqual(200 - 6 + 1);
    expect(r.t.treeAtCol(Math.floor(x))).not.toBeNull();
    expect(r.events).toContainEqual({ type: 'owletCalling', id: o?.id, x, behind: 200 - x, species: 'owlet' });
  });

  it('never places one ahead of the fox; retries next tick when no tree qualifies', () => {
    const r = rig();
    step(r, 300, 160, 150, 10); // fox only 10 m ahead of the front: no candidate
    expect(r.f.rabbits).toHaveLength(0);
    step(r, 300, 200, 150, 10 + 1 / 60);
    expect(r.f.rabbits).toHaveLength(1);
  });

  it('spaces placements 45–75 s apart', () => {
    const r = rig();
    const times: number[] = [];
    for (let t = 0; t < 400; t += 0.5) {
      const before = r.f.rabbits.length;
      step(r, 300, 200, 150, t);
      if (r.f.rabbits.length > before) times.push(t);
    }
    expect(times.length).toBeGreaterThanOrEqual(5);
    for (let i = 1; i < times.length; i++) {
      const gap = (times[i] ?? 0) - (times[i - 1] ?? 0);
      expect(gap).toBeGreaterThanOrEqual(OWLET.EVERY_MIN_S);
      expect(gap).toBeLessThanOrEqual(OWLET.EVERY_MAX_S + 0.5);
    }
  });

  it('skips trees whose canopy has burnt', () => {
    const r = rig();
    r.fire.ignite(160, LAYER.CANOPY);
    expect(owletCandidates(r.t, r.fire, 150, 200)).not.toContain(160);
    expect(owletCandidates(r.t, r.fire, 150, 200)).toContain(164);
  });

  it('is deterministic per seed', () => {
    const a = rig(7);
    const b = rig(7);
    for (let t = 0; t < 300; t += 0.5) {
      step(a, 300, 200, 150, t);
      step(b, 300, 200, 150, t);
    }
    expect(a.f.rabbits.map((o) => o.x)).toEqual(b.f.rabbits.map((o) => o.x));
  });

  it('lets a parent fetch an owlet the fire reaches first: neutral, not scattered', () => {
    const r = rig();
    step(r, 300, 200, 150, 10);
    const o = r.f.rabbits[0];
    if (!o) throw new Error('no owlet');
    r.fire.ignite(Math.floor(o.x), LAYER.GROUND);
    step(r, 300, 200, 150, 11);
    expect(o.state).toBe('fetched');
    expect(r.events).toContainEqual({ type: 'owletRescuedByParent', id: o.id, x: o.x, species: 'owlet' });
    expect(r.events.some((e) => e.type === 'followerScattered' || e.type === 'idleFled')).toBe(false);
  });

  it('does not touch an owlet the fox already carries', () => {
    const r = rig();
    step(r, 300, 200, 150, 10);
    const o = r.f.rabbits[0];
    if (!o) throw new Error('no owlet');
    o.state = 'carried';
    r.fire.ignite(Math.floor(o.x), LAYER.GROUND);
    step(r, 300, 200, 150, 11);
    expect(o.state).toBe('carried');
  });
});
