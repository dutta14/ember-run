import { REFUGE_KINDS } from '../config/rules/animals';
import { arrive, REFUGE_ZONE } from './refugeZone';
import type { Rabbit } from './followers';
import { createRefuge, refugeBankPoints, type Refuge } from './refuges';
import type { RefugeDef } from './terrain';
import { NO_INPUT, type GameEvent } from './types';
import { World } from './world';

const ROCK = REFUGE_KINDS.rock;

/** M9.5 QA: Ember Run's drop-zone rule settles a refuge exactly as `World.step` did before the kernel move. */

function world(): World {
  const w = new World({ seed: 1 });
  w.step(NO_INPUT);
  w.drainEvents();
  return w;
}

function shelter(w: World, refugeId: number, n: number): Rabbit[] {
  const out: Rabbit[] = [];
  for (let i = 0; i < n; i++) {
    const id = 2000 + w.followers.rabbits.length;
    const r: Rabbit = { id, kind: 'rabbit', x: 0, y: 0, prevX: 0, prevY: 0, vx: 0, state: 'sheltered', delaySteps: 0, refugeId, scareT: 0, lineFullNotified: false, stateT: 0 };
    w.followers.rabbits.push(r);
    out.push(r);
  }
  return out;
}

function rockRefuge(w: World): Refuge {
  const def = w.terrain.refuges[0];
  if (!def) throw new Error('missing refuge');
  const r = createRefuge({ ...def, kind: 'rock' } as RefugeDef);
  r.state = 'banked';
  return r;
}

describe('REFUGE_ZONE.settle', () => {
  it('banks a protected rock refuge, then announces its close call, scoring both in that order', () => {
    const w = world();
    const r = rockRefuge(w);
    r.protected = true;
    r.peakExposure = ROCK.CLOSE_CALL_PEAK + 0.01;
    const rabbits = shelter(w, r.def.id, 2);
    const points = refugeBankPoints(r, 2, true);
    const before = { ...w.score };
    REFUGE_ZONE.settle(r, 'delivered', w.ctx);
    const events = w.drainEvents();
    expect(events.map((e) => e.type)).toEqual(['refugeBanked', 'refugeCloseCall']);
    expect(events[0]).toEqual({ type: 'refugeBanked', refugeId: r.def.id, n: 2, protected: true, points, kind: 'rock' });
    expect(events[1]).toEqual({ type: 'refugeCloseCall', refugeId: r.def.id, kind: 'rock', points: ROCK.CLOSE_CALL_POINTS });
    expect(rabbits.map((a) => a.state)).toEqual(['banked', 'banked']);
    expect(w.score.saved).toBe(before.saved + 2);
    expect(w.score.bankPoints).toBe(before.bankPoints + points);
    expect(w.score.refugesProtected).toBe(before.refugesProtected + 1);
  });

  it('banks an unprotected refuge that never got hot without a close call or a protected count', () => {
    const w = world();
    const r = rockRefuge(w);
    r.peakExposure = ROCK.CLOSE_CALL_PEAK;
    shelter(w, r.def.id, 1);
    const protectedBefore = w.score.refugesProtected;
    REFUGE_ZONE.settle(r, 'delivered', w.ctx);
    expect(w.drainEvents().map((e: GameEvent) => e.type)).toEqual(['refugeBanked']);
    expect(w.score.refugesProtected).toBe(protectedBefore);
  });

  it('scatters every sheltered animal of a failed refuge into ran-off, and banks nothing', () => {
    const w = world();
    const r = rockRefuge(w);
    r.state = 'failed';
    r.peakExposure = 1;
    const rabbits = shelter(w, r.def.id, 3);
    const other = shelter(w, r.def.id + 1, 1);
    const before = { ...w.score };
    REFUGE_ZONE.settle(r, 'failed', w.ctx);
    expect(w.drainEvents()).toEqual([{ type: 'refugeFailed', refugeId: r.def.id, n: 3, kind: 'rock' }]);
    expect(rabbits.map((a) => a.state)).toEqual(['scattered', 'scattered', 'scattered']);
    expect(other[0]?.state).toBe('sheltered');
    expect(w.score.ranOff).toBe(before.ranOff + 3);
    expect(w.score.saved).toBe(before.saved);
    expect(w.score.bankPoints).toBe(before.bankPoints);
  });
});

describe('arrive', () => {
  it('shelters a committed animal at an idle refuge and counts it', () => {
    const w = world();
    const r = w.refuges.all()[0];
    if (!r) throw new Error('missing refuge');
    arrive(w, r.def.id);
    expect(r.state).toBe('sheltering');
    expect(w.drainEvents()).toEqual([{ type: 'sheltered', refugeId: r.def.id, n: 1, kind: r.def.kind }]);
  });

  it('ignores an arrival at a refuge id that does not exist', () => {
    const w = world();
    const score = { ...w.score };
    arrive(w, 9999);
    expect(w.drainEvents()).toEqual([]);
    expect(w.score).toEqual(score);
  });
});
