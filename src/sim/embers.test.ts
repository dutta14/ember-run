import { PINE_FIRE } from '../biomes/pine/fire';
import { LAYER } from '../config/rules/engine';
import { EMBER } from '../config/rules/fox';
import { createEmbers, spawnDrift, stepEmbers, type EmberState } from './embers';
import { CELL_BURNING, FireGrid, KIND_BACKBURN } from './fire';
import { createFox, type FoxState } from './fox';
import { flatTerrain, setColumn } from './testHelpers';
import type { Terrain } from './terrain';
import type { GameEvent } from './types';

const DT = 1 / 60;

interface Rig {
  t: Terrain;
  fire: FireGrid;
  fox: FoxState;
  embers: EmberState;
  events: GameEvent[];
  time: number;
  step(press?: boolean): void;
}

function rig(foxX = 50): Rig {
  const t = flatTerrain();
  const fire = new FireGrid(t, PINE_FIRE);
  fire.setWindow(-60, 300);
  const r: Rig = {
    t,
    fire,
    fox: createFox(t, foxX),
    embers: createEmbers(),
    events: [],
    time: 0,
    step(press = false) {
      r.time += DT;
      stepEmbers(r.embers, r.fox, press, r.t, r.fire, r.time, DT, r.events);
    },
  };
  return r;
}

