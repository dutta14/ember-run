import { FOX, LANDING, MOVE, type MoveTuning } from '../config/fox';
import { SCORE, TERRAIN } from '../config/world';
import { KIND_BACKBURN, KIND_WILD, type FireGrid, type FireKind } from './fire';
import { isSmoky } from './smoke';
import type { FoxLoad } from './species';
import type { Terrain } from './terrain';
import type { GameEvent, Input } from './types';

export interface FoxState {
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  grounded: boolean;
  stamina: number;
  heat: number;
  soakT: number;
  dashT: number;
  jumpHoldT: number;
  jumpHolding: boolean;
  coyoteT: number;
  bufferT: number;
  facing: 1 | -1;
  inWater: boolean;
  maxX: number;
  exposure: number;
  smoky: boolean;
  closeCallArmed: boolean;
  heatWarnArmed: boolean;
  /** Monotonic action counters (read by feel cues; never by gameplay). */
  jumps: number;
  dashes: number;
  lands: number;
  /** Last touchdown: impact speed along the ground normal (m/s), slope, clean-landing boost given. */
  landImpact: number;
  landSlope: number;
  landClean: boolean;
}

export function createFox(terrain: Terrain, x: number): FoxState {
  const y = terrain.heightAt(x);
  return {
    x,
    y,
    prevX: x,
    prevY: y,
    vx: 0,
    vy: 0,
    grounded: true,
    stamina: 1,
    heat: 0,
    soakT: 0,
    dashT: 0,
    jumpHoldT: 0,
    jumpHolding: false,
    coyoteT: FOX.COYOTE,
    bufferT: 0,
    facing: 1,
    inWater: false,
    maxX: x,
    exposure: 0,
    smoky: false,
    closeCallArmed: false,
    heatWarnArmed: true,
    jumps: 0,
    dashes: 0,
    lands: 0,
    landImpact: 0,
    landSlope: 0,
    landClean: false,
  };
}

/** Speed the fox auto-runs toward on the current slope (no push/brake). */
function slopeTargetSpeed(slope: number, tune: MoveTuning = MOVE): number {
  if (slope > 0) return FOX.RUN_SPEED * (1 - FOX.UPHILL_SLOW * Math.min(1, slope / FOX.MAX_SLOPE));
  return FOX.RUN_SPEED * (1 + tune.DOWNHILL_FAST * Math.min(1, -slope / FOX.MAX_SLOPE));
}

/** Is a body at (x, y) standing/wading in water (not leaping over it)? Shared by the fox and followers. */
export function wadingAt(terrain: Terrain, x: number, y: number): boolean {
  const col = Math.floor(x);
  // A stream's bed is flat across its span, so its water surface is the bed plus WATER_DEPTH.
  return terrain.isWater(col) && y <= terrain.heightAt(col) + TERRAIN.WATER_DEPTH + FOX.WADE_TOLERANCE;
}

/** Is the fox standing/wading in water (not leaping over it)? */
function foxInWater(fox: FoxState, terrain: Terrain): boolean {
  return wadingAt(terrain, fox.x, fox.y);
}

/** How the ground under the fox shapes its movement (M4.9). Adding a medium is adding a row. */
interface Medium {
  /** Multiplier on every target speed (run, push, dash, walk back). */
  speed: number;
  /** Multiplier on the acceleration toward a target. */
  accel: number;
  /** Multiplier on the jump launch. */
  jump: number;
  /** Minimum deceleration (m/s²) when faster than the target or braking (0 = none). */
  drag: number;
}

const MEDIA = {
  land: { speed: 1, accel: 1, jump: 1, drag: 0 },
  water: { speed: FOX.WATER_SPEED_MULT, accel: FOX.WATER_ACCEL_MULT, jump: FOX.WATER_JUMP_MULT, drag: FOX.WATER_DRAG },
} as const satisfies Record<string, Medium>;

/** Movement, jump, dash, stamina. Pure physics, no fire. */
/** Impact speed along the ground normal for a touchdown on slope `s`. */
export function landingImpact(vx: number, vy: number, s: number): number {
  return Math.max(0, -(vy - s * vx)) / Math.sqrt(1 + s * s);
}

/** Nothing carried (A3). */
const UNLADEN: Readonly<FoxLoad> = Object.freeze({ speed: 1, jump: 1 });

