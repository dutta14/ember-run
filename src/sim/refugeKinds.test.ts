import { PINE_FIRE } from '../biomes/pine/fire';
import { REFUGE, REFUGE_KINDS } from '../config/rules/animals';
import { MOVE } from '../config/rules/fox';
import { LAYER, LAYERS } from '../config/rules/engine';
import { CELL_BURNING, FireGrid, KIND_BACKBURN, KIND_WILD, type FireKind } from './fire';
import { addAnimal, createFollowers, type FollowerState } from './followers';
import { createFox, type FoxState } from './fox';
import { rulesOf } from './refugeKinds';
import { stepCommit } from './refugeCommit';
import { RefugeRegistry } from './refugeRegistry';
import { REFUGE_ZONE } from './refugeZone';
import { closeCallPoints, createRefuge, refugeBankPoints, stepRefuge, type Refuge } from './refuges';
import type { RefugeDef, Terrain } from './terrain';
import { flatTerrain } from './testHelpers';
import type { Species } from './model';
import type { GameEvent, RefugeKind } from './types';
import type { WorldCtx } from './worldCtx';

const DT = 1 / 60;
const X0 = 100;
const X1 = 108;

/** A rock: a 24 m outcrop from X0 with its 4 m crack mouth 8 m in (centre `MOUTH_MID`). */
const ROCK_X1 = X0 + 24;
const MOUTH = { x0: X0 + 8, x1: X0 + 12 };
const MOUTH_MID = X0 + 10;

function defOf(kind: RefugeKind, id = 0, x0 = X0, x1 = X1): RefugeDef {
  if (kind === 'meadow') return { kind, id, x0, x1, bedY: 0, waterY: 0, burntAt: 0 };
  if (kind === 'rock') {
    const d = x0 - X0;
    return { kind, id, x0, x1: x1 === X1 ? ROCK_X1 + d : x1, bedY: 0, waterY: 0, shelter: { x0: MOUTH.x0 + d, x1: MOUTH.x1 + d }, mass: { height: 6, depth: 9, seed: 1 } };
  }
  return { kind, id, x0, x1, bedY: 0, waterY: 0 };
}

interface Rig {
  t: Terrain;
  fire: FireGrid;
}

function rig(): Rig {
  const t = flatTerrain();
  const fire = new FireGrid(t, PINE_FIRE);
  fire.setWindow(-60, 380);
  return { t, fire };
}

function sheltering(kind: RefugeKind): Refuge {
  const r = createRefuge(defOf(kind));
  r.state = 'sheltering';
  return r;
}

/** Radiant heat at one column, held still (no fire step runs in these tests). */
function heat(fire: FireGrid, col: number, intensity: number): void {
  fire.colIntensity[col - fire.minCol] = intensity;
}

function burning(fire: FireGrid, col: number, kind: FireKind): void {
  const k = (col - fire.minCol) * LAYERS + LAYER.GROUND;
  fire.state[k] = CELL_BURNING;
  fire.kind[k] = kind;
}

/** Steps `r` for `seconds`; `since` is the seconds since the latest arrival at the first step (the crawl window's clock). */
function run(r: Refuge, fire: FireGrid, seconds: number, since = Infinity): ReturnType<typeof stepRefuge> {
  let out: ReturnType<typeof stepRefuge> = null;
  for (let i = 0; i < Math.round(seconds / DT) && !out; i++) out = stepRefuge(r, fire, [], 0, DT, undefined, since + i * DT);
  return out;
}

