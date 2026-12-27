import { landingImpact, moveBody, type BodyInput, type BodyState, type BodyTuning, type Load } from './body';
import type { Ground } from './ground';

const DT = 1 / 60;

/** Ember Run's fox tuning (`MOVE` feel) as plain numbers, so the kernel's tests import no game config. */
const TUNE: BodyTuning = {
  RUN_SPEED: 8.5,
  PUSH: 2,
  WALK_BACK: -3,
  ACCEL: 11.3,
  BRAKE: 12,
  AIR_CONTROL: 0.35,
  UPHILL_SLOW: 0.35,
  MAX_SLOPE: 0.5,
  JUMP_VY: 9,
  GRAVITY: 30,
  JUMP_HOLD_MAX: 0.15,
  JUMP_HOLD_GRAVITY: 0.4,
  COYOTE: 0.1,
  JUMP_BUFFER: 0.1,
  DASH_TIME: 0.35,
  DASH_COST: 0.3,
  WADE_TOLERANCE: 0.15,
  DOWNHILL_FAST: 0.4,
  DASH_BOOST: 5,
  JUMP_CUT: 0.6,
  APEX_HANG_VY: 1.5,
  APEX_HANG_GRAVITY: 0.7,
  FALL_GRAVITY: 1.25,
  MAX_FALL: 20,
  COAST_DECEL: 4,
  LAND_HARD: 12,
  LAND_DIP_MAX: 1.5,
  LAND_SLOPE_BOOST: 1,
  MAX_SPEED: 16,
  CLEAN_SLOPE: -0.1,
  CLEAN_MAX_IMPACT: 6,
  DIP_MIN_SLOPE: -0.08,
  DIP_RANGE: 4,
  land: { speed: 1, accel: 1, jump: 1, drag: 0 },
  water: { speed: 0.45, accel: 0.6, jump: 0.7, drag: 20 },
};

/** The M2 feel (`?feel=0`): no jump cut, apex hang, fall gravity, coast, landing dip or speed cap. */
const TUNE_M2: BodyTuning = {
  ...TUNE,
  DOWNHILL_FAST: 0.3,
  DASH_BOOST: 6,
  JUMP_CUT: 1,
  APEX_HANG_VY: 0,
  APEX_HANG_GRAVITY: 1,
  FALL_GRAVITY: 1,
  MAX_FALL: Infinity,
  COAST_DECEL: 10,
  LAND_HARD: Infinity,
  LAND_DIP_MAX: 0,
  LAND_SLOPE_BOOST: 0,
  MAX_SPEED: Infinity,
};

const UNLADEN: Load = { speed: 1, jump: 1 };

const NO_INPUT: BodyInput = { right: false, left: false, jumpHeld: false, jumpPressed: false, dashPressed: false };

function press(patch: Partial<BodyInput>): BodyInput {
  return { ...NO_INPUT, ...patch };
}

/** Flat ground at height 0, with water over columns [water0, water1). */
function flat(water0 = 0, water1 = 0): Ground {
  return {
    heightAt: () => 0,
    slopeAt: () => 0,
    isWater: (col) => col >= water0 && col < water1,
    ensure: () => {},
    waterDepth: 0.55,
  };
}

/** A body at rest on the ground at x (the fox's spawn state). */
function createBody(t: Ground, x: number): BodyState {
  const y = t.heightAt(x);
  return {
    x,
    y,
    prevX: x,
    prevY: y,
    vx: 0,
    vy: 0,
    grounded: true,
    stamina: 1,
    dashT: 0,
    jumpHoldT: 0,
    jumpHolding: false,
    coyoteT: TUNE.COYOTE,
    bufferT: 0,
    facing: 1,
    maxX: x,
    jumps: 0,
    dashes: 0,
    lands: 0,
    landImpact: 0,
    landSlope: 0,
    landClean: false,
  };
}

/** `moveBody` in the argument order the fox's tests always used. */
function move(
  b: BodyState,
  input: BodyInput,
  t: Ground,
  dt: number,
  events: { type: string }[],
  tune: BodyTuning = TUNE,
  load: Load = UNLADEN,
): void {
  moveBody(b, input, t, tune, load, dt, events);
}

function steps(fox: BodyState, t: Ground, input: BodyInput, n: number, events: { type: string }[] = []): void {
  for (let i = 0; i < n; i++) move(fox, input, t, DT, events);
}

function peakHeight(holdFrames: number): number {
  const t = flat();
  const fox = createBody(t, 20);
  move(fox, press({ jumpPressed: true, jumpHeld: true }), t, DT, []);
  let peak = 0;
  for (let i = 0; i < 120; i++) {
    move(fox, press({ jumpHeld: i < holdFrames }), t, DT, []);
    peak = Math.max(peak, fox.y);
  }
  return peak;
}

