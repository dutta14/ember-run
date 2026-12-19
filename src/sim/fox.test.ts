import { FOX, LAYER } from '../config';
import { FireGrid } from './fire';
import { createFox, exposeFox, moveFox, type FoxState } from './fox';
import { createRng } from './rng';
import { Terrain } from './terrain';
import { flatTerrain, press } from './testHelpers';
import { NO_INPUT, type GameEvent, type Input } from './types';

const DT = 1 / 60;

function steps(fox: FoxState, t: Terrain, input: Input, n: number, events: GameEvent[] = []): void {
  for (let i = 0; i < n; i++) moveFox(fox, input, t, DT, events);
}

function peakHeight(holdFrames: number): number {
  const t = flatTerrain();
  const fox = createFox(t, 20);
  moveFox(fox, press({ jumpPressed: true, jumpHeld: true }), t, DT, []);
  let peak = 0;
  for (let i = 0; i < 120; i++) {
    moveFox(fox, press({ jumpHeld: i < holdFrames }), t, DT, []);
    peak = Math.max(peak, fox.y);
  }
  return peak;
}

describe('fox movement', () => {
  it('auto-runs up to run speed with no input on flat ground', () => {
    const t = flatTerrain();
    const fox = createFox(t, 20);
    steps(fox, t, NO_INPUT, 120);
    expect(fox.vx).toBeCloseTo(FOX.RUN_SPEED, 1);
  });

  it('runs faster while pushing right', () => {
    const t = flatTerrain();
    const fox = createFox(t, 20);
    steps(fox, t, press({ right: true }), 120);
    expect(fox.vx).toBeCloseTo(FOX.RUN_SPEED + FOX.PUSH, 1);
  });

  it('brakes and then walks back while holding left', () => {
    const t = flatTerrain();
    const fox = createFox(t, 20);
    steps(fox, t, NO_INPUT, 60);
    steps(fox, t, press({ left: true }), 90);
    expect(fox.vx).toBeCloseTo(FOX.WALK_BACK, 1);
  });

  it('jumps higher when the jump button is held', () => {
    expect(peakHeight(30)).toBeGreaterThan(peakHeight(0) * 1.3);
  });

  it('still jumps within the coyote window after leaving the ground', () => {
    const t = flatTerrain();
    const fox = createFox(t, 20);
    fox.grounded = false;
    fox.y = 0.3;
    moveFox(fox, NO_INPUT, t, DT, []);
    moveFox(fox, press({ jumpPressed: true, jumpHeld: true }), t, DT, []);
    expect(fox.vy).toBeGreaterThan(FOX.JUMP_VY * 0.9);
  });

  it('does not jump once the coyote window has passed', () => {
    const t = flatTerrain();
    const fox = createFox(t, 20);
    fox.grounded = false;
    fox.y = 3;
    steps(fox, t, NO_INPUT, 12);
    moveFox(fox, press({ jumpPressed: true }), t, DT, []);
    expect(fox.vy).toBeLessThan(0);
  });

  it('dashes forward for a stamina cost', () => {
    const t = flatTerrain();
    const fox = createFox(t, 20);
    steps(fox, t, NO_INPUT, 120);
    moveFox(fox, press({ dashPressed: true }), t, DT, []);
    expect(fox.stamina).toBeCloseTo(1 - FOX.DASH_COST, 5);
    steps(fox, t, NO_INPUT, 10);
    expect(fox.vx).toBeGreaterThan(FOX.RUN_SPEED + 2);
  });

  it('reports low stamina instead of dashing when exhausted', () => {
    const t = flatTerrain();
    const fox = createFox(t, 20);
    fox.stamina = 0.1;
    const events: GameEvent[] = [];
    moveFox(fox, press({ dashPressed: true }), t, DT, events);
    expect(events).toContainEqual({ type: 'lowStamina' });
    expect(fox.dashT).toBe(0);
  });

  it('applies both a jump and a dash pressed on the same step', () => {
    const t = flatTerrain();
    const fox = createFox(t, 20);
    moveFox(fox, press({ jumpPressed: true, jumpHeld: true, dashPressed: true }), t, DT, []);
    expect(fox.grounded).toBe(false);
    expect(fox.dashT).toBeGreaterThan(0);
    expect(fox.stamina).toBeCloseTo(1 - FOX.DASH_COST, 5);
  });

  it('dashes in mid-air', () => {
    const t = flatTerrain();
    const fox = createFox(t, 20);
    moveFox(fox, press({ jumpPressed: true, jumpHeld: true }), t, DT, []);
    steps(fox, t, NO_INPUT, 5);
    moveFox(fox, press({ dashPressed: true }), t, DT, []);
    expect(fox.grounded).toBe(false);
    expect(fox.dashT).toBeGreaterThan(0);
  });

  it('auto-runs at normal speed when holding left and right together', () => {
    const t = flatTerrain();
    const fox = createFox(t, 20);
    steps(fox, t, press({ left: true, right: true }), 120);
    expect(fox.vx).toBeCloseTo(FOX.RUN_SPEED, 1);
  });

  it('never runs left of x = 0', () => {
    const t = flatTerrain();
    const fox = createFox(t, 1);
    steps(fox, t, press({ left: true }), 120);
    expect(fox.x).toBe(0);
  });
});

