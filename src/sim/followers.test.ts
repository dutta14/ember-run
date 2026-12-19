import { FOLLOWER, LAYER } from '../config';
import { FireGrid } from './fire';
import { commitLine, createFollowers, stepFollowers, type FollowerState } from './followers';
import { createFox, moveFox, type FoxState } from './fox';
import { createRng } from './rng';
import { flatTerrain, press, setColumn } from './testHelpers';
import type { Terrain } from './terrain';
import { NO_INPUT, type GameEvent } from './types';

const DT = 1 / 60;

interface Rig {
  t: Terrain;
  fire: FireGrid;
  fox: FoxState;
  f: FollowerState;
  events: GameEvent[];
  arrivals: number[];
  time: number;
  step(moveFoxToo?: boolean): void;
}

function rig(spawns: number[], foxX = 20, dense: [number, number] | null = null): Rig {
  const t = flatTerrain();
  if (dense) for (let c = dense[0]; c < dense[1]; c++) setColumn(t, c, { shrub: 0.7, canopy: 0.9 });
  t.rabbitSpawns.length = 0;
  t.rabbitSpawns.push(...spawns);
  const fire = new FireGrid(t);
  fire.setWindow(-60, 380);
  const rng = createRng(1);
  const r: Rig = {
    t,
    fire,
    fox: createFox(t, foxX),
    f: createFollowers(),
    events: [],
    arrivals: [],
    time: 0,
    step(moveFoxToo = true) {
      r.time += DT;
      if (moveFoxToo) moveFox(r.fox, NO_INPUT, r.t, DT, r.events);
      r.fire.step(DT, 2.5, 1, rng, 0);
      stepFollowers(r.f, r.fox, r.t, r.fire, 2.5, r.time, DT, r.events, () => ({ x0: 150, x1: 156, waterY: -0.6 }), (id) => r.arrivals.push(id));
    },
  };
  return r;
}

describe('followers', () => {
  it('recruits an idle rabbit when the fox runs past it', () => {
    const r = rig([30]);
    for (let i = 0; i < 120; i++) r.step();
    expect(r.events).toContainEqual({ type: 'followerJoined', id: 1 });
    expect(r.f.line).toEqual([1]);
  });

  it('keeps followers trailing behind the fox along its path', () => {
    const r = rig([30]);
    for (let i = 0; i < 300; i++) r.step();
    const rabbit = r.f.rabbits[0];
    expect(rabbit?.state).toBe('following');
    expect(rabbit?.x).toBeLessThan(r.fox.x);
    expect(r.fox.x - (rabbit?.x ?? 0)).toBeLessThan(6);
  });

  it('caps the line at six and says so once per extra rabbit', () => {
    const r = rig([25, 26, 27, 28, 29, 30, 31]);
    for (let i = 0; i < 120; i++) r.step();
    expect(r.f.line).toHaveLength(FOLLOWER.MAX_LINE);
    expect(r.events.filter((e) => e.type === 'lineFull')).toHaveLength(1);
  });

  it('scatters a follower that stays in the flames too long', () => {
    const r = rig([22], 22, [15, 30]);
    r.step(false);
    expect(r.f.line).toHaveLength(1);
    const rabbit = r.f.rabbits[0];
    if (!rabbit) throw new Error('missing rabbit');
    for (let c = 19; c < 26; c++) {
      r.fire.ignite(c, LAYER.GROUND);
      r.fire.ignite(c, LAYER.SHRUB);
      r.fire.ignite(c, LAYER.CANOPY);
    }
    for (let i = 0; i < 60; i++) r.step(false);
    expect(r.events).toContainEqual({ type: 'followerScattered', id: 1 });
    expect(r.f.line).toHaveLength(0);
  });

  it('lets an idle rabbit flee when fire reaches it before the fox does', () => {
    const r = rig([100], 20, [95, 106]);
    for (let c = 98; c < 103; c++) {
      r.fire.ignite(c, LAYER.GROUND);
      r.fire.ignite(c, LAYER.SHRUB);
      r.fire.ignite(c, LAYER.CANOPY);
    }
    r.fire.setWindow(-60, 380);
    r.fox.x = 90;
    r.step(false);
    r.step(false);
    expect(r.events).toContainEqual({ type: 'idleFled', id: 1 });
  });

  it('leads followers back into the fire when the fox walks back, and they scatter', () => {
    const r = rig([42], 40, [10, 34]);
    r.step(false);
    expect(r.f.line).toEqual([1]);
    for (let c = 20; c < 30; c++) {
      r.fire.ignite(c, LAYER.GROUND);
      r.fire.ignite(c, LAYER.SHRUB);
      r.fire.ignite(c, LAYER.CANOPY);
    }
    for (let i = 0; i < 6 * 60 && r.f.line.length > 0; i++) {
      r.time += DT;
      moveFox(r.fox, press({ left: true }), r.t, DT, r.events);
      r.fire.step(DT, 2.5, 1, createRng(1), 0);
      stepFollowers(r.f, r.fox, r.t, r.fire, 2.5, r.time, DT, r.events, () => null, () => {});
    }
    expect(r.events).toContainEqual({ type: 'followerScattered', id: 1 });
    expect(r.f.rabbits[0]?.state).toBe('scattered');
  });

  it('loses a committed rabbit that scatters before reaching the refuge', () => {
    const r = rig([30]);
    while (r.fox.x < 40) r.step();
    commitLine(r.f, 0, r.time);
    const rabbit = r.f.rabbits[0];
    if (!rabbit) throw new Error('missing rabbit');
    for (let c = Math.floor(rabbit.x) - 3; c < Math.floor(rabbit.x) + 3; c++) {
      setColumn(r.t, c, { shrub: 0.7, canopy: 0.9 });
    }
    const fire = new FireGrid(r.t);
    fire.setWindow(-60, 380);
    for (let c = Math.floor(rabbit.x) - 3; c < Math.floor(rabbit.x) + 3; c++) {
      fire.ignite(c, LAYER.GROUND);
      fire.ignite(c, LAYER.SHRUB);
      fire.ignite(c, LAYER.CANOPY);
    }
    r.fire = fire;
    r.fox.vx = 0;
    for (let i = 0; i < 60; i++) r.step(false);
    expect(rabbit.state).toBe('scattered');
    expect(r.arrivals).toEqual([]);
  });

  it('sends committed rabbits into the refuge, where they shelter', () => {
    const r = rig([30]);
    while (r.fox.x < 153) r.step();
    expect(commitLine(r.f, 0, r.time)).toBe(1);
    r.fox.vx = 0;
    for (let i = 0; i < 120; i++) r.step(false);
    expect(r.arrivals).toEqual([0]);
    expect(r.f.rabbits[0]?.state).toBe('sheltered');
    expect(r.f.line).toHaveLength(0);
  });
});
