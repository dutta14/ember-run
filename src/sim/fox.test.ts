import { PINE_FIRE } from '../biomes/pine/fire';
import { LAYER } from '../config/engine';
import { FOX, MOVE, MOVE_M2, type MoveTuning } from '../config/fox';
import { FireGrid, KIND_BACKBURN } from './fire';
import { createFox, exposeFox, landingImpact, moveFox, type FoxState } from './fox';
import { createRng } from '../kernel/rng';
import { Terrain } from './terrain';
import { flatTerrain, pineTerrain, press, setColumn } from './testHelpers';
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
  it('reaches 95% of cruise in about 0.7 s', () => {
    const t = flatTerrain();
    const fox = createFox(t, 20);
    let n = 0;
    while (fox.vx < 0.95 * FOX.RUN_SPEED && n < 120) {
      moveFox(fox, NO_INPUT, t, DT, []);
      n++;
    }
    expect(n * DT).toBeGreaterThan(0.65);
    expect(n * DT).toBeLessThan(0.75);
  });

  it('dashes to a peak of about 13.5 m/s from cruise', () => {
    const t = flatTerrain();
    const fox = createFox(t, 20);
    steps(fox, t, NO_INPUT, 120);
    moveFox(fox, press({ dashPressed: true }), t, DT, []);
    expect(fox.vx).toBeCloseTo(13.5, 1);
  });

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
    const fire = new FireGrid(t, PINE_FIRE);
    fire.setWindow(-60, 300);
    for (let c = 18; c < 22; c++) fire.ignite(c, LAYER.GROUND);
    fire.step(DT, 2.5, 1, createRng(1), 0);
    const fox = createFox(t, 23);
    for (let i = 0; i < 60; i++) exposeFox(fox, t, fire, 2.5, DT, [], 0);
    const hot = fox.heat;
    expect(hot).toBeGreaterThan(0.05);
    const far = createFox(t, 200);
    far.heat = 0.5;
    for (let i = 0; i < 60; i++) exposeFox(far, t, fire, 2.5, DT, [], 0);
    expect(far.heat).toBeLessThan(0.5);
  });

  it('is soaked in stream water and takes no heat while soaked', () => {
    const t = pineTerrain(1);
    const r = t.refuges[0];
    if (!r) throw new Error('missing refuge');
    const fire = new FireGrid(t, PINE_FIRE);
    fire.setWindow(-60, r.x1 + 20);
    for (let c = r.x0 - 4; c < r.x0; c++) {
      fire.ignite(c, LAYER.GROUND);
      fire.ignite(c, LAYER.CANOPY);
    }
    fire.step(DT, 2.5, 1, createRng(1), 0);
    const fox = createFox(t, r.x0 + 1);
    fox.y = r.waterY;
    const events: GameEvent[] = [];
    exposeFox(fox, t, fire, 2.5, DT, events, 0);
    expect(events).toContainEqual({ type: 'soaked' });
    expect(fox.inWater).toBe(true);
    for (let i = 0; i < 60; i++) exposeFox(fox, t, fire, 2.5, DT, events, 0);
    expect(fox.heat).toBe(0);
    expect(fox.soakT).toBe(FOX.SOAK_TIME);
  });

  /** Heat gained in one tick (from 0.5) by a fox at x 50.5 over a burning ground cell (col 50), and the gain without the base. */
  function inFireGain(opts: { airborne: boolean; backburn?: boolean }): { gain: number; terms: number } {
    const t = flatTerrain();
    const fire = new FireGrid(t, PINE_FIRE);
    fire.setWindow(-60, 300);
    fire.ignite(50, LAYER.GROUND, opts.backburn ? KIND_BACKBURN : undefined);
    fire.step(DT, 0, 1, createRng(1), 0);
    const fox = createFox(t, 50.5);
    fox.heat = 0.5;
    if (opts.airborne) {
      // A tap jump: 0.3 m up, well inside the 1.2 m "near the ground" band where the intensity term still applies.
      fox.grounded = false;
      fox.y += 0.3;
    }
    exposeFox(fox, t, fire, 0, DT, [], 0);
    const exposure = fire.exposureAt(fox.x, FOX.HEAT_RADIUS, 0);
    const cool = exposure < FOX.COOL_EXPOSURE ? FOX.HEAT_COOL : 0;
    const terms = (exposure * FOX.HEAT_GAIN + fire.intensityAt(fox.x) * FOX.IN_FIRE_HEAT - cool) * DT;
    return { gain: fox.heat - 0.5, terms };
  }

  it('adds the wildfire in-flames base heat to a grounded fox', () => {
    const { gain, terms } = inFireGain({ airborne: false });
    expect(gain).toBeCloseTo(terms + FOX.IN_FIRE_BASE.WILD * DT, 6);
  });

  it('takes no in-flames base heat during a tap jump over a burning cell', () => {
    const { gain, terms } = inFireGain({ airborne: true });
    expect(gain).toBeCloseTo(terms, 6);
  });

  it('takes no in-flames base heat standing in its own backburn', () => {
    const { gain, terms } = inFireGain({ airborne: false, backburn: true });
    expect(gain).toBeCloseTo(terms, 6);
    expect(gain / DT).toBeLessThan(0.1);
  });

  it('warns once when heat crosses the warning line', () => {
    const t = flatTerrain();
    const fire = new FireGrid(t, PINE_FIRE);
    fire.setWindow(-60, 300);
    for (let c = 18; c < 24; c++) fire.ignite(c, LAYER.GROUND);
    fire.step(DT, 2.5, 1, createRng(1), 0);
    const fox = createFox(t, 21);
    fox.heat = FOX.HEAT_WARN - 0.01;
    const events: GameEvent[] = [];
    for (let i = 0; i < 30; i++) exposeFox(fox, t, fire, 2.5, DT, events, 0);
    expect(events.filter((e) => e.type === 'heatWarning')).toHaveLength(1);
  });

  it('awards a close call after surviving very high heat', () => {
    const t = flatTerrain();
    const fire = new FireGrid(t, PINE_FIRE);
    fire.setWindow(-60, 300);
    const fox = createFox(t, 200);
    fox.heat = 0.9;
    const events: GameEvent[] = [];
    exposeFox(fox, t, fire, 2.5, DT, events, 0);
    fox.heat = 0.45;
    exposeFox(fox, t, fire, 2.5, DT, events, 0);
    expect(events.find((e) => e.type === 'closeCall')).toBeDefined();
  });
});