export function moveFox(
  fox: FoxState,
  input: Input,
  terrain: Terrain,
  dt: number,
  events: GameEvent[],
  tune: MoveTuning = MOVE,
  load: Readonly<FoxLoad> = UNLADEN,
): void {
  fox.prevX = fox.x;
  fox.prevY = fox.y;
  const medium: Medium = foxInWater(fox, terrain) ? MEDIA.water : MEDIA.land;

  // Dash (ground or air).
  if (input.dashPressed) {
    if (fox.stamina >= FOX.DASH_COST) {
      fox.stamina -= FOX.DASH_COST;
      fox.vx += tune.DASH_BOOST * (fox.vx < -0.5 ? -1 : 1);
      fox.dashT = FOX.DASH_TIME;
      fox.dashes++;
    } else {
      events.push({ type: 'lowStamina' });
    }
  }

  const push = input.right && !input.left;
  const brake = input.left && !input.right;
  const slope = fox.grounded ? terrain.slopeAt(fox.x) : 0;
  let target: number;
  let rate: number;
  if (brake) {
    target = FOX.WALK_BACK * medium.speed;
    rate = fox.vx > 0 ? Math.max(FOX.BRAKE, medium.drag) : FOX.ACCEL * medium.accel;
  } else {
    target = (slopeTargetSpeed(slope, tune) + (push ? FOX.PUSH : 0)) * load.speed * medium.speed;
    rate = FOX.ACCEL * medium.accel;
  }
  if (fox.dashT > 0) {
    fox.dashT = Math.max(0, fox.dashT - dt);
    if (!brake) target += tune.DASH_BOOST * load.speed * medium.speed;
  }
  if (!fox.grounded) rate *= FOX.AIR_CONTROL;
  else if (!brake && fox.vx > target) rate = Math.max(tune.COAST_DECEL, medium.drag);
  const dv = target - fox.vx;
  const maxDv = rate * dt;
  fox.vx += dv > maxDv ? maxDv : dv < -maxDv ? -maxDv : dv;

  // Jump with coyote time and buffer.
  fox.coyoteT = fox.grounded ? FOX.COYOTE : Math.max(0, fox.coyoteT - dt);
  fox.bufferT = input.jumpPressed ? FOX.JUMP_BUFFER : Math.max(0, fox.bufferT - dt);
  if (fox.bufferT > 0 && (fox.grounded || fox.coyoteT > 0)) {
    fox.vy = FOX.JUMP_VY * load.jump * medium.jump;
    fox.grounded = false;
    fox.coyoteT = 0;
    fox.bufferT = 0;
    fox.jumpHoldT = 0;
    fox.jumpHolding = true;
    fox.jumps++;
  }

  let g = FOX.GRAVITY;
  let holding = false;
  if (fox.jumpHolding) {
    if (input.jumpHeld && fox.jumpHoldT < FOX.JUMP_HOLD_MAX && fox.vy > 0) {
      g *= FOX.JUMP_HOLD_GRAVITY;
      fox.jumpHoldT += dt;
      holding = true;
    } else {
      // Released early while still rising: cut the rise (tap = hop). Hold expiry doesn't cut.
      if (!input.jumpHeld && fox.vy > 0) fox.vy *= tune.JUMP_CUT;
      fox.jumpHolding = false;
    }
  }
  if (!holding && !fox.grounded) {
    if (Math.abs(fox.vy) < tune.APEX_HANG_VY) g *= tune.APEX_HANG_GRAVITY;
    if (fox.vy < 0) g *= tune.FALL_GRAVITY;
  }

  fox.x += fox.vx * dt;
  if (fox.x < 0) {
    fox.x = 0;
    if (fox.vx < 0) fox.vx = 0;
  }

  const ground = terrain.heightAt(fox.x);
  if (fox.grounded) {
    // Walk off a sharp crest: become airborne instead of snapping down.
    if (fox.y - ground > 0.6) {
      fox.grounded = false;
      fox.vy = 0;
    } else {
      fox.y = ground;
      fox.vy = 0;
    }
  }
  if (!fox.grounded) {
    fox.vy -= g * dt;
    if (fox.vy < -tune.MAX_FALL) fox.vy = -tune.MAX_FALL;
    fox.y += fox.vy * dt;
    if (fox.y <= ground) {
      land(fox, terrain, tune);
      fox.y = ground;
      fox.vy = 0;
      fox.grounded = true;
      fox.jumpHolding = false;
    }
  }
  const maxSpeed = tune.MAX_SPEED * load.speed;
  if (fox.vx > maxSpeed) fox.vx = maxSpeed;
  else if (fox.vx < -tune.MAX_SPEED) fox.vx = -tune.MAX_SPEED;

  if (fox.vx < -0.5) fox.facing = -1;
  else if (fox.vx > 0.5) fox.facing = 1;
  if (fox.x > fox.maxX) fox.maxX = fox.x;
}

