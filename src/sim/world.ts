import { BIOME_GAMEPLAY, mixGameplay } from '../biomes/gameplay';
import { BiomeSampler } from '../biomes/sampler';
import { PINE_ONLY, type BiomeSchedule } from '../biomes/schedule';
import { SIM } from '../config/engine';
import { FIRE } from '../config/fire';
import { EMBER, MOVE, MOVE_M2 } from '../config/fox';
import { LEVEL_1_OBJECTIVES, WORLD, type ObjectiveId } from '../config/world';
import { wildFrontX } from './burnKind';
import { createDirector, stepDirector, updatePressure, type DirectorState } from './director';
import { createEmbers, stepEmbers, type EmberState } from './embers';
// FireGrid, not Hazard: the world owns and steps the fire.
import { FireGrid } from './fire';
import {
  createFollowers,
  resolveSheltered,
  shelteredWeight,
  stepEscapes,
  stepFollowers,
  summarize,
  type FollowerState,
} from './followers';
import { createFox, exposeFox, foxBody, moveFox, type FoxState } from './fox';
import { createMeadowState, stepMeadows, type MeadowState } from './meadow';
import { stepCommit } from './refugeCommit';
import { REFUGE_RULES } from './refugeKinds';
import { RefugeRegistry } from './refugeRegistry';
import { closeCallPoints, refugeBankPoints, refugeCenter, refugeDanger, stepRefuge } from './refuges';
import { createOwletState, stepOwlets, type OwletState } from './owlets';
import type { BodyTuning } from '../kernel/body';
import type { Rng } from '../kernel/rng';
import { deriveRng } from './rng';
import { createScore, distanceFrom, newlyCompleted, totalScore, type ScoreState } from './scoring';
import { createSmoke, stepSmoke, type SmokeState } from './smoke';
import { foxLoad } from './species';
import { Terrain } from './terrain';
import { stepTrample } from './trample';
import type { GameEvent, Input, RefugeSnapshot, RunStats, Snapshot } from './types';
import { createWeather, effectiveWind, stepWeather, windTrend, type WeatherState } from './weather';

interface WorldOptions {
  seed: number;
  /** Objectives already completed in earlier runs (never re-announced). */
  completedObjectives?: readonly ObjectiveId[];
  /** M3 movement tuning (default on). `false` = M2 movement, for the `?feel=0` A/B arm. */
  feel?: boolean;
  /** Which biome covers which x (default `PINE_ONLY`). */
  biomes?: BiomeSchedule;
}

/** Owns the whole simulation. `step` is deterministic for a given seed and input sequence. */
export class World {
  readonly seed: number;
  /** The schedule this run was built with; renderers rebuild their samplers only when it is a different object. */
  readonly biomes: BiomeSchedule;
  readonly terrain: Terrain;
  readonly fire: FireGrid;
  readonly fox: FoxState;
  readonly embers: EmberState;
  readonly followers: FollowerState;
  /** Every refuge by id (A9); iterate in x0 order, never index. */
  readonly refuges = new RefugeRegistry();
  readonly meadows: MeadowState = createMeadowState();
  readonly director: DirectorState;
  readonly score: ScoreState;
  readonly rng: Rng;
  readonly weather: WeatherState;
  readonly smoke: SmokeState = createSmoke();
  readonly owlets: OwletState;
  time = 0;
  steps = 0;
  over: RunStats | null = null;
  readonly body: BodyTuning;

  private events: GameEvent[] = [];
  private spare: GameEvent[] = [];
  private readonly completed: Set<ObjectiveId>;
  private readonly completedThisRun: ObjectiveId[] = [];

  constructor(opts: WorldOptions) {
    this.seed = opts.seed >>> 0;
    this.rng = deriveRng(this.seed, 'runtime');
    this.weather = createWeather(this.seed);
    this.owlets = createOwletState(this.seed);
    this.biomes = opts.biomes ?? PINE_ONLY;
    const biome = new BiomeSampler(this.biomes, BIOME_GAMEPLAY, mixGameplay);
    this.terrain = new Terrain(this.seed, biome);
    // One fire table per world, from biome 0 (architecture §5.5): never looked up per cell or per step.
    this.fire = new FireGrid(this.terrain, biome.def(0).fire);
    this.fox = createFox(this.terrain, WORLD.FOX_START_X);
    this.embers = createEmbers();
    this.followers = createFollowers();
    this.score = createScore();
    this.completed = new Set(opts.completedObjectives ?? []);
    this.body = foxBody(opts.feel === false ? MOVE_M2 : MOVE);
    this.refuges.sync(this.terrain);
    for (let c = WORLD.START_FIRE_FROM; c <= WORLD.START_FIRE_TO; c++) {
      this.fire.ignite(c, 0);
      this.fire.ignite(c, 1);
      this.fire.ignite(c, 2);
    }
    this.director = createDirector(WORLD.START_FIRE_TO, this.rng);
    this.fire.setWindow(WORLD.MIN_X, this.fox.x + WORLD.ACTIVE_AHEAD);
  }