describe('embers', () => {
  it('picks up an ember automatically from flames within reach, without pressing E', () => {
    const r = rig();
    r.fire.ignite(48, LAYER.GROUND);
    r.step(false);
    expect(r.embers.carried).not.toBeNull();
    expect(r.events).toContainEqual({ type: 'emberPicked', source: 'fire' });
  });

  it('does not re-grab an ember from its own backburn right after a drop', () => {
    const r = rig();
    r.embers.carried = { life: EMBER.LIFE, fadingAnnounced: false };
    r.step(true);
    expect(r.fire.isBurning(50)).toBe(true);
    for (let i = 0; i < Math.floor(EMBER.REPICK_LOCK / DT) - 1; i++) r.step(false);
    expect(r.embers.carried).toBeNull();
    for (let i = 0; i < 3; i++) r.step(false);
    expect(r.embers.carried).not.toBeNull();
  });

  it('says there is no ember when E is pressed empty-mouthed, at most once every two seconds', () => {
    const r = rig();
    r.step(true);
    r.step(true);
    expect(r.events.filter((e) => e.type === 'noEmber')).toHaveLength(1);
    for (let i = 0; i < 125; i++) r.step(false);
    r.step(true);
    expect(r.events.filter((e) => e.type === 'noEmber')).toHaveLength(2);
  });

  it('drops the ember to light a backburn on the lowest unburned layer', () => {
    const r = rig();
    r.embers.carried = { life: EMBER.LIFE, fadingAnnounced: false };
    r.step(true);
    expect(r.embers.carried).toBeNull();
    expect(r.fire.isBurning(50)).toBe(true);
    expect(r.fire.cellKind(50, LAYER.GROUND)).toBe(KIND_BACKBURN);
    expect(r.embers.backburns).toHaveLength(1);
    expect(r.events[0]?.type).toBe('emberDropped');
  });

  it('keeps the ember when there is nothing to burn underfoot', () => {
    const r = rig();
    setColumn(r.t, 50, { ground: 0 });
    const fire = new FireGrid(r.t, PINE_FIRE);
    fire.setWindow(-60, 300);
    r.fire = fire;
    r.embers.carried = { life: EMBER.LIFE, fadingAnnounced: false };
    r.step(true);
    expect(r.embers.carried).not.toBeNull();
    expect(r.events).toContainEqual({ type: 'nothingToBurn' });
  });

  it('warns when the ember is fading and goes out when it expires', () => {
    const r = rig();
    r.embers.carried = { life: EMBER.LIFE, fadingAnnounced: false };
    for (let i = 0; i < Math.ceil(EMBER.LIFE / DT) + 2; i++) r.step(false);
    expect(r.events.filter((e) => e.type === 'emberFading')).toHaveLength(1);
    expect(r.events).toContainEqual({ type: 'emberOut', reason: 'expired' });
    expect(r.embers.carried).toBeNull();
  });

  it('is put out by water', () => {
    const r = rig();
    r.embers.carried = { life: EMBER.LIFE, fadingAnnounced: false };
    r.fox.inWater = true;
    r.step(false);
    expect(r.events).toContainEqual({ type: 'emberOut', reason: 'water' });
  });

  it('picks up a drift automatically when the fox runs or jumps through it', () => {
    const r = rig();
    const d = spawnDrift(r.embers, 50.2, r.t, 0);
    if (!d) throw new Error('no drift');
    d.y = d.groundY;
    d.landed = true;
    r.step(false);
    expect(r.events).toContainEqual({ type: 'emberPicked', source: 'drift' });
    expect(r.embers.drifts).toHaveLength(0);
  });

  it('picks up a landed drift when the fox jumps over it', () => {
    const r = rig();
    const d = spawnDrift(r.embers, 50.2, r.t, 0);
    if (!d) throw new Error('no drift');
    d.y = d.groundY;
    d.landed = true;
    r.fox.y = d.groundY + 1.35;
    r.fox.grounded = false;
    r.step(false);
    expect(r.events).toContainEqual({ type: 'emberPicked', source: 'drift' });
  });

  it('lets drifts fall, smoulder and disappear without lighting anything', () => {
    const r = rig(10);
    spawnDrift(r.embers, 100, r.t, 0);
    const total = EMBER.DRIFT_START_HEIGHT / EMBER.DRIFT_FALL + EMBER.DRIFT_SMOLDER + 0.5;
    for (let i = 0; i < total / DT; i++) r.step(false);
    expect(r.embers.drifts).toHaveLength(0);
    expect(r.fire.isBurning(100)).toBe(false);
  });

  it('refuses a pickup while the fox stands in water, even with flames within reach', () => {
    const r = rig();
    setColumn(r.t, 50, { water: true, ground: 0 });
    r.fire.ignite(48, LAYER.GROUND);
    r.step(false);
    expect(r.embers.carried).toBeNull();
    expect(r.events.some((e) => e.type === 'emberPicked')).toBe(false);
  });

  it('keeps the ember life counting down after a drop with nothing to burn', () => {
    const r = rig();
    setColumn(r.t, 50, { ground: 0 });
    const fire = new FireGrid(r.t, PINE_FIRE);
    fire.setWindow(-60, 300);
    r.fire = fire;
    r.embers.carried = { life: EMBER.LIFE, fadingAnnounced: false };
    r.step(true);
    expect(r.embers.carried?.life).toBeCloseTo(EMBER.LIFE - DT);
  });

  it('keeps the ember and lights nothing when dropped onto a cell that is already burning', () => {
    const r = rig();
    r.fire.ignite(50, LAYER.GROUND);
    r.embers.carried = { life: EMBER.LIFE, fadingAnnounced: false };
    r.step(true);
    expect(r.embers.carried).not.toBeNull();
    expect(r.embers.backburns).toHaveLength(0);
    expect(r.events.some((e) => e.type === 'emberDropped')).toBe(false);
  });

  it('lights the column below the fox when the ember is dropped in mid-air', () => {
    const r = rig();
    r.fox.y += 3;
    r.fox.grounded = false;
    r.embers.carried = { life: EMBER.LIFE, fadingAnnounced: false };
    r.step(true);
    expect(r.fire.cellState(50, LAYER.GROUND)).toBe(CELL_BURNING);
    expect(r.events).toContainEqual({ type: 'emberDropped', x: 50 });
  });

  it('reports a water extinguish, not an expiry, when both happen on the same step', () => {
    const r = rig();
    r.embers.carried = { life: DT / 2, fadingAnnounced: true };
    r.fox.inWater = true;
    r.step(false);
    expect(r.events.filter((e) => e.type === 'emberOut')).toEqual([{ type: 'emberOut', reason: 'water' }]);
  });

  it('never spawns a drift over water', () => {
    const r = rig();
    for (let c = 95; c < 105; c++) setColumn(r.t, c, { water: true, ground: 0 });
    const d = spawnDrift(r.embers, 100, r.t, 0);
    expect(d === null || !r.t.isWater(Math.floor(d.x))).toBe(true);
  });
});