/** Apex above flat ground for a press held for `holdS` seconds (the press step counts). */
function apexFor(holdS: number, tune: MoveTuning = MOVE): number {
  const t = flatTerrain();
  const fox = createFox(t, 20);
  const y0 = fox.y;
  const holdSteps = Math.max(1, Math.round(holdS / DT));
  let peak = 0;
  for (let i = 0; i < 120; i++) {
    moveFox(fox, press({ jumpPressed: i === 0, jumpHeld: i < holdSteps }), t, DT, [], tune);
    peak = Math.max(peak, fox.y - y0);
  }
  return peak;
}

describe('fox movement feel (M3)', () => {
  it('turns an 80 ms tap into a hop of about the fox\'s own height', () => {
    const h = apexFor(0.08);
    expect(h).toBeGreaterThanOrEqual(1.0);
    expect(h).toBeLessThanOrEqual(1.15);
  });

  it('turns a full hold into a leap of about two metres (M4.9: was 2.5)', () => {
    const h = apexFor(0.3);
    expect(h).toBeGreaterThanOrEqual(1.9);
    expect(h).toBeLessThanOrEqual(2.1);
  });

  it('keeps a one-step tap a low bound of about 0.6 m', () => {
    const h = apexFor(DT);
    expect(h).toBeGreaterThanOrEqual(0.5);
    expect(h).toBeLessThanOrEqual(0.65);
  });

  it('brakes from cruise to a stop in about 0.71 s and 3 m (M4.9: BRAKE 12)', () => {
    const t = flatTerrain();
    const fox = createFox(t, 20);
    steps(fox, t, NO_INPUT, 120);
    const x0 = fox.x;
    let n = 0;
    while (fox.vx > 0 && n < 120) {
      moveFox(fox, press({ left: true }), t, DT, []);
      n++;
    }
    expect(n * DT).toBeCloseTo(FOX.RUN_SPEED / FOX.BRAKE, 1);
    const ideal = FOX.RUN_SPEED ** 2 / (2 * FOX.BRAKE);
    expect(fox.x - x0).toBeGreaterThan(ideal - 0.2);
    expect(fox.x - x0).toBeLessThan(ideal + 0.2);
  });

  it('keeps the M2 tap height when the feel tuning is off', () => {
    expect(apexFor(0.08, MOVE_M2)).toBeGreaterThan(1.6);
  });

  it('jumps when the press comes 0.09 s after running off a crest', () => {
    const t = flatTerrain();
    const fox = createFox(t, 20);
    fox.grounded = false;
    fox.y = 3;
    steps(fox, t, NO_INPUT, 1);
    for (let i = 0; i < 4; i++) moveFox(fox, NO_INPUT, t, DT, []);
    moveFox(fox, press({ jumpPressed: true, jumpHeld: true }), t, DT, []);
    expect(fox.jumps).toBe(1);
    expect(fox.vy).toBeGreaterThan(FOX.JUMP_VY * 0.9);
  });

  it('jumps on touchdown when the press comes 0.09 s before landing', () => {
    const t = flatTerrain();
    const fox = createFox(t, 20);
    const ground = fox.y;
    fox.grounded = false;
    fox.y = ground + 2;
    let pressedAt = -1;
    for (let i = 0; i < 120 && fox.jumps === 0; i++) {
      // Predict touchdown ~0.09 s ahead from the current fall speed.
      const willLandIn = (fox.y - ground) / Math.max(0.1, -fox.vy);
      const doPress = pressedAt < 0 && fox.vy < 0 && willLandIn <= 0.09;
      if (doPress) pressedAt = i;
      moveFox(fox, press({ jumpPressed: doPress, jumpHeld: pressedAt >= 0 }), t, DT, []);
    }
    expect(pressedAt).toBeGreaterThanOrEqual(0);
    expect(fox.jumps).toBe(1);
  });

  it('falls faster than it rises and never faster than the terminal speed', () => {
    const t = flatTerrain();
    const fox = createFox(t, 20);
    fox.grounded = false;
    fox.y += 40;
    steps(fox, t, NO_INPUT, 100);
    expect(fox.vy).toBeGreaterThanOrEqual(-MOVE.MAX_FALL);
    expect(fox.vy).toBeLessThan(-MOVE.MAX_FALL + 0.01);
  });

  it('loses a little speed on a hard flat landing', () => {
    const t = flatTerrain();
    const fox = createFox(t, 20);
    steps(fox, t, NO_INPUT, 120);
    fox.grounded = false;
    fox.y += 5;
    fox.vy = -10;
    for (let i = 0; i < 60 && fox.lands === 0; i++) moveFox(fox, NO_INPUT, t, DT, []);
    expect(fox.landImpact).toBeGreaterThan(MOVE.LAND_HARD);
    expect(fox.vx).toBeLessThan(FOX.RUN_SPEED - 0.5);
    expect(fox.landClean).toBe(false);
  });

  it('keeps all its speed on a light landing', () => {
    const t = flatTerrain();
    const fox = createFox(t, 20);
    steps(fox, t, NO_INPUT, 120);
    fox.grounded = false;
    fox.y += 0.2;
    moveFox(fox, NO_INPUT, t, DT, []);
    for (let i = 0; i < 30 && fox.lands === 0; i++) moveFox(fox, NO_INPUT, t, DT, []);
    expect(fox.lands).toBe(1);
    expect(fox.vx).toBeCloseTo(FOX.RUN_SPEED, 1);
  });

  it('measures impact along the ground normal so a downslope landing is softer', () => {
    expect(landingImpact(7.5, -8, 0)).toBeCloseTo(8, 5);
    expect(landingImpact(7.5, -8, -0.4)).toBeLessThan(landingImpact(7.5, -8, 0));
  });

  it('coasts down from a dash instead of snapping back to run speed', () => {
    const t = flatTerrain();
    const coast = createFox(t, 20);
    const m2 = createFox(t, 20);
    steps(coast, t, NO_INPUT, 120);
    for (let i = 0; i < 120; i++) moveFox(m2, NO_INPUT, t, DT, [], MOVE_M2);
    moveFox(coast, press({ dashPressed: true }), t, DT, []);
    moveFox(m2, press({ dashPressed: true }), t, DT, [], MOVE_M2);
    for (let i = 0; i < 45; i++) {
      moveFox(coast, NO_INPUT, t, DT, []);
      moveFox(m2, NO_INPUT, t, DT, [], MOVE_M2);
    }
    expect(coast.vx).toBeGreaterThan(m2.vx + 1);
    expect(coast.dashes).toBe(1);
  });

  it('never exceeds the hard speed cap', () => {
    const t = flatTerrain();
    const fox = createFox(t, 20);
    fox.vx = 30;
    moveFox(fox, NO_INPUT, t, DT, []);
    expect(fox.vx).toBeLessThanOrEqual(MOVE.MAX_SPEED);
  });
});


