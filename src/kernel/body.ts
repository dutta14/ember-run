import type { EventSink } from './events';
import { wadingAt, type Ground } from './ground';

/** Movement input: run on or brake, jump, dash. `jumpPressed` and `dashPressed` are true only on the step pressed. */
export interface BodyInput {
  right: boolean;
  left: boolean;
  jumpHeld: boolean;
  jumpPressed: boolean;
  dashPressed: boolean;
}

/** An auto-running body's movement state. */
export interface BodyState {
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  grounded: boolean;
  stamina: number;
  dashT: number;
  jumpHoldT: number;
  jumpHolding: boolean;
  coyoteT: number;
  bufferT: number;
  facing: 1 | -1;
  maxX: number;
  /** Monotonic action counters (read by feel cues; never by gameplay). */
  jumps: number;
  dashes: number;
  lands: number;
  /** Last touchdown: impact speed along the ground normal (m/s), slope, clean-landing boost given. */
  landImpact: number;
  landSlope: number;
  landClean: boolean;
}

/** What the body carries does to it: multipliers on its run speed and jump strength (1 = unladen). */
export interface Load {
  speed: number;
  jump: number;
}

/**
 * How the ground under the body shapes its movement: multipliers on every target speed (run, push, dash, walk back),
 * on the acceleration toward a target and on the jump launch, and a minimum deceleration (m/s², 0 = none) when
 * faster than the target or braking.
 */
interface Medium {
  speed: number;
  accel: number;
  jump: number;
  drag: number;
}

/** Every constant `moveBody` reads, passed in once by the game. */
export interface BodyTuning {
  RUN_SPEED: number;
  PUSH: number;
  WALK_BACK: number;
  ACCEL: number;
  BRAKE: number;
  AIR_CONTROL: number;
  UPHILL_SLOW: number;
  MAX_SLOPE: number;
  JUMP_VY: number;
  GRAVITY: number;
  JUMP_HOLD_MAX: number;
  JUMP_HOLD_GRAVITY: number;
  COYOTE: number;
  JUMP_BUFFER: number;
  DASH_TIME: number;
  DASH_COST: number;
  /** Height above the water surface that still counts as wading. */
  WADE_TOLERANCE: number;
  DOWNHILL_FAST: number;
  DASH_BOOST: number;
  /** Multiplier on vy when the jump button is released while still rising (1 = no cut). */
  JUMP_CUT: number;
  /** Below this |vy| while airborne, gravity × APEX_HANG_GRAVITY; while falling (vy < 0), × FALL_GRAVITY. */
  APEX_HANG_VY: number;
  APEX_HANG_GRAVITY: number;
  FALL_GRAVITY: number;
  MAX_FALL: number;
  /** Grounded, not braking, faster than the target: slow down at this rate. */
  COAST_DECEL: number;
  /** Impact speed (m/s, along the ground normal) where the landing dip starts. */
  LAND_HARD: number;
  LAND_DIP_MAX: number;
  /** Clean landing onto a downslope: +vx. */
  LAND_SLOPE_BOOST: number;
  MAX_SPEED: number;
  /** Clean: slope ≤ CLEAN_SLOPE, impact < CLEAN_MAX_IMPACT. Hard: dips on slope ≥ DIP_MIN_SLOPE, over DIP_RANGE past LAND_HARD. */
  CLEAN_SLOPE: number;
  CLEAN_MAX_IMPACT: number;
  DIP_MIN_SLOPE: number;
  DIP_RANGE: number;
  land: Medium;
  water: Medium;
}

/** Speed the body auto-runs toward on the current slope (no push/brake). */
function slopeTargetSpeed(slope: number, tune: BodyTuning): number {
  if (slope > 0) return tune.RUN_SPEED * (1 - tune.UPHILL_SLOW * Math.min(1, slope / tune.MAX_SLOPE));
  return tune.RUN_SPEED * (1 + tune.DOWNHILL_FAST * Math.min(1, -slope / tune.MAX_SLOPE));
}

/** Impact speed along the ground normal for a touchdown on slope `s`. */
export function landingImpact(vx: number, vy: number, s: number): number {
  return Math.max(0, -(vy - s * vx)) / Math.sqrt(1 + s * s);
}