  /** Leftmost refuge still waiting on the fire (sheltering), or null. */
  leftmostShelterX0(): number | null {
    for (const r of this.refuges) if (r.state === 'sheltering') return r.def.x0;
    return null;
  }

  private refugeSpan = (id: number): { x0: number; x1: number; waterY: number } | null => {
    const r = this.refuges.get(id);
    return r ? r.def : null;
  };

  private onEscape = (refugeId: number, n: number): void => {
    const r = this.refuges.get(refugeId);
    this.events.push({ type: 'rabbitsEscaping', refugeId, kind: r?.def.kind ?? 'stream', n, protected: r?.protected ?? false });
  };

  private onArrive = (refugeId: number): void => {
    const r = this.refuges.get(refugeId);
    if (!r) return;
    if (r.state === 'idle') r.state = 'sheltering';
    if (r.state === 'banked') {
      // A straggler reaching an already-banked refuge is saved too (no second protection bonus).
      const weight = shelteredWeight(this.followers, refugeId);
      const n = resolveSheltered(this.followers, refugeId, 'banked', this.time);
      const points = refugeBankPoints(r, weight, false);
      this.score.saved += n;
      this.score.bankPoints += points;
      this.events.push({ type: 'refugeBanked', refugeId, n, protected: r.protected, points, kind: r.def.kind });
      return;
    }
    if (r.state === 'failed') {
      for (const rabbit of this.followers.rabbits) {
        if (rabbit.state === 'sheltered' && rabbit.refugeId === refugeId) {
          rabbit.state = 'scattered';
          rabbit.stateT = this.time;
          this.events.push({ type: 'followerScattered', id: rabbit.id, species: rabbit.kind });
        }
      }
      return;
    }
    r.count++;
    this.events.push({ type: 'sheltered', refugeId, n: r.count, kind: r.def.kind });
  };

  step(input: Input): void {
    if (this.over) return;
    const dt = SIM.DT;
    this.time += dt;
    this.steps++;
    const fox = this.fox;

    this.terrain.ensure(fox.x + WORLD.GENERATE_AHEAD);
    this.fire.sync();
    this.refuges.sync(this.terrain);

    moveFox(fox, input, this.terrain, dt, this.events, this.body, foxLoad(this.followers));
    this.score.distance = distanceFrom(fox.maxX, WORLD.FOX_START_X);
    updatePressure(this.director, this.score.distance, this.terrain.biome.at(fox.x).wind.MULT);
    stepWeather(this.weather, this.score.distance, dt, this.events);
    const wind = this.wind;

    const shelterX0 = this.leftmostShelterX0();
    const front = this.frontX;
    let lo = Math.min(front - WORLD.ACTIVE_FRONT_MARGIN, fox.x - WORLD.ACTIVE_BEHIND);
    lo = Math.max(lo, fox.x - WORLD.ACTIVE_BEHIND - 60);
    if (shelterX0 !== null) lo = Math.min(lo, shelterX0 - WORLD.ACTIVE_REFUGE_MARGIN);
    this.fire.setWindow(lo, fox.x + WORLD.ACTIVE_AHEAD);
    this.fire.spotCeil = Math.floor(fox.x - FIRE.SPOT_BEHIND_FOX);
    this.fire.step(dt, wind, this.director.dryness + this.weather.effect.fuelDry, this.rng, this.director.spotScale);
    for (const s of this.fire.spots) this.events.push({ type: 'spotFire', fromX: s.fromX, toX: s.toX });

    const smoke = stepSmoke(this.smoke, this.fire, fox.x, wind, this.weather.effect, dt);
    exposeFox(fox, this.terrain, this.fire, wind, dt, this.events, smoke);
    stepEmbers(this.embers, fox, input.emberPressed, this.terrain, this.fire, this.time, dt, this.events);

    // One wildfire front per step (backburns excluded) for every rule that asks where the wildfire is.
    const wildFront = wildFrontX(this.fire);
    stepMeadows(this.meadows, this.refuges, this.fire, this.terrain, fox.x, this.followers, dt, this.events, wildFront);
    stepCommit(this.refuges, fox, this.followers, this.time, dt, this.events);
    stepFollowers(this.followers, fox, this.terrain, this.fire, wind, this.time, dt, this.events, this.refugeSpan, this.onArrive);
    stepTrample(this.fire, this.followers.rabbits);
    stepOwlets(this.owlets, { followers: this.followers, terrain: this.terrain, fire: this.fire, distance: this.score.distance, foxX: fox.x, wildFrontX: wildFront, time: this.time, events: this.events });

    for (const r of this.refuges) {
      const outcome = stepRefuge(r, this.fire, this.embers.backburns, wind, dt, wildFront);
      if (outcome === 'failed') {
        const n = resolveSheltered(this.followers, r.def.id, 'scattered', this.time);
        this.score.ranOff += n;
        this.events.push({ type: 'refugeFailed', refugeId: r.def.id, n, kind: r.def.kind });
      } else if (outcome === 'banked') {
        const weight = shelteredWeight(this.followers, r.def.id);
        const n = resolveSheltered(this.followers, r.def.id, 'banked', this.time);
        const points = refugeBankPoints(r, weight, r.protected);
        this.score.saved += n;
        this.score.bankPoints += points;
        if (r.protected) this.score.refugesProtected++;
        this.events.push({ type: 'refugeBanked', refugeId: r.def.id, n, protected: r.protected, points, kind: r.def.kind });
        const cc = closeCallPoints(r);
        if (cc > 0) this.events.push({ type: 'refugeCloseCall', refugeId: r.def.id, kind: r.def.kind, points: cc });
      }
    }

    stepEscapes(this.followers, this.time, this.onEscape);

    stepDirector(this.director, {
      foxX: fox.x,
      fire: this.fire,
      terrain: this.terrain,
      embers: this.embers,
      rng: this.rng,
      time: this.time,
      dt,
      leftmostShelterX0: this.leftmostShelterX0(),
    });

    for (let i = 0; i < this.events.length; i++) {
      const e = this.events[i];
      if (e?.type === 'followerScattered') this.score.ranOff++;
      else if (e?.type === 'closeCall' || e?.type === 'refugeCloseCall') this.score.closeCallPoints += e.points;
    }

    for (const id of newlyCompleted(LEVEL_1_OBJECTIVES, this.score, this.completed)) {
      this.completed.add(id);
      this.completedThisRun.push(id);
      this.events.push({ type: 'objectiveComplete', id });
    }

    if (fox.heat >= 1) {
      this.over = this.runStats();
      this.events.push({ type: 'runOver', reason: 'heat' });
    }
  }

