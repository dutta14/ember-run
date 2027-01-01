import { describe, expect, it } from 'vitest';
import { REFUGE_KINDS } from '../../../config/rules/animals';
import { addAnimal } from '../../../sim/followers';
import { World } from '../../../sim/world';
import type { Frame } from '../frame';
import { restShake } from '../species/followerShake';
import { FOLLOWER_MOTION } from '../species/motion';
import type { FollowerMem, Placement, StateCtx } from './parts';
import { RockCrawl } from './rockCrawl';
import { crackFloor } from '../../shared/rockShelter';
import type { RefugeDefOf } from '../../../sim/terrain';

function rockWorld(): World {
  for (let seed = 1; seed <= 60; seed++) {
    const w = new World({ seed });
    w.terrain.ensure(1200);
    w.refuges.sync(w.terrain);
    if ([...w.refuges].some((r) => r.def.kind === 'rock')) return w;
  }
  throw new Error('no rock in seeds 1–60');
}

const placement = (): Placement => ({ x: 0, y: 0, z: 0, yaw: 0, hop: 0, sq: 1, ear: 0, shrink: 1, sink: 0, stride: 0, fold: 0, lean: 0, headPitch: 0, headYaw: 0, beak: 0, airK: 0, jumpK: 0, speed: 0, mode: 0, top: 0, wade: 0, shake: restShake(), plant: null, roll: 0, flap: 0 });

describe('RockCrawl', () => {
  it('reports a sheltered follower drawn inside the mouth only once its crawl is done (diagnostics)', () => {
    const w = rockWorld();
    const ref = [...w.refuges].find((r) => r.def.kind === 'rock');
    if (!ref || ref.def.kind !== 'rock') throw new Error('no rock');
    const x = ref.def.shelter.x0 + 1;
    const a = addAnimal(w.followers, 'rabbit', x, w.terrain.heightAt(x), w.time);
    a.state = 'sheltered';
    a.refugeId = ref.def.id;
    a.stateT = w.time;
    const crawl = new RockCrawl();
    const mem = { phase: 0, lastX: x, lastY: 0, lastZ: 0, fromX: 0, fromY: 0, fromZ: 0, hasFrom: false } as FollowerMem;
    const at = (t: number): { inside: number; held: number } => {
      const f = { time: t, flags: { reducedMotion: false }, world: { time: t } } as unknown as Frame;
      crawl.plan([a], w.refuges, w.terrain, 1);
      const ctx: StateCtx = { f, r: a, m: mem, b: FOLLOWER_MOTION.rabbit, Sr: 1, Sa: 1, calm: 1, dt: 0 };
      expect(crawl.pose(ctx, placement(), ref)).toBe(true);
      const fact = crawl.facts().find((s) => s.id === ref.def.id);
      return { inside: fact?.drawnInShelter ?? -1, held: fact?.sheltered ?? -1 };
    };
    expect(at(a.stateT)).toEqual({ inside: 0, held: 1 });
    expect(at(a.stateT + REFUGE_KINDS.rock.CRAWL_S + 0.1)).toEqual({ inside: 1, held: 1 });
  });

  it('lays the crack floor on the base height, the same before and after the rock\'s columns are generated (review)', () => {
    let found: { early: World; late: World; def: RefugeDefOf<'rock'> } | null = null;
    for (let seed = 1; seed <= 200 && !found; seed++) {
      const early = new World({ seed });
      for (let x = 512; x < 4000 && !found; x += 256) {
        early.terrain.ensure(x);
        early.refuges.sync(early.terrain);
        const def = early.terrain.refuges.find((d): d is RefugeDefOf<'rock'> => d.kind === 'rock' && d.x0 - 4 > early.terrain.generatedTo);
        if (!def) continue;
        const late = new World({ seed });
        late.terrain.ensure(def.x1 + 64);
        late.refuges.sync(late.terrain);
        found = { early, late, def };
      }
    }
    if (!found) throw new Error('no rock planned beyond the generated edge');
    const { def } = found;
    const settledY = (w: World): number => {
      const ref = [...w.refuges].find((r) => r.def.id === def.id);
      if (!ref) throw new Error('rock not in the registry');
      const x = def.shelter.x0 + 1;
      const a = addAnimal(w.followers, 'rabbit', x, 0, w.time);
      a.state = 'sheltered';
      a.refugeId = def.id;
      a.stateT = w.time;
      const crawl = new RockCrawl();
      const mem = { phase: 0, lastX: x, lastY: 0, lastZ: 0, fromX: 0, fromY: 0, fromZ: 0, hasFrom: false } as FollowerMem;
      const t = a.stateT + REFUGE_KINDS.rock.CRAWL_S + 1;
      const f = { time: t, flags: { reducedMotion: true }, world: { time: t } } as unknown as Frame;
      crawl.plan([a], w.refuges, w.terrain, 1);
      const o = placement();
      expect(crawl.pose({ f, r: a, m: mem, b: FOLLOWER_MOTION.rabbit, Sr: 1, Sa: 1, calm: 1, dt: 0 }, o, ref)).toBe(true);
      return o.y;
    };
    const yEarly = settledY(found.early);
    expect(yEarly).toBeCloseTo(settledY(found.late), 6);
    const floor = crackFloor(def, (x) => found.early.terrain.baseHeight(x));
    expect(yEarly).toBeGreaterThanOrEqual(floor - 1e-6);
    expect(yEarly).toBeLessThan(floor + 1);
  });
});
