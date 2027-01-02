import { FIRE } from '../config/rules/fire';
import { LEVEL_1_OBJECTIVES, WORLD } from '../config/rules/world';
import type { System } from '../kernel/system';
import { stepZones } from '../kernel/zone';
import { wildFrontX } from './burnKind';
import { stepDirector, updatePressure } from './director';
import { stepEmbers } from './embers';
import { stepEscapes, stepFollowers } from './followers';
import { exposeFox, moveFox } from './fox';
import { stepMeadows } from './meadow';
import { stepOwlets } from './owlets';
import { stepCommit } from './refugeCommit';
import { inShelter, rulesOf } from './refugeKinds';
import { arrive, REFUGE_ZONE } from './refugeZone';
import { distanceFrom, newlyCompleted } from './scoring';
import { stepSmoke } from './smoke';
import { foxLoad } from './species';
import { stepTrample } from './trample';
import { NO_INPUT } from './types';
import { stepWeather } from './weather';
import type { WorldCtx, WorldState } from './worldCtx';

/**
 * `World.step` as a system list (M9.5 §3.3, R-4): today's exact order, RNG draws and sampling points. Systems are
 * stateless; everything a later system reads from an earlier one in the same step goes through the ctx.
 */

type WorldSystem = System<WorldCtx>;

const terrain: WorldSystem = {
  id: 'terrain',
  step: ({ w }) => w.terrain.ensure(w.fox.x + WORLD.GENERATE_AHEAD),
};

const fireSync: WorldSystem = { id: 'fireSync', step: ({ w }) => w.fire.sync() };

const refugeSync: WorldSystem = { id: 'refugeSync', step: ({ w }) => w.refuges.sync(w.terrain) };

const move: WorldSystem = {
  id: 'move',
  step: ({ w, input }, dt) => moveFox(w.fox, input, w.terrain, dt, w.events, w.body, foxLoad(w.followers)),
};

const pressure: WorldSystem = {
  id: 'pressure',
  step: ({ w }) => {
    w.score.distance = distanceFrom(w.fox.maxX, WORLD.FOX_START_X);
    updatePressure(w.director, w.score.distance, w.terrain.biome.at(w.fox.x).wind.MULT);
  },
};

/** Steps the weather, then samples the wind every later system reads this step. */
const weather: WorldSystem = {
  id: 'weather',
  step: (c, dt) => {
    stepWeather(c.w.weather, c.w.score.distance, dt, c.w.events);
    c.wind = c.w.wind;
  },
};

/** Moves the active window (first shelter lookup), sets the spot ceiling, steps the fire and reports spot fires. */
const fire: WorldSystem = {
  id: 'fire',
  step: ({ w, wind }, dt) => {
    const fox = w.fox;
    const shelterX0 = w.leftmostShelterX0();
    const front = w.frontX;
    let lo = Math.min(front - WORLD.ACTIVE_FRONT_MARGIN, fox.x - WORLD.ACTIVE_BEHIND);
    lo = Math.max(lo, fox.x - WORLD.ACTIVE_BEHIND - 60);
    if (shelterX0 !== null) lo = Math.min(lo, shelterX0 - WORLD.ACTIVE_REFUGE_MARGIN);
    w.fire.setWindow(lo, fox.x + WORLD.ACTIVE_AHEAD);
    w.fire.spotCeil = Math.floor(fox.x - FIRE.SPOT_BEHIND_FOX);
    w.fire.step(dt, wind, w.director.dryness + w.weather.effect.fuelDry, w.rng, w.director.spotScale);
    for (const s of w.fire.spots) w.events.push({ type: 'spotFire', fromX: s.fromX, toX: s.toX });
  },
};

const smoke: WorldSystem = {
  id: 'smoke',
  step: (c, dt) => {
    const w = c.w;
    c.smoke = stepSmoke(w.smoke, w.fire, w.fox.x, c.wind, w.weather.effect, dt);
  },
};

const exposure: WorldSystem = {
  id: 'exposure',
  step: ({ w, wind, smoke }, dt) => exposeFox(w.fox, w.terrain, w.fire, wind, dt, w.events, smoke, wildFrontX(w.fire), inShelter(w.refuges, w.fox.x)),
};

const embers: WorldSystem = {
  id: 'embers',
  step: ({ w, input }, dt) => stepEmbers(w.embers, w.fox, input.emberPressed, w.terrain, w.fire, w.time, dt, w.events),
};