describe('fox movement', () => {
  it('reaches 95% of cruise in about 0.7 s', () => {
    const t = flat();
    const fox = createBody(t, 20);
    let n = 0;
    while (fox.vx < 0.95 * TUNE.RUN_SPEED && n < 120) {
      move(fox, NO_INPUT, t, DT, []);
      n++;
    }
    expect(n * DT).toBeGreaterThan(0.65);
    expect(n * DT).toBeLessThan(0.75);
  });

  it('dashes to a peak of about 13.5 m/s from cruise', () => {
    const t = flat();
    const fox = createBody(t, 20);
    steps(fox, t, NO_INPUT, 120);
    move(fox, press({ dashPressed: true }), t, DT, []);
    expect(fox.vx).toBeCloseTo(13.5, 1);
  });

  it('auto-runs up to run speed with no input on flat ground', () => {
    const t = flat();
    const fox = createBody(t, 20);
    steps(fox, t, NO_INPUT, 120);
    expect(fox.vx).toBeCloseTo(TUNE.RUN_SPEED, 1);
  });

  it('runs faster while pushing right', () => {
    const t = flat();
    const fox = createBody(t, 20);
    steps(fox, t, press({ right: true }), 120);
    expect(fox.vx).toBeCloseTo(TUNE.RUN_SPEED + TUNE.PUSH, 1);
  });

  it('brakes and then walks back while holding left', () => {
    const t = flat();
    const fox = createBody(t, 20);
    steps(fox, t, NO_INPUT, 60);
    steps(fox, t, press({ left: true }), 90);
    expect(fox.vx).toBeCloseTo(TUNE.WALK_BACK, 1);
  });

  it('jumps higher when the jump button is held', () => {
    expect(peakHeight(30)).toBeGreaterThan(peakHeight(0) * 1.3);
  });

  it('still jumps within the coyote window after leaving the ground', () => {
    const t = flat();
    const fox = createBody(t, 20);
    fox.grounded = false;
    fox.y = 0.3;
    move(fox, NO_INPUT, t, DT, []);
    move(fox, press({ jumpPressed: true, jumpHeld: true }), t, DT, []);
    expect(fox.vy).toBeGreaterThan(TUNE.JUMP_VY * 0.9);
  });

  it('does not jump once the coyote window has passed', () => {
    const t = flat();
    const fox = createBody(t, 20);
    fox.grounded = false;
    fox.y = 3;
    steps(fox, t, NO_INPUT, 12);
    move(fox, press({ jumpPressed: true }), t, DT, []);
    expect(fox.vy).toBeLessThan(0);
  });

  it('dashes forward for a stamina cost', () => {
    const t = flat();
    const fox = createBody(t, 20);
    steps(fox, t, NO_INPUT, 120);
    move(fox, press({ dashPressed: true }), t, DT, []);
    expect(fox.stamina).toBeCloseTo(1 - TUNE.DASH_COST, 5);
    steps(fox, t, NO_INPUT, 10);
    expect(fox.vx).toBeGreaterThan(TUNE.RUN_SPEED + 2);
  });

  it('reports low stamina instead of dashing when exhausted', () => {
    const t = flat();
    const fox = createBody(t, 20);
    fox.stamina = 0.1;
    const events: { type: string }[] = [];
    move(fox, press({ dashPressed: true }), t, DT, events);
    expect(events).toContainEqual({ type: 'lowStamina' });
    expect(fox.dashT).toBe(0);
  });

  it('applies both a jump and a dash pressed on the same step', () => {
    const t = flat();
    const fox = createBody(t, 20);
    move(fox, press({ jumpPressed: true, jumpHeld: true, dashPressed: true }), t, DT, []);
    expect(fox.grounded).toBe(false);
    expect(fox.dashT).toBeGreaterThan(0);
    expect(fox.stamina).toBeCloseTo(1 - TUNE.DASH_COST, 5);
  });

  it('dashes in mid-air', () => {
    const t = flat();
    const fox = createBody(t, 20);
    move(fox, press({ jumpPressed: true, jumpHeld: true }), t, DT, []);
    steps(fox, t, NO_INPUT, 5);
    move(fox, press({ dashPressed: true }), t, DT, []);
    expect(fox.grounded).toBe(false);
    expect(fox.dashT).toBeGreaterThan(0);
  });

  it('auto-runs at normal speed when holding left and right together', () => {
    const t = flat();
    const fox = createBody(t, 20);
    steps(fox, t, press({ left: true, right: true }), 120);
    expect(fox.vx).toBeCloseTo(TUNE.RUN_SPEED, 1);
  });

  it('never runs left of x = 0', () => {
    const t = flat();
    const fox = createBody(t, 1);
    steps(fox, t, press({ left: true }), 120);
    expect(fox.x).toBe(0);
  });
});

