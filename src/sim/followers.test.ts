import { PINE_FIRE } from '../biomes/pine/fire';
import { FOLLOWER } from '../config/rules/animals';
import { LAYER } from '../config/rules/engine';
import { FireGrid } from './fire';
import { addAnimal, commitLine, createFollowers, dismountCarried, hasAnimals, shelteredWeight, stepFollowers, summarize, type FollowerState } from './followers';
import { createFox, moveFox, type FoxState } from './fox';
import { createRng } from '../kernel/rng';
import { SPECIES, type Species } from './species';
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

function rig(spawns: number[], foxX = 20, dense: [number, number] | null = null, zone = { x0: 150, x1: 156, waterY: -0.6 }): Rig {
  const t = flatTerrain();
  if (dense) for (let c = dense[0]; c < dense[1]; c++) setColumn(t, c, { shrub: 0.7, canopy: 0.9 });
  t.rabbitSpawns.length = 0;
  t.rabbitSpawns.push(...spawns);
  const fire = new FireGrid(t, PINE_FIRE);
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
      stepFollowers(r.f, r.fox, r.t, r.fire, 2.5, r.time, DT, r.events, () => zone, (id) => r.arrivals.push(id));
    },
  };
  return r;
}

describe('followers', () => {
  it('recruits an idle rabbit when the fox runs past it', () => {
    const r = rig([30]);
    for (let i = 0; i < 120; i++) r.step();
    expect(r.events).toContainEqual({ type: 'followerJoined', id: 1, species: 'rabbit' });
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
    expect(r.events).toContainEqual({ type: 'followerScattered', id: 1, species: 'rabbit' });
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
    expect(r.events).toContainEqual({ type: 'followerScattered', id: 1, species: 'rabbit' });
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
    const fire = new FireGrid(r.t, PINE_FIRE);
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

  it('shelters committed animals only inside a rock’s crack mouth, however far the fox runs on, and keeps them there', () => {
    const mouth = { x0: 158, x1: 162, waterY: 0 };
    const r = rig([30, 34, 38], 20, null, mouth);
    while (r.fox.x < 150) r.step();
    expect(commitLine(r.f, 0, r.time)).toBe(3);
    for (let i = 0; i < 600; i++) {
      r.step();
      for (const a of r.f.rabbits) if (a.state === 'committed') expect(a.x < mouth.x0 || a.x >= mouth.x1).toBe(true);
    }
    expect(r.fox.x).toBeGreaterThan(mouth.x1 + 20);
    expect(r.f.rabbits.map((a) => a.state)).toEqual(['sheltered', 'sheltered', 'sheltered']);
    for (const a of r.f.rabbits) {
      expect(a.x).toBeGreaterThanOrEqual(mouth.x0);
      expect(a.x).toBeLessThan(mouth.x1);
    }
  });
});

describe('followers: species (M4)', () => {
  function heatAround(r: Rig, x: number): void {
    for (let c = Math.floor(x) - 1; c <= Math.floor(x) + 1; c++) {
      setColumn(r.t, c, { shrub: 0.25 });
    }
    const fire = new FireGrid(r.t, PINE_FIRE);
    fire.setWindow(-60, 380);
    for (let c = Math.floor(x) - 1; c <= Math.floor(x) + 1; c++) {
      fire.ignite(c, LAYER.GROUND);
      fire.ignite(c, LAYER.SHRUB);
    }
    r.fire = fire;
  }

  it('in the same heat that scatters a rabbit, a deer in the same slot stays', () => {
    const run = (kind: 'rabbit' | 'deer'): string => {
      const r = rig([]);
      addAnimal(r.f, kind, 22, 0, 0);
      r.fox.x = 22;
      r.step(false);
      heatAround(r, 22);
      for (let i = 0; i < 60; i++) r.step(false);
      return r.f.rabbits[0]?.state ?? 'missing';
    };
    expect(run('rabbit')).toBe('scattered');
    expect(run('deer')).toBe('following');
  });

  it('spawns deer from the terrain deer list and lets them join like rabbits', () => {
    const r = rig([]);
    r.t.deerSpawns.length = 0;
    r.t.deerSpawns.push(30);
    for (let i = 0; i < 120; i++) r.step();
    expect(r.f.rabbits[0]?.kind).toBe('deer');
    expect(r.events).toContainEqual({ type: 'followerJoined', id: 1, species: 'deer' });
  });

  it('refuses a third deer with a species-cap lineFull, once', () => {
    const r = rig([]);
    r.t.deerSpawns.length = 0;
    r.t.deerSpawns.push(25, 27, 29);
    for (let i = 0; i < 120; i++) r.step();
    expect(r.f.line).toHaveLength(2);
    const full = r.events.filter((e) => e.type === 'lineFull');
    expect(full).toEqual([{ type: 'lineFull', id: 3, species: 'deer', cap: 'species' }]);
  });

  it('carries an owlet on the fox: off the line, never scattering', () => {
    const r = rig([]);
    addAnimal(r.f, 'owlet', 22, 0, 0);
    r.fox.x = 22;
    r.step(false);
    const o = r.f.rabbits[0];
    expect(o?.state).toBe('carried');
    expect(r.f.carried).toEqual([o?.id]);
    expect(r.f.line).toHaveLength(0);
    expect(r.events).toContainEqual({ type: 'followerCarried', id: o?.id, species: 'owlet' });
    heatAround(r, 22);
    for (let i = 0; i < 120; i++) r.step(false);
    expect(o?.state).toBe('carried');
    expect(o?.x).toBe(r.fox.x);
  });

  it('takes no third owlet; it keeps calling', () => {
    const r = rig([]);
    for (const x of [21, 22, 23]) addAnimal(r.f, 'owlet', x, 0, 0);
    r.fox.x = 22;
    r.step(false);
    expect(r.f.carried).toHaveLength(2);
    expect(r.f.rabbits[2]?.state).toBe('idle');
    expect(r.events.filter((e) => e.type === 'lineFull')).toHaveLength(1);
  });

  it('dismounts carried owlets into the refuge the line commits to, without a line', () => {
    const r = rig([]);
    while (r.fox.x < 152) r.step();
    addAnimal(r.f, 'owlet', r.fox.x, 0, r.time);
    r.fox.vx = 0;
    r.step(false);
    expect(hasAnimals(r.f)).toBe(true);
    expect(dismountCarried(r.f, 0, r.time)).toBe(1);
    expect(r.f.carried).toHaveLength(0);
    r.step(false);
    expect(r.arrivals).toEqual([0]);
    expect(r.f.rabbits[0]?.state).toBe('sheltered');
    expect(shelteredWeight(r.f, 0)).toBe(2.5);
  });

  it('summarizes the line per species, the carried count and the nearest idle animal', () => {
    const r = rig([]);
    addAnimal(r.f, 'deer', 21, 0, 0);
    addAnimal(r.f, 'owlet', 22, 0, 0);
    addAnimal(r.f, 'rabbit', 60, 0, 0);
    r.fox.x = 22;
    r.step(false);
    const s = summarize(r.f, r.fox.x);
    expect(s.line).toEqual({ rabbit: 0, deer: 1, owlet: 0 });
    expect(s.carried).toEqual({ rabbit: 0, deer: 0, owlet: 1 });
    expect(s.nearestIdle.rabbit).toBeCloseTo(60 - r.fox.x);
    expect(s.nearestIdle.owlet).toBeNull();
  });
});

describe('followers: wading (M4.9)', () => {
  /** One step of a committed animal chasing the fox from 40 m behind, in water or on dry ground. */
  function stride(kind: Species, wet: boolean): number {
    const r = rig([], 90);
    if (wet) for (let c = 40; c < 60; c++) setColumn(r.t, c, { water: true });
    const a = addAnimal(r.f, kind, 50, 0, 0);
    a.state = 'committed';
    r.step(false);
    return a.x - 50;
  }

  it('slows a catching-up animal in water by its species multiplier', () => {
    const dry = FOLLOWER.MAX_SPEED * DT;
    expect(stride('rabbit', false)).toBeCloseTo(dry, 5);
    expect(stride('rabbit', true)).toBeCloseTo(dry * SPECIES.rabbit.water, 5);
    expect(stride('deer', true)).toBeCloseTo(dry * SPECIES.deer.water, 5);
  });
});