/** Movement, jump, dash, stamina, landing and wading for one step. Pure physics, no hazard. */
export function moveBody(
  body: BodyState,
  input: BodyInput,
  ground: Ground,
  tune: BodyTuning,
  load: Readonly<Load>,
  dt: number,
  events: EventSink<{ readonly type: 'lowStamina' }>,
): void {
  body.prevX = body.x;
  body.prevY = body.y;
  const medium: Medium = wadingAt(ground, body.x, body.y, tune.WADE_TOLERANCE) ? tune.water : tune.land;

  // Dash (ground or air).
  if (input.dashPressed) {
    if (body.stamina >= tune.DASH_COST) {
      body.stamina -= tune.DASH_COST;
      body.vx += tune.DASH_BOOST * (body.vx < -0.5 ? -1 : 1);
      body.dashT = tune.DASH_TIME;
      body.dashes++;
    } else {
      events.push({ type: 'lowStamina' });
    }
  }

  const push = input.right && !input.left;
  const brake = input.left && !input.right;
  const slope = body.grounded ? ground.slopeAt(body.x) : 0;
  let target: number;
  let rate: number;
  if (brake) {
    target = tune.WALK_BACK * medium.speed;
    rate = body.vx > 0 ? Math.max(tune.BRAKE, medium.drag) : tune.ACCEL * medium.accel;
  } else {
    target = (slopeTargetSpeed(slope, tune) + (push ? tune.PUSH : 0)) * load.speed * medium.speed;
    rate = tune.ACCEL * medium.accel;
  }
  if (body.dashT > 0) {
    body.dashT = Math.max(0, body.dashT - dt);
    if (!brake) target += tune.DASH_BOOST * load.speed * medium.speed;
  }
  if (!body.grounded) rate *= tune.AIR_CONTROL;
  else if (!brake && body.vx > target) rate = Math.max(tune.COAST_DECEL, medium.drag);
  const dv = target - body.vx;
  const maxDv = rate * dt;
  body.vx += dv > maxDv ? maxDv : dv < -maxDv ? -maxDv : dv;

  // Jump with coyote time and buffer.
  body.coyoteT = body.grounded ? tune.COYOTE : Math.max(0, body.coyoteT - dt);
  body.bufferT = input.jumpPressed ? tune.JUMP_BUFFER : Math.max(0, body.bufferT - dt);
  if (body.bufferT > 0 && (body.grounded || body.coyoteT > 0)) {
    body.vy = tune.JUMP_VY * load.jump * medium.jump;
    body.grounded = false;
    body.coyoteT = 0;
    body.bufferT = 0;
    body.jumpHoldT = 0;
    body.jumpHolding = true;
    body.jumps++;
  }

  let g = tune.GRAVITY;
  let holding = false;
  if (body.jumpHolding) {
    if (input.jumpHeld && body.jumpHoldT < tune.JUMP_HOLD_MAX && body.vy > 0) {
      g *= tune.JUMP_HOLD_GRAVITY;
      body.jumpHoldT += dt;
      holding = true;
    } else {
      // Released early while still rising: cut the rise (tap = hop). Hold expiry doesn't cut.
      if (!input.jumpHeld && body.vy > 0) body.vy *= tune.JUMP_CUT;
      body.jumpHolding = false;
    }
  }
  if (!holding && !body.grounded) {
    if (Math.abs(body.vy) < tune.APEX_HANG_VY) g *= tune.APEX_HANG_GRAVITY;
    if (body.vy < 0) g *= tune.FALL_GRAVITY;
  }

  body.x += body.vx * dt;
  if (body.x < 0) {
    body.x = 0;
    if (body.vx < 0) body.vx = 0;
  }

  const floor = ground.heightAt(body.x);
  if (body.grounded) {
    // Walk off a sharp crest: become airborne instead of snapping down.
    if (body.y - floor > 0.6) {
      body.grounded = false;
      body.vy = 0;
    } else {
      body.y = floor;
      body.vy = 0;
    }
  }
  if (!body.grounded) {
    body.vy -= g * dt;
    if (body.vy < -tune.MAX_FALL) body.vy = -tune.MAX_FALL;
    body.y += body.vy * dt;
    if (body.y <= floor) {
      land(body, ground, tune);
      body.y = floor;
      body.vy = 0;
      body.grounded = true;
      body.jumpHolding = false;
    }
  }
  const maxSpeed = tune.MAX_SPEED * load.speed;
  if (body.vx > maxSpeed) body.vx = maxSpeed;
  else if (body.vx < -tune.MAX_SPEED) body.vx = -tune.MAX_SPEED;

  if (body.vx < -0.5) body.facing = -1;
  else if (body.vx > 0.5) body.facing = 1;
  if (body.x > body.maxX) body.maxX = body.x;
}

/** Touchdown: record the impact for feel cues, apply the hard-landing dip or the clean-landing boost. */
function land(body: BodyState, ground: Ground, tune: BodyTuning): void {
  const s = ground.slopeAt(body.x);
  const impact = landingImpact(body.vx, body.vy, s);
  const water = ground.isWater(Math.floor(body.x));
  let clean = false;
  if (body.vx > 0 && !water) {
    if (impact > tune.LAND_HARD && s >= tune.DIP_MIN_SLOPE) {
      body.vx -= tune.LAND_DIP_MAX * Math.min(1, (impact - tune.LAND_HARD) / tune.DIP_RANGE);
    } else if (s <= tune.CLEAN_SLOPE && impact < tune.CLEAN_MAX_IMPACT && tune.LAND_SLOPE_BOOST > 0) {
      body.vx += tune.LAND_SLOPE_BOOST;
      clean = true;
    }
  }
  body.lands++;
  body.landImpact = impact;
  body.landSlope = s;
  body.landClean = clean;
}