/** Apex above flat ground for a press held for `holdS` seconds (the press step counts). */
function apexFor(holdS: number, tune: BodyTuning = TUNE): number {
  const t = flat();
  const fox = createBody(t, 20);
  const y0 = fox.y;
  const holdSteps = Math.max(1, Math.round(holdS / DT));
  let peak = 0;
  for (let i = 0; i < 120; i++) {
    move(fox, press({ jumpPressed: i === 0, jumpHeld: i < holdSteps }), t, DT, [], tune);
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
    const t = flat();
    const fox = createBody(t, 20);
    steps(fox, t, NO_INPUT, 120);
    const x0 = fox.x;
    let n = 0;
    while (fox.vx > 0 && n < 120) {
      move(fox, press({ left: true }), t, DT, []);
      n++;
    }
    expect(n * DT).toBeCloseTo(TUNE.RUN_SPEED / TUNE.BRAKE, 1);
    const ideal = TUNE.RUN_SPEED ** 2 / (2 * TUNE.BRAKE);
    expect(fox.x - x0).toBeGreaterThan(ideal - 0.2);
    expect(fox.x - x0).toBeLessThan(ideal + 0.2);
  });

  it('keeps the M2 tap height when the feel tuning is off', () => {
    expect(apexFor(0.08, TUNE_M2)).toBeGreaterThan(1.6);
  });

  it('jumps when the press comes 0.09 s after running off a crest', () => {
    const t = flat();
    const fox = createBody(t, 20);
    fox.grounded = false;
    fox.y = 3;
    steps(fox, t, NO_INPUT, 1);
    for (let i = 0; i < 4; i++) move(fox, NO_INPUT, t, DT, []);
    move(fox, press({ jumpPressed: true, jumpHeld: true }), t, DT, []);
    expect(fox.jumps).toBe(1);
    expect(fox.vy).toBeGreaterThan(TUNE.JUMP_VY * 0.9);
  });

  it('jumps on touchdown when the press comes 0.09 s before landing', () => {
    const t = flat();
    const fox = createBody(t, 20);
    const ground = fox.y;
    fox.grounded = false;
    fox.y = ground + 2;
    let pressedAt = -1;
    for (let i = 0; i < 120 && fox.jumps === 0; i++) {
      // Predict touchdown ~0.09 s ahead from the current fall speed.
      const willLandIn = (fox.y - ground) / Math.max(0.1, -fox.vy);
      const doPress = pressedAt < 0 && fox.vy < 0 && willLandIn <= 0.09;
      if (doPress) pressedAt = i;
      move(fox, press({ jumpPressed: doPress, jumpHeld: pressedAt >= 0 }), t, DT, []);
    }
    expect(pressedAt).toBeGreaterThanOrEqual(0);
    expect(fox.jumps).toBe(1);
  });

  it('falls faster than it rises and never faster than the terminal speed', () => {
    const t = flat();
    const fox = createBody(t, 20);
    fox.grounded = false;
    fox.y += 40;
    steps(fox, t, NO_INPUT, 100);
    expect(fox.vy).toBeGreaterThanOrEqual(-TUNE.MAX_FALL);
    expect(fox.vy).toBeLessThan(-TUNE.MAX_FALL + 0.01);
  });

  it('loses a little speed on a hard flat landing', () => {
    const t = flat();
    const fox = createBody(t, 20);
    steps(fox, t, NO_INPUT, 120);
    fox.grounded = false;
    fox.y += 5;
    fox.vy = -10;
    for (let i = 0; i < 60 && fox.lands === 0; i++) move(fox, NO_INPUT, t, DT, []);
    expect(fox.landImpact).toBeGreaterThan(TUNE.LAND_HARD);
    expect(fox.vx).toBeLessThan(TUNE.RUN_SPEED - 0.5);
    expect(fox.landClean).toBe(false);
  });

  it('keeps all its speed on a light landing', () => {
    const t = flat();
    const fox = createBody(t, 20);
    steps(fox, t, NO_INPUT, 120);
    fox.grounded = false;
    fox.y += 0.2;
    move(fox, NO_INPUT, t, DT, []);
    for (let i = 0; i < 30 && fox.lands === 0; i++) move(fox, NO_INPUT, t, DT, []);
    expect(fox.lands).toBe(1);
    expect(fox.vx).toBeCloseTo(TUNE.RUN_SPEED, 1);
  });

  it('measures impact along the ground normal so a downslope landing is softer', () => {
    expect(landingImpact(7.5, -8, 0)).toBeCloseTo(8, 5);
    expect(landingImpact(7.5, -8, -0.4)).toBeLessThan(landingImpact(7.5, -8, 0));
  });

  it('coasts down from a dash instead of snapping back to run speed', () => {
    const t = flat();
    const coast = createBody(t, 20);
    const m2 = createBody(t, 20);
    steps(coast, t, NO_INPUT, 120);
    for (let i = 0; i < 120; i++) move(m2, NO_INPUT, t, DT, [], TUNE_M2);
    move(coast, press({ dashPressed: true }), t, DT, []);
    move(m2, press({ dashPressed: true }), t, DT, [], TUNE_M2);
    for (let i = 0; i < 45; i++) {
      move(coast, NO_INPUT, t, DT, []);
      move(m2, NO_INPUT, t, DT, [], TUNE_M2);
    }
    expect(coast.vx).toBeGreaterThan(m2.vx + 1);
    expect(coast.dashes).toBe(1);
  });

  it('never exceeds the hard speed cap', () => {
    const t = flat();
    const fox = createBody(t, 20);
    fox.vx = 30;
    move(fox, NO_INPUT, t, DT, []);
    expect(fox.vx).toBeLessThanOrEqual(TUNE.MAX_SPEED);
  });
});