describe('fox load (M4 owlets)', () => {
  const LOADED = { speed: 0.86, jump: 0.88 };

  it('runs ~14% slower carrying two owlets', () => {
    const t = flatTerrain();
    const free = createFox(t, 20);
    const laden = createFox(t, 20);
    for (let i = 0; i < 240; i++) {
      moveFox(free, NO_INPUT, t, DT, [], MOVE);
      moveFox(laden, NO_INPUT, t, DT, [], MOVE, LOADED);
    }
    expect(laden.vx).toBeCloseTo(free.vx * 0.86, 1);
  });

  it('jumps lower carrying owlets', () => {
    const peak = (load: { speed: number; jump: number } | undefined): number => {
      const t = flatTerrain();
      const fox = createFox(t, 20);
      moveFox(fox, press({ jumpPressed: true, jumpHeld: true }), t, DT, [], MOVE, load);
      let top = 0;
      for (let i = 0; i < 120; i++) {
        moveFox(fox, press({ jumpHeld: true }), t, DT, [], MOVE, load);
        top = Math.max(top, fox.y);
      }
      return top;
    };
    expect(peak(LOADED)).toBeLessThan(peak(undefined) * 0.9);
  });
});

describe('fox wading (M4.9)', () => {
  /** Flat ground with water over [x0, x1): the bed sits at ground level, so a grounded fox is wading. */
  function stream(x0: number, x1: number): Terrain {
    const t = flatTerrain();
    for (let c = x0; c < x1; c++) setColumn(t, c, { water: true });
    return t;
  }

  it('wades at 0.45× run speed in a stream', () => {
    const t = stream(10, 200);
    const fox = createFox(t, 20);
    steps(fox, t, NO_INPUT, 180);
    expect(fox.vx).toBeCloseTo(FOX.RUN_SPEED * FOX.WATER_SPEED_MULT, 1);
  });

  it('is checked by the water within about half a second when it runs in at cruise', () => {
    const t = stream(40, 200);
    const fox = createFox(t, 20);
    steps(fox, t, NO_INPUT, 120);
    while (fox.x < 40) moveFox(fox, NO_INPUT, t, DT, []);
    steps(fox, t, NO_INPUT, 30);
    expect(fox.vx).toBeLessThan(FOX.RUN_SPEED * FOX.WATER_SPEED_MULT + 0.2);
  });

  it('builds speed more slowly in water than on land', () => {
    const land = flatTerrain();
    const water = stream(10, 200);
    const a = createFox(land, 20);
    const b = createFox(water, 20);
    steps(a, land, NO_INPUT, 12);
    steps(b, water, NO_INPUT, 12);
    expect(b.vx).toBeCloseTo(a.vx * FOX.WATER_ACCEL_MULT, 1);
  });

  it('launches a weaker jump from the water', () => {
    const land = flatTerrain();
    const water = stream(10, 200);
    const a = createFox(land, 20);
    const b = createFox(water, 20);
    moveFox(a, press({ jumpPressed: true, jumpHeld: true }), land, DT, []);
    moveFox(b, press({ jumpPressed: true, jumpHeld: true }), water, DT, []);
    expect(b.vy).toBeCloseTo(a.vy - FOX.JUMP_VY * (1 - FOX.WATER_JUMP_MULT), 5);
  });

  it('runs at full speed over the water while leaping it', () => {
    const t = stream(29, 32);
    const fox = createFox(t, 20);
    steps(fox, t, NO_INPUT, 60);
    while (fox.x < 27.5) moveFox(fox, NO_INPUT, t, DT, []);
    const vx = fox.vx;
    moveFox(fox, press({ jumpPressed: true, jumpHeld: true }), t, DT, []);
    for (let i = 0; i < 60 && !fox.grounded; i++) moveFox(fox, press({ jumpHeld: true }), t, DT, []);
    expect(fox.x).toBeGreaterThan(32);
    expect(fox.vx).toBeCloseTo(vx, 0);
  });
});