describe('rock shelter rules (M9.98)', () => {
  const R = REFUGE_KINDS.rock;
  /** Column intensity whose heat at the mouth centre is `open` (one column under the mouth, 0.5 m off its centre). */
  const atMouth = (open: number): number => open * 1.25;

  /** A sheltering rock whose line got in well before any heat (no crawl window open: `run`'s default clock). */
  const settled = (): Refuge => sheltering('rock');

  it('samples radiant heat at the crack mouth over 15 m and reads 0 with nothing burning within 15 m of it', () => {
    const { fire } = rig();
    const r = settled();
    heat(fire, MOUTH_MID - 16, 50);
    heat(fire, MOUTH_MID + 16, 50);
    run(r, fire, DT);
    expect(r.exposure).toBe(0);
    heat(fire, MOUTH_MID + 14, 50);
    run(r, fire, DT);
    expect(r.exposure).toBeCloseTo(fire.exposureAt(MOUTH_MID, R.EXPOSURE_RADIUS, 0) * R.SHELTER_MULT, 9);
    expect(r.exposure).toBeGreaterThan(0);
  });

  /** The refuge zone's own step, reading the crawl window off the sheltered animals' `stateT` as the world does. */
  function zoneRig(r: Refuge, fire: FireGrid): { shelter(time: number, kind?: Species, refugeId?: number): void; step(): void; time(): number } {
    const followers = createFollowers();
    const w = { fire, embers: { backburns: [] }, followers, time: 0 };
    const ctx = { w, wind: 0, wildFront: 0 } as unknown as WorldCtx;
    return {
      shelter(time, kind = 'rabbit', refugeId = r.def.id) {
        const a = addAnimal(followers, kind, MOUTH_MID, 0, 0);
        a.state = 'sheltered';
        a.refugeId = refugeId;
        a.stateT = time;
      },
      step() {
        w.time += DT;
        REFUGE_ZONE.resolve(r, ctx, DT);
      },
      time: () => w.time,
    };
  }

  it('takes the open heat at the mouth for CRAWL_S after the latest animal sheltered, then a quarter of it', () => {
    const { fire } = rig();
    heat(fire, MOUTH_MID, atMouth(0.1));
    const open = fire.exposureAt(MOUTH_MID, R.EXPOSURE_RADIUS, 0);
    const r = sheltering('rock');
    const z = zoneRig(r, fire);
    z.shelter(0);
    const exposures: number[] = [];
    for (let i = 0; i < Math.round(R.CRAWL_S / DT) + 3; i++) {
      z.step();
      exposures.push(r.exposure);
    }
    const crawlSteps = exposures.filter((e) => e === open).length;
    expect(crawlSteps).toBeGreaterThanOrEqual(Math.round(R.CRAWL_S / DT) - 1);
    expect(crawlSteps).toBeLessThanOrEqual(Math.round(R.CRAWL_S / DT));
    expect(exposures.slice(0, crawlSteps).every((e) => e === open)).toBe(true);
    expect(exposures.slice(crawlSteps)).toEqual(exposures.slice(crawlSteps).map(() => open * R.SHELTER_MULT));
  });

  it('reopens the full heat for the whole group for another CRAWL_S when a straggler arrives 3 s after the first', () => {
    const { fire } = rig();
    heat(fire, MOUTH_MID, atMouth(0.1));
    const open = fire.exposureAt(MOUTH_MID, R.EXPOSURE_RADIUS, 0);
    const r = sheltering('rock');
    const z = zoneRig(r, fire);
    z.shelter(0);
    for (let i = 0; i < Math.round(3 / DT); i++) z.step();
    expect(r.exposure).toBeCloseTo(open * R.SHELTER_MULT, 12);
    z.shelter(z.time());
    for (let i = 0; i < Math.round((R.CRAWL_S - 0.1) / DT); i++) z.step();
    expect(r.exposure).toBe(open);
    for (let i = 0; i < Math.round(0.2 / DT); i++) z.step();
    expect(r.exposure).toBeCloseTo(open * R.SHELTER_MULT, 12);
  });

  it('reopens the crawl window for a late deer or owlet as for a rabbit, but not for an animal sheltered at another refuge', () => {
    const { fire } = rig();
    heat(fire, MOUTH_MID, atMouth(0.1));
    const open = fire.exposureAt(MOUTH_MID, R.EXPOSURE_RADIUS, 0);
    const r = sheltering('rock');
    const z = zoneRig(r, fire);
    z.shelter(0);
    for (let i = 0; i < Math.round(3 / DT); i++) z.step();
    z.shelter(z.time(), 'rabbit', r.def.id + 1);
    z.step();
    expect(r.exposure).toBeCloseTo(open * R.SHELTER_MULT, 12);
    for (const kind of ['deer', 'owlet'] as const) {
      z.shelter(z.time(), kind);
      z.step();
      expect(r.exposure, kind).toBe(open);
      for (let i = 0; i < Math.round((R.CRAWL_S + 0.1) / DT); i++) z.step();
      expect(r.exposure, kind).toBeCloseTo(open * R.SHELTER_MULT, 12);
    }
  });

  it('never fails once the line is in: the measured worst open heat at the mouth (0.42) shelters at ≤ 0.105', () => {
    const { fire } = rig();
    heat(fire, MOUTH_MID, atMouth(0.42));
    expect(fire.exposureAt(MOUTH_MID, R.EXPOSURE_RADIUS, 0)).toBeCloseTo(0.42, 6);
    const r = settled();
    expect(run(r, fire, 20)).toBeNull();
    expect(r.exposure).toBeLessThanOrEqual(0.105 + 1e-12);
    expect(r.failAccum).toBe(0);
  });

  it('never fails when every arrival came CRAWL_S before any column within 15 m of the mouth caught', () => {
    const { fire } = rig();
    const r = sheltering('rock');
    expect(run(r, fire, R.CRAWL_S, 0)).toBeNull();
    // The low fire's worst measured open heat at a mouth is 0.42 (physics note §2), well above 0.22 in the open.
    heat(fire, MOUTH_MID, atMouth(0.42));
    expect(fire.exposureAt(MOUTH_MID, R.EXPOSURE_RADIUS, 0)).toBeGreaterThan(REFUGE.FAIL_EXPOSURE);
    expect(run(r, fire, 30, R.CRAWL_S)).toBeNull();
  });

  it('fails when the low fire reaches the mouth during a crawl window and stays above 0.22 for 0.6 s', () => {
    const { fire } = rig();
    heat(fire, MOUTH_MID, atMouth(0.3));
    const r = sheltering('rock');
    expect(run(r, fire, REFUGE.FAIL_TIME - 0.05, 0)).toBeNull();
    expect(run(r, fire, 0.1, REFUGE.FAIL_TIME - 0.05)).toBe('failed');
  });

  it('banks as soon as the wildfire front passes the outcrop’s far end, not the mouth', () => {
    const { fire } = rig();
    burning(fire, MOUTH.x1 + 2, KIND_WILD);
    expect(run(settled(), fire, 2)).toBeNull();
    burning(fire, ROCK_X1 + 1, KIND_WILD);
    expect(run(settled(), fire, DT)).toBe('banked');
    expect(run(sheltering('stream'), fire, 2)).toBeNull();
  });

  it('does not bank early when only a backburn burns past its far end', () => {
    const { fire } = rig();
    burning(fire, ROCK_X1 + 2, KIND_BACKBURN);
    expect(run(settled(), fire, 2)).toBeNull();
  });

  it('banks through the 90 s valve while sheltered (the rule value stays ≤ 0.22 after the crawl)', () => {
    const { fire } = rig();
    for (let c = MOUTH_MID - 3; c <= MOUTH_MID + 3; c++) heat(fire, c, 0.3);
    const r = settled();
    expect(run(r, fire, REFUGE.SAFETY_VALVE + 0.1)).toBe('banked');
  });

  it('pays the 50-point close call only when it banked after exposure peaked above 0.18', () => {
    const hot = sheltering('rock');
    hot.state = 'banked';
    hot.peakExposure = 0.19;
    const mild = sheltering('rock');
    mild.state = 'banked';
    mild.peakExposure = 0.18;
    const lost = sheltering('rock');
    lost.state = 'failed';
    lost.peakExposure = 0.3;
    const stream = sheltering('stream');
    stream.state = 'banked';
    stream.peakExposure = 0.2;
    expect([closeCallPoints(hot), closeCallPoints(mild), closeCallPoints(lost), closeCallPoints(stream)]).toEqual([50, 0, 0, 0]);
  });

  it('gives no close call to a line that got in before the fire reached the mouth', () => {
    const { fire } = rig();
    const r = settled();
    heat(fire, MOUTH_MID, atMouth(0.42));
    run(r, fire, 5);
    burning(fire, ROCK_X1 + 1, KIND_WILD);
    expect(run(r, fire, DT)).toBe('banked');
    expect(r.peakExposure).toBeLessThanOrEqual(0.105 + 1e-12);
    expect(closeCallPoints(r)).toBe(0);
  });

  it('has none of the boulder strip’s rule keys left (criterion 8)', () => {
    for (const k of ['W_MIN', 'W_MAX', 'RAISE_MIN', 'RAISE_MAX', 'MAX_STEP', 'THREE_FROM_W', 'EXPOSURE_MULT']) expect(R, k).not.toHaveProperty(k);
  });

  it('scores a rock like a stream at the same place (SCORE_MULT 1)', () => {
    expect(refugeBankPoints(sheltering('rock'), 7, false)).toBe(refugeBankPoints(sheltering('stream'), 7, false));
  });
});

