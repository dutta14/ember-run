import { BIOME_GAMEPLAY, mixGameplay } from '../biomes/gameplay';
import { BiomeSampler } from '../biomes/sampler';
import { PINE_ONLY } from '../biomes/schedule';
import { Terrain } from './terrain';
import { World } from './world';
import { NO_INPUT, type GameEvent, type Input } from './types';

export const RIGHT: Input = { ...NO_INPUT, right: true };

export function press(patch: Partial<Input>): Input {
  return { ...NO_INPUT, ...patch };
}

/** A seeded terrain on the production schedule, as `World` builds it. */
export function pineTerrain(seed: number): Terrain {
  return new Terrain(seed, new BiomeSampler(PINE_ONLY, BIOME_GAMEPLAY, mixGameplay));
}

/**
 * A seeded terrain flattened into a uniform strip: flat ground, no water, grass on every
 * column and no shrubs or trees, so fire rules can be tested in isolation.
 */
export function flatTerrain(seed = 1, xMax = 400, grass = 0.6, moisture = 0.1): Terrain {
  const t = pineTerrain(seed);
  t.ensure(xMax);
  t.height.fill(0);
  t.water.fill(0);
  t.groundFuel.fill(grass);
  t.shrubFuel.fill(0);
  t.canopyFuel.fill(0);
  t.moisture.fill(moisture);
  t.treeAt.fill(0);
  t.refuges.length = 0;
  t.trees.length = 0;
  return t;
}

export function setColumn(t: Terrain, col: number, patch: { ground?: number; shrub?: number; canopy?: number; water?: boolean; height?: number }): void {
  const i = t.idx(col);
  if (patch.ground !== undefined) t.groundFuel[i] = patch.ground;
  if (patch.shrub !== undefined) t.shrubFuel[i] = patch.shrub;
  if (patch.canopy !== undefined) t.canopyFuel[i] = patch.canopy;
  if (patch.water !== undefined) t.water[i] = patch.water ? 1 : 0;
  if (patch.height !== undefined) t.height[i] = patch.height;
}


interface RefugeScenario {
  state: string;
  protected: boolean;
  sheltered: number;
  events: GameEvent[];
  world: World;
}

/**
 * Run right with the first rabbit, optionally drop a backburn `offset` metres left of the
 * first stream, then wade in, hold position in the water and wait for the refuge to resolve.
 */
export function runRefugeScenario(seed: number, offset: number | null, maxTime = 200): RefugeScenario {
  const w = new World({ seed });
  const def = w.terrain.refuges[0];
  if (!def) throw new Error('no refuge');
  const events: GameEvent[] = [];
  let dropped = false;
  let holding = false;
  let sheltered = 0;
  while (w.time < maxTime && !w.over) {
    const fox = w.fox;
    let input = RIGHT;
    if (offset !== null && !dropped && fox.x >= def.x0 - offset) {
      w.grantEmber();
      input = press({ right: true, emberPressed: true });
      dropped = true;
    } else if (holding || (fox.x >= def.x0 + 1 && fox.inWater)) {
      holding = true;
      input = fox.vx > 0 || fox.x > (def.x0 + def.x1) / 2 ? press({ left: true }) : NO_INPUT;
    }
    w.step(input);
    for (const e of w.drainEvents()) {
      events.push(e);
      if (e.type === 'sheltered') sheltered = e.n;
    }
    const r = w.refuges.get(0);
    if (r && (r.state === 'banked' || r.state === 'failed')) break;
  }
  const r = w.refuges.get(0);
  return { state: r?.state ?? 'idle', protected: r?.protected ?? false, sheltered, events, world: w };
}
