import { describe, expect, it } from 'vitest';
import { EXIT_3D } from '../../../config/look/actors/exit';
import { SHAKE_3D } from '../../../config/look/actors/shake';
import type { Species } from '../../../sim/species';
import { ActorFx } from '../actorsFx';
import type { Batch } from '../batch';
import { pickGlance, puffs, spray } from './leaverFx';
import { createLeaver, type Leaver } from './leavers';
import type { FollowerMem } from './parts';

/** M9.99 item 4 (design §1.6, §1.9, §2): the leavers' droplets, ash puffs and glance picks. */

const batch = { pushC: () => undefined } as unknown as Batch;
const fx = (): ActorFx => new ActorFx(batch, batch, batch);
const leaver = (id: number, kind: Species = 'rabbit', refugeId = 1): Leaver => createLeaver(id, kind, 'stream', refugeId, 0, 0, {} as FollowerMem, 0, 0, 0, Math.PI);

describe('the shake spray', () => {
  it.each(Object.entries(SHAKE_3D.drops))('flings none before FROM and exactly N of %s by TO, spread between', (_, d) => {
    const f = fx();
    let done = spray(f, d, d.FROM - 0.01, 0, 1, 0, 1, 0, 0, 1, 1);
    expect(done).toBe(0);
    done = spray(f, d, (d.FROM + d.TO) / 2, done, 1, 0, 1, 0, 0, 1, 1);
    expect(done).toBeGreaterThan(0);
    expect(done).toBeLessThan(d.N);
    done = spray(f, d, d.TO + 1, done, 1, 0, 1, 0, 0, 1, 1);
    expect(done).toBe(d.N);
    expect(f.live('droplet')).toBe(d.N);
  });
});

describe('ash puffs at footfalls', () => {
  /** Steps the rabbit's hop: every foot down, then all up, `n` times, `dt` apart. */
  function hop(f: ActorFx, l: Leaver, n: number, dt: number, emit = true): void {
    const down = new Uint8Array([1, 1, 1, 1]);
    const up = new Uint8Array([2, 2, 2, 2]);
    for (let i = 0; i < n; i++) {
      puffs(f, l, up, 2 * i * dt, 0, 0, 0, 1, emit);
      puffs(f, l, down, (2 * i + 1) * dt, 0, 0, 0, 1, emit);
    }
  }

  it('puffs on each rabbit landing, never more than MAX live for one animal', () => {
    const f = fx();
    hop(f, leaver(1), 10, 0.01);
    expect(f.live('ash')).toBe(EXIT_3D.puff.MAX);
  });

  it('puffs on one touchdown in two for a deer', () => {
    const f = fx();
    const l = leaver(1, 'deer');
    hop(f, l, 4, EXIT_3D.puff.LIFE);
    expect(l.steps).toBe(4);
    expect(f.live('ash')).toBe(2);
  });

  it('puffs nothing when it may not (Low, reduced motion, not walking)', () => {
    const f = fx();
    hop(f, leaver(1), 10, EXIT_3D.puff.LIFE, false);
    expect(f.live('ash')).toBe(0);
  });
});

describe('who glances back', () => {
  it('picks at most MAX of one refuge, about SHARE of many, never an owlet', () => {
    const list: Leaver[] = [];
    for (let id = 1; id <= 40; id++) {
      const l = leaver(id, 'rabbit', id % 10);
      pickGlance(l, list);
      list.push(l);
    }
    for (let r = 0; r < 10; r++) expect(list.filter((l) => l.refugeId === r && !Number.isNaN(l.glanceIn)).length).toBeLessThanOrEqual(EXIT_3D.glance.MAX);
    const g = list.filter((l) => !Number.isNaN(l.glanceIn));
    expect(g.length).toBeGreaterThan(5);
    for (const l of g) {
      expect(l.glanceIn).toBeGreaterThanOrEqual(EXIT_3D.glance.FROM);
      expect(l.glanceIn).toBeLessThanOrEqual(EXIT_3D.glance.TO);
    }
    for (let id = 1; id <= 20; id++) {
      const o = leaver(id, 'owlet', 100 + id);
      pickGlance(o, []);
      expect(o.glanceIn).toBeNaN();
    }
  });
});
