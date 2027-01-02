import { FOX, LANDING, MOVE, type MoveTuning } from '../config/rules/fox';
import { SCORE } from '../config/rules/world';
import { moveBody, type BodyState, type BodyTuning, type Load } from '../kernel/body';
import { wadingAt } from '../kernel/ground';
// FireGrid, not Hazard: standing in wildfire or backburn heats the fox at different rates (burn kind).
import { KIND_BACKBURN, KIND_WILD, type FireGrid, type FireKind } from './fire';
import { isSmoky } from './smoke';
import type { Terrain } from './terrain';
import type { GameEvent, Input } from './types';

/** The fox: a kernel body plus its heat, water and warning state. */
export interface FoxState extends BodyState {
  heat: number;
  soakT: number;
  inWater: boolean;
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
    jumps: 0,
    dashes: 0,
    lands: 0,
    landImpact: 0,
    landSlope: 0,
    landClean: false,
  };
}

/** The fox's movement constants for a feel preset (`MOVE` or `MOVE_M2`); built once per world. */
export function foxBody(move: MoveTuning): BodyTuning {
  return {
    RUN_SPEED: FOX.RUN_SPEED,
    PUSH: FOX.PUSH,
    WALK_BACK: FOX.WALK_BACK,
    ACCEL: FOX.ACCEL,
    BRAKE: FOX.BRAKE,
    AIR_CONTROL: FOX.AIR_CONTROL,
    UPHILL_SLOW: FOX.UPHILL_SLOW,
    MAX_SLOPE: FOX.MAX_SLOPE,
    JUMP_VY: FOX.JUMP_VY,
    GRAVITY: FOX.GRAVITY,
    JUMP_HOLD_MAX: FOX.JUMP_HOLD_MAX,
    JUMP_HOLD_GRAVITY: FOX.JUMP_HOLD_GRAVITY,
    COYOTE: FOX.COYOTE,
    JUMP_BUFFER: FOX.JUMP_BUFFER,
    DASH_TIME: FOX.DASH_TIME,
    DASH_COST: FOX.DASH_COST,
    WADE_TOLERANCE: FOX.WADE_TOLERANCE,
    ...move,
    ...LANDING,
    land: { speed: 1, accel: 1, jump: 1, drag: 0 },
    water: { speed: FOX.WATER_SPEED_MULT, accel: FOX.WATER_ACCEL_MULT, jump: FOX.WATER_JUMP_MULT, drag: FOX.WATER_DRAG },
  };
}

/** Nothing carried (A3). */
const UNLADEN: Readonly<Load> = Object.freeze({ speed: 1, jump: 1 });

/** The fox's mover: the kernel body with the fox's tuning and load. */
export function moveFox(
  fox: FoxState,
  input: Input,
  terrain: Terrain,
  dt: number,
  events: GameEvent[],
  tune: BodyTuning = foxBody(MOVE),
  load: Readonly<Load> = UNLADEN,
): void {
  moveBody(fox, input, terrain, tune, load, dt, events);
}

/** Fire kinds and their `FOX.IN_FIRE_BASE` rows. */
const IN_FIRE_KINDS: readonly (readonly [FireKind, keyof typeof FOX.IN_FIRE_BASE])[] = [
  [KIND_WILD, 'WILD'],
  [KIND_BACKBURN, 'BACKBURN'],
];

/**
 * Radiant pre-heat (M13.5 decision 36): heat per second from the wildfire head `gap` m behind the fox. 0 at or beyond
 * `FOX.PRE_HEAT_RANGE` and for a head past the fox (gap < 0; contact rules take over), rising linearly to the full
 * `FOX.PRE_HEAT_GAIN` for a head level with the fox (gap 0, decision 37). A spot fire ahead of the fox is the rightmost
 * wild column, so it makes the gap negative and the main head behind adds none (accepted, M13.5 decision 43).
 */
export function preHeat(gap: number): number {
  if (!(gap >= 0) || gap >= FOX.PRE_HEAT_RANGE) return 0;
  return FOX.PRE_HEAT_GAIN * (1 - gap / FOX.PRE_HEAT_RANGE);
}

/** Heat, soak and stamina regen from the fire and water around the fox. */
/** `smoke` is the smoothed visibility smoke at the fox (sim/smoke.ts); it drives `smoky`. */
/** `wildFront` is the wildfire head (`wildFrontX`, −Infinity with none); it drives the pre-heat. */
/** `sheltered`: the fox stands in a refuge's shelter zone (`inShelter`), which covers it from the pre-heat (decision 41). */
export function exposeFox(
  fox: FoxState,
  terrain: Terrain,
  fire: FireGrid,
  wind: number,
  dt: number,
  events: GameEvent[],
  smoke: number,
  wildFront: number,
  sheltered: boolean,
): void {
  const inWater = wadingAt(terrain, fox.x, fox.y, FOX.WADE_TOLERANCE);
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
  if (fox.soakT <= 0) {
    fox.heat += (exposure * FOX.HEAT_GAIN + inFlames * FOX.IN_FIRE_HEAT + inFire) * dt;
    const pre = sheltered ? 0 : preHeat(fox.x - wildFront);
    if (pre > 0 && fox.heat < FOX.PRE_HEAT_CEIL) fox.heat = Math.min(FOX.PRE_HEAT_CEIL, fox.heat + pre * dt);
  }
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