/** Samples the wildfire front once (backburns excluded) for every later rule, then runs the meadow lifecycle. */
const meadows: WorldSystem = {
  id: 'meadows',
  step: (c, dt) => {
    const w = c.w;
    c.wildFront = wildFrontX(w.fire);
    stepMeadows(w.meadows, w.refuges, w.fire, w.terrain, w.fox.x, w.followers, dt, w.events, c.wildFront);
  },
};

const commit: WorldSystem = {
  id: 'commit',
  step: ({ w }, dt) => void stepCommit(w.refuges, w.fox, w.followers, w.time, dt, w.events),
};

/** Arrivals (`onArrive`) resolve synchronously inside this step. */
const followers: WorldSystem = {
  id: 'followers',
  step: (c, dt) => {
    const w = c.w;
    stepFollowers(w.followers, w.fox, w.terrain, w.fire, c.wind, w.time, dt, w.events, c.refugeSpan, c.onArrive);
  },
};

const trample: WorldSystem = { id: 'trample', step: ({ w }) => void stepTrample(w.fire, w.followers.rabbits) };

/** Owlets draw from their own RNG stream, never the world's. */
const owlets: WorldSystem = {
  id: 'owlets',
  step: ({ w, wildFront }) =>
    stepOwlets(w.owlets, {
      followers: w.followers,
      terrain: w.terrain,
      fire: w.fire,
      distance: w.score.distance,
      foxX: w.fox.x,
      wildFrontX: wildFront,
      time: w.time,
      events: w.events,
    }),
};

const refuges: WorldSystem = { id: 'refuges', step: (c, dt) => stepZones(c.w.refuges.all(), REFUGE_ZONE, c, dt) };

const escapes: WorldSystem = { id: 'escapes', step: (c) => stepEscapes(c.w.followers, c.w.time, c.onEscape) };

/** Draws from the world RNG after the fire; second shelter lookup, after refuges resolved and animals escaped. */
const director: WorldSystem = {
  id: 'director',
  step: ({ w }, dt) =>
    stepDirector(w.director, {
      foxX: w.fox.x,
      fire: w.fire,
      terrain: w.terrain,
      embers: w.embers,
      rng: w.rng,
      time: w.time,
      dt,
      leftmostShelterX0: w.leftmostShelterX0(),
    }),
};

/** Scores this step's scatters and close calls, before objectives and the run-over check read the score. */
const tally: WorldSystem = {
  id: 'tally',
  step: ({ w }) => {
    const events = w.events;
    for (let i = 0; i < events.length; i++) {
      const e = events[i];
      if (e?.type === 'followerScattered') w.score.ranOff++;
      else if (e?.type === 'closeCall' || e?.type === 'refugeCloseCall') w.score.closeCallPoints += e.points;
    }
  },
};

const objectives: WorldSystem = {
  id: 'objectives',
  step: ({ w }) => {
    for (const id of newlyCompleted(LEVEL_1_OBJECTIVES, w.score, w.completed)) {
      w.completed.add(id);
      w.completedThisRun.push(id);
      w.events.push({ type: 'objectiveComplete', id });
    }
  },
};

/** Ember Run's systems in step order (pinned by `worldSystems.test.ts`). Stateless, so every world shares them. */
export const WORLD_SYSTEMS: readonly WorldSystem[] = [
  terrain,
  fireSync,
  refugeSync,
  move,
  pressure,
  weather,
  fire,
  smoke,
  exposure,
  embers,
  meadows,
  commit,
  followers,
  trample,
  owlets,
  refuges,
  escapes,
  director,
  tally,
  objectives,
];

/** The world's one ctx: built in its constructor with its callbacks bound once; the input is assigned each step. */
export function createWorldCtx(w: WorldState): WorldCtx {
  // One zone object reused per call: the followers step reads it at once, so no allocation per animal per step.
  const zone = { x0: 0, x1: 0, waterY: 0 };
  return {
    w,
    input: NO_INPUT,
    wind: 0,
    smoke: 0,
    wildFront: 0,
    refugeSpan: (id) => {
      const def = w.refuges.get(id)?.def;
      if (!def) return null;
      const s = rulesOf(def).shelterZone(def);
      zone.x0 = s.x0;
      zone.x1 = s.x1;
      zone.waterY = def.waterY;
      return zone;
    },
    onArrive: (refugeId) => arrive(w, refugeId),
    onEscape: (refugeId, n) => {
      const r = w.refuges.get(refugeId);
      w.events.push({ type: 'rabbitsEscaping', refugeId, kind: r?.def.kind ?? 'stream', n, protected: r?.protected ?? false });
    },
  };
}