  /** Events since the last drain (the returned array is reused on the next drain). */
  drainEvents(): readonly GameEvent[] {
    const out = this.events;
    this.events = this.spare;
    this.events.length = 0;
    this.spare = out;
    return out;
  }

  runStats(): RunStats {
    let stillSheltering = 0;
    for (const r of this.refuges) if (r.state === 'sheltering') stillSheltering += r.count;
    return {
      score: totalScore(this.score),
      distance: this.score.distance,
      saved: this.score.saved,
      ranOff: this.score.ranOff,
      refugesProtected: this.score.refugesProtected,
      stillSheltering,
      objectivesCompleted: [...this.completedThisRun],
    };
  }

  /** Debug/test hook: put an ember in the fox's mouth. */
  grantEmber(): void {
    this.embers.carried = { life: EMBER.LIFE, fadingAnnounced: false };
  }

  snapshot(): Snapshot {
    const fox = this.fox;
    const carried = this.embers.carried;
    // Right edge of the rightmost burning column (or of the last one, once the fire is out).
    const front = this.frontX + 1;
    let nearest: Snapshot['nearestRefugeAhead'] = null;
    const refuges: RefugeSnapshot[] = [];
    for (const r of this.refuges) {
      if (r.def.x0 < this.terrain.generatedTo) {
        if (nearest === null && r.def.x0 > fox.x && REFUGE_RULES[r.def.kind].showsDistance) {
          nearest = { dist: Math.max(0, Math.round(r.def.x0 - fox.x)), kind: r.def.kind };
        }
        refuges.push({
          id: r.def.id,
          x0: r.def.x0,
          x1: r.def.x1,
          kind: r.def.kind,
          state: r.state,
          count: r.count,
          danger: refugeDanger(r),
          failAccum: r.failAccum,
          protected: r.protected,
        });
      }
    }
    const objectives = {} as Record<ObjectiveId, boolean>;
    for (const o of LEVEL_1_OBJECTIVES) objectives[o.id] = this.completed.has(o.id);
    return {
      seed: this.seed,
      time: this.time,
      distance: this.score.distance,
      score: totalScore(this.score),
      heat: fox.heat,
      stamina: fox.stamina,
      smoky: fox.smoky,
      following: this.followers.line.length,
      saved: this.score.saved,
      carryingEmber: carried !== null,
      emberLife: carried ? carried.life : 0,
      soaked: fox.soakT > 0,
      soakT: fox.soakT,
      wind: this.wind,
      fireGap: fox.x - front,
      nearestRefugeAhead: nearest,
      animals: summarize(this.followers, fox.x),
      refuges,
      objectives,
      foxX: fox.x,
      frontX: front,
      over: this.over,
      smoke: this.smoke.value,
      windTrend: windTrend(this.weather),
    };
  }

  /** Rightmost burning column of any kind, or where the fire last was once it is out. */
  get frontX(): number {
    return this.fire.burningCount > 0 ? this.fire.frontX : this.director.lastFrontX;
  }

  /** The director's base wind with the current shift applied (what every wind reader uses). */
  get wind(): number {
    return effectiveWind(this.director.wind, this.weather);
  }

  /** Centre of a refuge (render helper). */
  refugeCenter(id: number): number {
    const r = this.refuges.get(id);
    return r ? refugeCenter(r) : 0;
  }
}
