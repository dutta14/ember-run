import { BIOME_GAMEPLAY, mixGameplay } from '../biomes/gameplay';
import { BiomeSampler } from '../biomes/sampler';
import { PINE_ONLY, type BiomeSchedule } from '../biomes/schedule';
import { SIM } from '../config/rules/engine';
import { EMBER, MOVE, MOVE_M2 } from '../config/rules/fox';
import { LEVEL_1_OBJECTIVES, WORLD, type ObjectiveId } from '../config/rules/world';
import type { BodyTuning } from '../kernel/body';
import type { Rng } from '../kernel/rng';
import { runSystems, type System } from '../kernel/system';
import { createDirector, type DirectorState } from './director';
import { createEmbers, type EmberState } from './embers';
// FireGrid, not Hazard: the world owns the fire.
import { FireGrid } from './fire';
import { createFollowers, summarize, type FollowerState } from './followers';
import { createFox, foxBody, type FoxState } from './fox';
import { createMeadowState, type MeadowState } from './meadow';
import { REFUGE_RULES } from './refugeKinds';
import { RefugeRegistry } from './refugeRegistry';
import { refugeCenter, refugeDanger } from './refuges';
import { createOwletState, type OwletState } from './owlets';
import { deriveRng } from './rng';
import { createScore, totalScore, type ScoreState } from './scoring';
import { createSmoke, type SmokeState } from './smoke';
import { Terrain } from './terrain';
import type { GameEvent, Input, RefugeSnapshot, RunStats, Snapshot } from './types';
import { createWeather, effectiveWind, windTrend, type WeatherState } from './weather';
import type { WorldCtx, WorldState } from './worldCtx';
import { createWorldCtx, WORLD_SYSTEMS } from './worldSystems';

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
export class World implements WorldState {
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

  /** This step's events (swapped out by `drainEvents`). */
  events: GameEvent[] = [];
  private spare: GameEvent[] = [];
  readonly completed: Set<ObjectiveId>;
  readonly completedThisRun: ObjectiveId[] = [];
  /** The step's systems, in order (M9.5 §3.3), and their one ctx; both built here, never per step. */
  readonly systems: readonly System<WorldCtx>[];
  readonly ctx: WorldCtx;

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
    this.systems = WORLD_SYSTEMS;
    this.ctx = createWorldCtx(this);
  }

  /** Leftmost refuge still waiting on the fire (sheltering), or null. */
  leftmostShelterX0(): number | null {
    for (const r of this.refuges) if (r.state === 'sheltering') return r.def.x0;
    return null;
  }

  step(input: Input): void {
    if (this.over) return;
    const dt = SIM.DT;
    this.time += dt;
    this.steps++;
    this.ctx.input = input;
    runSystems(this.systems, this.ctx, dt);
    if (this.fox.heat >= 1) {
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
        // M9.98 criterion 51: a rock's pill counts to its crack's near edge, what the player runs to.
        const to = r.def.kind === 'rock' ? r.def.shelter.x0 : r.def.x0;
        if (nearest === null && to > fox.x && REFUGE_RULES[r.def.kind].showsDistance) {
          nearest = { dist: Math.max(0, Math.round(to - fox.x)), kind: r.def.kind };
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