describe('burnt meadow rules', () => {
  it('adds a smoulder floor that fades to nothing over 20 s and never fails the meadow alone', () => {
    const { fire } = rig();
    const r = sheltering('meadow');
    expect(rulesOf(r.def).exposure(r.def, fire, 0, 0)).toBeCloseTo(REFUGE_KINDS.meadow.SMOULDER);
    fire.time = 10;
    expect(rulesOf(r.def).exposure(r.def, fire, 0, 0)).toBeCloseTo(REFUGE_KINDS.meadow.SMOULDER / 2);
    fire.time = 20;
    expect(rulesOf(r.def).exposure(r.def, fire, 0, 0)).toBe(0);
    fire.time = 0;
    expect(run(r, fire, 5)).toBeNull();
  });

  it('fails at once when the wildfire ignites a column inside the span', () => {
    const { fire } = rig();
    burning(fire, X0 + 3, KIND_WILD);
    expect(run(sheltering('meadow'), fire, DT)).toBe('failed');
  });

  it('keeps sheltering when a backburn is still burning inside the span', () => {
    const { fire } = rig();
    burning(fire, X0 + 3, KIND_BACKBURN);
    expect(run(sheltering('meadow'), fire, 1)).toBeNull();
  });

  it('banks through its 45 s valve as protected, while a stream would still be waiting', () => {
    const { fire } = rig();
    const meadow = sheltering('meadow');
    const stream = sheltering('stream');
    expect(run(meadow, fire, REFUGE_KINDS.meadow.VALVE + 0.1)).toBe('banked');
    expect(meadow.protected).toBe(true);
    expect(run(stream, fire, REFUGE_KINDS.meadow.VALVE + 0.1)).toBeNull();
    expect(REFUGE.SAFETY_VALVE).toBeGreaterThan(REFUGE_KINDS.meadow.VALVE);
  });

  it('scores its animals ×1.2 against a stream at the same place', () => {
    expect(refugeBankPoints(sheltering('meadow'), 10, false)).toBe(Math.floor(1.2 * refugeBankPoints(sheltering('stream'), 10, false)));
  });
});