describe('fox load (M4 owlets)', () => {
  const LOADED = { speed: 0.86, jump: 0.88 };

  it('runs ~14% slower carrying two owlets', () => {
    const t = flat();
    const free = createBody(t, 20);
    const laden = createBody(t, 20);
    for (let i = 0; i < 240; i++) {
      move(free, NO_INPUT, t, DT, [], TUNE);
      move(laden, NO_INPUT, t, DT, [], TUNE, LOADED);
    }
    expect(laden.vx).toBeCloseTo(free.vx * 0.86, 1);
  });

  it('jumps lower carrying owlets', () => {
    const peak = (load: { speed: number; jump: number } | undefined): number => {
      const t = flat();
      const fox = createBody(t, 20);
      move(fox, press({ jumpPressed: true, jumpHeld: true }), t, DT, [], TUNE, load);
      let top = 0;
      for (let i = 0; i < 120; i++) {
        move(fox, press({ jumpHeld: true }), t, DT, [], TUNE, load);
        top = Math.max(top, fox.y);
      }
      return top;
    };
    expect(peak(LOADED)).toBeLessThan(peak(undefined) * 0.9);
  });
});

describe('fox wading (M4.9)', () => {
  /** Flat ground with water over [x0, x1): the bed sits at ground level, so a grounded fox is wading. */
  function stream(x0: number, x1: number): Ground {
    return flat(x0, x1);
  }

  it('wades at 0.45× run speed in a stream', () => {
    const t = stream(10, 200);
    const fox = createBody(t, 20);
    steps(fox, t, NO_INPUT, 180);
    expect(fox.vx).toBeCloseTo(TUNE.RUN_SPEED * TUNE.water.speed, 1);
  });

  it('is checked by the water within about half a second when it runs in at cruise', () => {
    const t = stream(40, 200);
    const fox = createBody(t, 20);
    steps(fox, t, NO_INPUT, 120);
    while (fox.x < 40) move(fox, NO_INPUT, t, DT, []);
    steps(fox, t, NO_INPUT, 30);
    expect(fox.vx).toBeLessThan(TUNE.RUN_SPEED * TUNE.water.speed + 0.2);
  });

  it('builds speed more slowly in water than on land', () => {
    const land = flat();
    const water = stream(10, 200);
    const a = createBody(land, 20);
    const b = createBody(water, 20);
    steps(a, land, NO_INPUT, 12);
    steps(b, water, NO_INPUT, 12);
    expect(b.vx).toBeCloseTo(a.vx * TUNE.water.accel, 1);
  });

  it('launches a weaker jump from the water', () => {
    const land = flat();
    const water = stream(10, 200);
    const a = createBody(land, 20);
    const b = createBody(water, 20);
    move(a, press({ jumpPressed: true, jumpHeld: true }), land, DT, []);
    move(b, press({ jumpPressed: true, jumpHeld: true }), water, DT, []);
    expect(b.vy).toBeCloseTo(a.vy - TUNE.JUMP_VY * (1 - TUNE.water.jump), 5);
  });

  it('runs at full speed over the water while leaping it', () => {
    const t = stream(29, 32);
    const fox = createBody(t, 20);
    steps(fox, t, NO_INPUT, 60);
    while (fox.x < 27.5) move(fox, NO_INPUT, t, DT, []);
    const vx = fox.vx;
    move(fox, press({ jumpPressed: true, jumpHeld: true }), t, DT, []);
    for (let i = 0; i < 60 && !fox.grounded; i++) move(fox, press({ jumpHeld: true }), t, DT, []);
    expect(fox.x).toBeGreaterThan(32);
    expect(fox.vx).toBeCloseTo(vx, 0);
  });
});
