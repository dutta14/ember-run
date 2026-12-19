import { FOX, SCORE } from '../config';
import type { FireGrid } from './fire';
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
  };
}

/** Speed the fox auto-runs toward on the current slope (no push/brake). */
export function slopeTargetSpeed(slope: number): number {
  if (slope > 0) return FOX.RUN_SPEED * (1 - FOX.UPHILL_SLOW * Math.min(1, slope / FOX.MAX_SLOPE));
  return FOX.RUN_SPEED * (1 + FOX.DOWNHILL_FAST * Math.min(1, -slope / FOX.MAX_SLOPE));
}

/** Is the fox standing/wading in water (not leaping over it)? */
export function foxInWater(fox: FoxState, terrain: Terrain): boolean {
  const col = Math.floor(fox.x);
  if (!terrain.isWater(col)) return false;
  const r = terrain.refugeAtCol(col);
  return r !== null && fox.y <= r.waterY + FOX.WADE_TOLERANCE;
}

/** Movement, jump, dash, stamina. Pure physics, no fire. */
export function moveFox(fox: FoxState, input: Input, terrain: Terrain, dt: number, events: GameEvent[]): void {
  fox.prevX = fox.x;
  fox.prevY = fox.y;

  // Dash (ground or air).
  if (input.dashPressed) {
    if (fox.stamina >= FOX.DASH_COST) {
      fox.stamina -= FOX.DASH_COST;
      fox.vx += FOX.DASH_BOOST * (fox.vx < -0.5 ? -1 : 1);
      fox.dashT = FOX.DASH_TIME;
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
    target = FOX.WALK_BACK;
    rate = fox.vx > 0 ? FOX.BRAKE : FOX.ACCEL;
  } else {
    target = slopeTargetSpeed(slope) + (push ? FOX.PUSH : 0);
    rate = FOX.ACCEL;
  }
  if (fox.dashT > 0) {
    fox.dashT = Math.max(0, fox.dashT - dt);
    if (!brake) target += FOX.DASH_BOOST;
  }
  if (!fox.grounded) rate *= FOX.AIR_CONTROL;
  const dv = target - fox.vx;
  const maxDv = rate * dt;
  fox.vx += dv > maxDv ? maxDv : dv < -maxDv ? -maxDv : dv;

  // Jump with coyote time and buffer.
  fox.coyoteT = fox.grounded ? FOX.COYOTE : Math.max(0, fox.coyoteT - dt);
  fox.bufferT = input.jumpPressed ? FOX.JUMP_BUFFER : Math.max(0, fox.bufferT - dt);
  if (fox.bufferT > 0 && (fox.grounded || fox.coyoteT > 0)) {
    fox.vy = FOX.JUMP_VY;
    fox.grounded = false;
    fox.coyoteT = 0;
    fox.bufferT = 0;
    fox.jumpHoldT = 0;
    fox.jumpHolding = true;
  }

  let g = FOX.GRAVITY;
  if (fox.jumpHolding) {
    if (input.jumpHeld && fox.jumpHoldT < FOX.JUMP_HOLD_MAX && fox.vy > 0) {
      g *= FOX.JUMP_HOLD_GRAVITY;
      fox.jumpHoldT += dt;
    } else {
      fox.jumpHolding = false;
    }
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
    fox.y += fox.vy * dt;
    if (fox.y <= ground) {
      fox.y = ground;
      fox.vy = 0;
      fox.grounded = true;
      fox.jumpHolding = false;
    }
  }

  if (fox.vx < -0.5) fox.facing = -1;
  else if (fox.vx > 0.5) fox.facing = 1;
  if (fox.x > fox.maxX) fox.maxX = fox.x;
}

/** Heat, soak and stamina regen from the fire and water around the fox. */
export function exposeFox(fox: FoxState, terrain: Terrain, fire: FireGrid, wind: number, dt: number, events: GameEvent[]): void {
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
  if (fox.soakT <= 0) fox.heat += (exposure * FOX.HEAT_GAIN + inFlames * FOX.IN_FIRE_HEAT) * dt;
  if (exposure < FOX.COOL_EXPOSURE) fox.heat -= FOX.HEAT_COOL * dt;
  fox.heat = Math.min(1, Math.max(0, fox.heat));

  fox.smoky = fire.exposureAt(fox.x, FOX.SMOKE_RADIUS, wind) > FOX.SMOKE_EXPOSURE;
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