describe('committing the line (per-kind stance and capacity)', () => {
  interface CommitRig {
    reg: RefugeRegistry;
    fox: FoxState;
    f: FollowerState;
    events: GameEvent[];
  }

  function commitRig(kind: RefugeKind, animals: number): CommitRig {
    const { t } = rig();
    const reg = new RefugeRegistry();
    reg.add(defOf(kind));
    const fox = createFox(t, kind === 'rock' ? MOUTH.x0 + 1 : X0 + 3);
    fox.grounded = true;
    fox.vx = 0;
    const f = createFollowers();
    for (let i = 0; i < animals; i++) {
      const a = addAnimal(f, 'rabbit', X0 - 2 - i, 0, 0);
      a.state = 'following';
      f.line.push(a.id);
    }
    return { reg, fox, f, events: [] };
  }

  it('commits the whole line to a rock, however long, and never reports it full', () => {
    expect(REFUGE_KINDS.rock.CAPACITY).toBe(Infinity);
    const c = commitRig('rock', 6);
    expect(stepCommit(c.reg, c.fox, c.f, 0, DT, c.events)).toBe(0);
    expect(c.f.rabbits.filter((a) => a.state === 'committed')).toHaveLength(6);
    expect(c.f.line).toHaveLength(0);
    expect(c.events.some((e) => e.type === 'refugeFull')).toBe(false);
  });

  it('commits to a rock only from a grounded fox over the crack mouth, not elsewhere on the span or mid-jump', () => {
    const c = commitRig('rock', 2);
    for (const x of [X0 + 0.5, MOUTH.x0 - 0.01, MOUTH.x1, ROCK_X1 - 0.5]) {
      c.fox.x = x;
      expect(stepCommit(c.reg, c.fox, c.f, 0, DT, c.events)).toBeNull();
    }
    c.fox.x = MOUTH.x0 + 1;
    c.fox.grounded = false;
    expect(stepCommit(c.reg, c.fox, c.f, 0, DT, c.events)).toBeNull();
    expect(c.events).toHaveLength(0);
    c.fox.grounded = true;
    expect(stepCommit(c.reg, c.fox, c.f, 0, DT, c.events)).toBe(0);
  });

  it('commits at a rock’s mouth at full running speed, with no stop or hold, and says so once', () => {
    const c = commitRig('rock', 3);
    c.fox.x = MOUTH.x0 + 0.2;
    c.fox.vx = MOVE.MAX_SPEED;
    expect(rulesOf(c.reg.get(0)?.def ?? defOf('rock')).commitHoldS).toBe(0);
    expect(stepCommit(c.reg, c.fox, c.f, 0, DT, c.events)).toBe(0);
    for (let i = 1; i < 10; i++) {
      c.fox.x += MOVE.MAX_SPEED * DT * 0.2;
      stepCommit(c.reg, c.fox, c.f, i * DT, DT, c.events);
    }
    expect(c.events.filter((e) => e.type === 'refugeEntered')).toEqual([{ type: 'refugeEntered', refugeId: 0, kind: 'rock' }]);
  });

  it('dismounts carried owlets at a rock’s mouth, as at a stream', () => {
    const c = commitRig('rock', 1);
    for (let i = 0; i < 2; i++) {
      const o = addAnimal(c.f, 'owlet', c.fox.x, 0, 0);
      o.state = 'carried';
      c.f.carried.push(o.id);
    }
    expect(stepCommit(c.reg, c.fox, c.f, 0, DT, c.events)).toBe(0);
    expect(c.f.carried).toHaveLength(0);
    expect(c.f.rabbits.filter((a) => a.kind === 'owlet').map((a) => [a.state, a.refugeId])).toEqual([
      ['committed', 0],
      ['committed', 0],
    ]);
  });

  it('commits to a stream only from a water landing', () => {
    const c = commitRig('stream', 2);
    c.fox.inWater = false;
    expect(stepCommit(c.reg, c.fox, c.f, 0, DT, c.events)).toBeNull();
    c.fox.inWater = true;
    expect(stepCommit(c.reg, c.fox, c.f, 0, DT, c.events)).toBe(0);
  });

  it('commits to a meadow only after the fox has stood still on it for 0.3 s', () => {
    const c = commitRig('meadow', 2);
    const holdSteps = Math.ceil(REFUGE_KINDS.meadow.COMMIT_HOLD / DT);
    for (let i = 0; i < holdSteps - 1; i++) expect(stepCommit(c.reg, c.fox, c.f, i * DT, DT, c.events)).toBeNull();
    expect(stepCommit(c.reg, c.fox, c.f, holdSteps * DT, DT, c.events)).toBe(0);
  });

  it('counts braking back across the meadow as standing still (the fox auto-runs)', () => {
    const c = commitRig('meadow', 2);
    c.fox.vx = -3;
    const holdSteps = Math.ceil(REFUGE_KINDS.meadow.COMMIT_HOLD / DT);
    let id: number | null = null;
    for (let i = 0; i <= holdSteps && id === null; i++) id = stepCommit(c.reg, c.fox, c.f, i * DT, DT, c.events);
    expect(id).toBe(0);
  });

  it('restarts the meadow hold when the fox runs on', () => {
    const c = commitRig('meadow', 2);
    for (let i = 0; i < 15; i++) stepCommit(c.reg, c.fox, c.f, i * DT, DT, c.events);
    c.fox.vx = 3;
    expect(stepCommit(c.reg, c.fox, c.f, 0, DT, c.events)).toBeNull();
    c.fox.vx = 0;
    for (let i = 0; i < 15; i++) expect(stepCommit(c.reg, c.fox, c.f, i * DT, DT, c.events)).toBeNull();
  });

  function joinLine(f: FollowerState, n: number): void {
    for (let i = 0; i < n; i++) {
      const a = addAnimal(f, 'rabbit', X0 - 2 - i, 0, 0);
      a.state = 'following';
      f.line.push(a.id);
    }
  }

  it('takes a second batch at the same stream (M3: streams have no capacity)', () => {
    const c = commitRig('stream', 6);
    c.fox.inWater = true;
    expect(stepCommit(c.reg, c.fox, c.f, 0, DT, c.events)).toBe(0);
    for (const a of c.f.rabbits) a.state = 'sheltered';
    c.fox.x = X0 - 5;
    stepCommit(c.reg, c.fox, c.f, DT, DT, c.events);
    joinLine(c.f, 5);
    c.fox.x = X0 + 3;
    expect(stepCommit(c.reg, c.fox, c.f, 2 * DT, DT, c.events)).toBe(0);
    expect(c.f.line).toHaveLength(0);
    expect(c.f.rabbits.filter((a) => a.refugeId === 0)).toHaveLength(11);
    expect(c.events.some((e) => e.type === 'refugeFull')).toBe(false);
  });

  it('plays no landing cue on a refuge with no animals or one already resolved', () => {
    const empty = commitRig('rock', 0);
    stepCommit(empty.reg, empty.fox, empty.f, 0, DT, empty.events);
    const done = commitRig('rock', 2);
    const r = done.reg.get(0);
    if (!r) throw new Error('no refuge');
    r.state = 'banked';
    stepCommit(done.reg, done.fox, done.f, 0, DT, done.events);
    expect([...empty.events, ...done.events].some((e) => e.type === 'refugeEntered')).toBe(false);
  });

  it('commits nothing while the fox stands beside the span', () => {
    const c = commitRig('rock', 2);
    c.fox.x = ROCK_X1 + 1;
    expect(stepCommit(c.reg, c.fox, c.f, 0, DT, c.events)).toBeNull();
    expect(c.events).toHaveLength(0);
  });
});