describe('fox exposure', () => {
  it('heats up beside flames and cools down away from them', () => {
    const t = flatTerrain();
    const fire = new FireGrid(t);
    fire.setWindow(-60, 300);
    for (let c = 18; c < 22; c++) fire.ignite(c, LAYER.GROUND);
    fire.step(DT, 2.5, 1, createRng(1), 0);
    const fox = createFox(t, 23);
    for (let i = 0; i < 60; i++) exposeFox(fox, t, fire, 2.5, DT, []);
    const hot = fox.heat;
    expect(hot).toBeGreaterThan(0.05);
    const far = createFox(t, 200);
    far.heat = 0.5;
    for (let i = 0; i < 60; i++) exposeFox(far, t, fire, 2.5, DT, []);
    expect(far.heat).toBeLessThan(0.5);
  });

  it('is soaked in stream water and takes no heat while soaked', () => {
    const t = new Terrain(1);
    const r = t.refuges[0];
    if (!r) throw new Error('missing refuge');
    const fire = new FireGrid(t);
    fire.setWindow(-60, r.x1 + 20);
    for (let c = r.x0 - 4; c < r.x0; c++) {
      fire.ignite(c, LAYER.GROUND);
      fire.ignite(c, LAYER.CANOPY);
    }
    fire.step(DT, 2.5, 1, createRng(1), 0);
    const fox = createFox(t, r.x0 + 1);
    fox.y = r.waterY;
    const events: GameEvent[] = [];
    exposeFox(fox, t, fire, 2.5, DT, events);
    expect(events).toContainEqual({ type: 'soaked' });
    expect(fox.inWater).toBe(true);
    for (let i = 0; i < 60; i++) exposeFox(fox, t, fire, 2.5, DT, events);
    expect(fox.heat).toBe(0);
    expect(fox.soakT).toBe(FOX.SOAK_TIME);
  });

  it('warns once when heat crosses the warning line', () => {
    const t = flatTerrain();
    const fire = new FireGrid(t);
    fire.setWindow(-60, 300);
    for (let c = 18; c < 24; c++) fire.ignite(c, LAYER.GROUND);
    fire.step(DT, 2.5, 1, createRng(1), 0);
    const fox = createFox(t, 21);
    fox.heat = FOX.HEAT_WARN - 0.01;
    const events: GameEvent[] = [];
    for (let i = 0; i < 30; i++) exposeFox(fox, t, fire, 2.5, DT, events);
    expect(events.filter((e) => e.type === 'heatWarning')).toHaveLength(1);
  });

  it('awards a close call after surviving very high heat', () => {
    const t = flatTerrain();
    const fire = new FireGrid(t);
    fire.setWindow(-60, 300);
    const fox = createFox(t, 200);
    fox.heat = 0.9;
    const events: GameEvent[] = [];
    exposeFox(fox, t, fire, 2.5, DT, events);
    fox.heat = 0.45;
    exposeFox(fox, t, fire, 2.5, DT, events);
    expect(events.find((e) => e.type === 'closeCall')).toBeDefined();
  });
});