/** Touchdown: record the impact for feel cues, apply the hard-landing dip or the clean-landing boost. */
function land(fox: FoxState, terrain: Terrain, tune: MoveTuning): void {
  const s = terrain.slopeAt(fox.x);
  const impact = landingImpact(fox.vx, fox.vy, s);
  const water = terrain.isWater(Math.floor(fox.x));
  let clean = false;
  if (fox.vx > 0 && !water) {
    if (impact > tune.LAND_HARD && s >= LANDING.DIP_MIN_SLOPE) {
      fox.vx -= tune.LAND_DIP_MAX * Math.min(1, (impact - tune.LAND_HARD) / LANDING.DIP_RANGE);
    } else if (s <= LANDING.CLEAN_SLOPE && impact < LANDING.CLEAN_MAX_IMPACT && tune.LAND_SLOPE_BOOST > 0) {
      fox.vx += tune.LAND_SLOPE_BOOST;
      clean = true;
    }
  }
  fox.lands++;
  fox.landImpact = impact;
  fox.landSlope = s;
  fox.landClean = clean;
}

/** Fire kinds and their `FOX.IN_FIRE_BASE` rows. */
const IN_FIRE_KINDS: readonly (readonly [FireKind, keyof typeof FOX.IN_FIRE_BASE])[] = [
  [KIND_WILD, 'WILD'],
  [KIND_BACKBURN, 'BACKBURN'],
];

/** Heat, soak and stamina regen from the fire and water around the fox. */
/** `smoke` is the smoothed visibility smoke at the fox (sim/smoke.ts); it drives `smoky`. */
export function exposeFox(fox: FoxState, terrain: Terrain, fire: FireGrid, wind: number, dt: number, events: GameEvent[], smoke: number): void {
  const inWater = foxInWater(fox, terrain);
  if (inWater) {
    if (!fox.inWater) events.push({ type: 'soaked' });
    fox.soakT = FOX.SOAK_TIME;
  } else {
    fox.soakT = Math.max(0, fox.soakT - dt);
  }
  fox.inWater = inWater;

  const exposure = fire.exposureAt(fox.x, FOX.HEAT_RADIUS, wind);
  fox.exposure = exposure;
  const nearGround = fox.y - terrain.heightAt(fox.x) < 1.2;
  const inFlames = nearGround ? fire.intensityAt(fox.x) : 0;
  let inFire = 0;
  if (fox.grounded && inFlames > 0) {
    for (const [kind, key] of IN_FIRE_KINDS) if (fire.burningKindAt(fox.x, kind)) inFire = Math.max(inFire, FOX.IN_FIRE_BASE[key]);
  }
  if (fox.soakT <= 0) fox.heat += (exposure * FOX.HEAT_GAIN + inFlames * FOX.IN_FIRE_HEAT + inFire) * dt;
  if (exposure < FOX.COOL_EXPOSURE) fox.heat -= FOX.HEAT_COOL * dt;
  fox.heat = Math.min(1, Math.max(0, fox.heat));

  fox.smoky = isSmoky(smoke);
  fox.stamina = Math.min(1, fox.stamina + FOX.STAMINA_REGEN * (fox.smoky ? FOX.SMOKE_REGEN_MULT : 1) * dt);

  if (fox.heat >= FOX.HEAT_WARN && fox.heatWarnArmed) {
    fox.heatWarnArmed = false;
    events.push({ type: 'heatWarning' });
  } else if (fox.heat < FOX.HEAT_WARN - 0.05) {
    fox.heatWarnArmed = true;
  }
  if (fox.heat > FOX.CLOSE_CALL_HIGH) fox.closeCallArmed = true;
  else if (fox.closeCallArmed && fox.heat < FOX.CLOSE_CALL_LOW) {
    fox.closeCallArmed = false;
    events.push({ type: 'closeCall', points: SCORE.CLOSE_CALL });
  }
}