describe('RefugeRegistry', () => {
  it('looks refuges up by id and iterates them left to right whatever the insertion order', () => {
    const reg = new RefugeRegistry();
    reg.add(defOf('stream', 0, 200, 206));
    reg.add(defOf('meadow', 100000, 120, 140));
    reg.add(defOf('rock', 1, 400));
    expect(reg.get(100000)?.def.kind).toBe('meadow');
    expect([...reg].map((r) => r.def.id)).toEqual([100000, 0, 1]);
    expect(reg.atCol(130)?.def.id).toBe(100000);
    expect(reg.atCol(150)).toBeNull();
  });

  it('rejects a duplicate id', () => {
    const reg = new RefugeRegistry();
    reg.add(defOf('stream', 3));
    expect(() => reg.add(defOf('rock', 3, 300))).toThrow(/duplicate/);
  });

  it('forgets a removed refuge and hands out runtime ids above every one it has seen', () => {
    const reg = new RefugeRegistry();
    const id = reg.peekRuntimeId();
    reg.add(defOf('meadow', id, 120, 140));
    expect(reg.peekRuntimeId()).toBe(id + 1);
    expect(reg.remove(id)).toBe(true);
    expect(reg.get(id)).toBeUndefined();
    expect(reg.size).toBe(0);
    expect(reg.remove(id)).toBe(false);
    expect(reg.peekRuntimeId()).toBe(id + 1);
  });

  it('pulls newly generated terrain refuges in once each', () => {
    const t = flatTerrain(1, 400);
    t.ensure(1200);
    const reg = new RefugeRegistry();
    reg.sync(t);
    reg.sync(t);
    expect(reg.size).toBe(t.refuges.length);
    for (const def of t.refuges) expect(reg.get(def.id)?.def).toBe(def);
  });
});
