import { PINE_FIRE } from '../biomes/pine/fire';
import { REFUGE, REFUGE_KINDS } from '../config/rules/animals';
import { LAYER, LAYERS } from '../config/rules/engine';
import { CELL_BURNING, FireGrid, KIND_BACKBURN, KIND_WILD, type FireKind } from './fire';
import { addAnimal, createFollowers, type FollowerState } from './followers';
import { createFox, type FoxState } from './fox';
import { rulesOf } from './refugeKinds';
import { stepCommit } from './refugeCommit';
import { RefugeRegistry } from './refugeRegistry';
import { closeCallPoints, createRefuge, refugeBankPoints, stepRefuge, type Refuge } from './refuges';
import type { RefugeDef, Terrain } from './terrain';
import { flatTerrain } from './testHelpers';
import type { GameEvent, RefugeKind } from './types';

const DT = 1 / 60;
const X0 = 100;
const X1 = 108;

function defOf(kind: RefugeKind, id = 0, x0 = X0, x1 = X1): RefugeDef {
  if (kind === 'meadow') return { kind, id, x0, x1, bedY: 0, waterY: 0, burntAt: 0 };
  return kind === 'rock' ? { kind, id, x0, x1, bedY: 0, waterY: 0, boulders: [] } : { kind, id, x0, x1, bedY: 0, waterY: 0 };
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

function run(r: Refuge, fire: FireGrid, seconds: number): ReturnType<typeof stepRefuge> {
  let out: ReturnType<typeof stepRefuge> = null;
  for (let i = 0; i < Math.round(seconds / DT) && !out; i++) out = stepRefuge(r, fire, [], 0, DT);
  return out;
}

describe('rock clearing rules', () => {
  it('feels a fire 13 m from its centre that a stream of the same span ignores, and fails from it', () => {
    const { fire } = rig();
    heat(fire, X0 - 10, 40);
    const rock = sheltering('rock');
    const stream = sheltering('stream');
    expect(run(stream, fire, 2)).toBeNull();
    expect(stream.exposure).toBe(0);
    expect(run(rock, fire, 2)).toBe('failed');
  });

  it('banks as soon as the wildfire front passes its far edge', () => {
    const { fire } = rig();
    burning(fire, X1 + 2, KIND_WILD);
    expect(run(sheltering('rock'), fire, DT)).toBe('banked');
    expect(run(sheltering('stream'), fire, 2)).toBeNull();
  });

  it('does not bank early when only a backburn burns past its far edge', () => {
    const { fire } = rig();
    burning(fire, X1 + 2, KIND_BACKBURN);
    expect(run(sheltering('rock'), fire, 2)).toBeNull();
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
});

describe('burnt meadow rules', () => {
  it('adds a smoulder floor that fades to nothing over 20 s and never fails the meadow alone', () => {
    const { fire } = rig();
    const r = sheltering('meadow');
    expect(rulesOf(r.def).exposure(r.def, fire, 0)).toBeCloseTo(REFUGE_KINDS.meadow.SMOULDER);
    fire.time = 10;
    expect(rulesOf(r.def).exposure(r.def, fire, 0)).toBeCloseTo(REFUGE_KINDS.meadow.SMOULDER / 2);
    fire.time = 20;
    expect(rulesOf(r.def).exposure(r.def, fire, 0)).toBe(0);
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
    const fox = createFox(t, X0 + 3);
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

  it('takes only the front four onto a rock and tells the player once that the rest keep following', () => {
    const c = commitRig('rock', 6);
    const front = c.f.line.slice(0, 4);
    expect(stepCommit(c.reg, c.fox, c.f, 0, DT, c.events)).toBe(0);
    expect(c.f.rabbits.filter((a) => a.state === 'committed').map((a) => a.id)).toEqual(front);
    expect(c.f.line).toHaveLength(2);
    stepCommit(c.reg, c.fox, c.f, DT, DT, c.events);
    expect(c.events.filter((e) => e.type === 'refugeFull')).toEqual([{ type: 'refugeFull', refugeId: 0, kind: 'rock', n: 4, left: 2 }]);
    expect(c.f.line).toHaveLength(2);
  });

  it('does not report a full rock when the whole line fits', () => {
    const c = commitRig('rock', 3);
    stepCommit(c.reg, c.fox, c.f, 0, DT, c.events);
    expect(c.f.line).toHaveLength(0);
    expect(c.events.some((e) => e.type === 'refugeFull')).toBe(false);
  });

  it('commits to a rock on the span when grounded, but not mid-jump', () => {
    const c = commitRig('rock', 2);
    c.fox.grounded = false;
    expect(stepCommit(c.reg, c.fox, c.f, 0, DT, c.events)).toBeNull();
    c.fox.grounded = true;
    expect(stepCommit(c.reg, c.fox, c.f, 0, DT, c.events)).toBe(0);
    expect(c.events[0]).toEqual({ type: 'refugeEntered', refugeId: 0, kind: 'rock' });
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

  it('frees rock room when a committed animal scatters before it arrives', () => {
    const c = commitRig('rock', 4);
    stepCommit(c.reg, c.fox, c.f, 0, DT, c.events);
    const lost = c.f.rabbits[0];
    if (!lost) throw new Error('no animal');
    lost.state = 'scattered';
    joinLine(c.f, 2);
    stepCommit(c.reg, c.fox, c.f, DT, DT, c.events);
    expect(c.f.line).toHaveLength(1);
  });

  it('never counts dismounted owlets against rock room, even for a later batch', () => {
    const c = commitRig('rock', 2);
    for (let i = 0; i < 2; i++) {
      const o = addAnimal(c.f, 'owlet', c.fox.x, 0, 0);
      o.state = 'carried';
      c.f.carried.push(o.id);
    }
    stepCommit(c.reg, c.fox, c.f, 0, DT, c.events);
    joinLine(c.f, 2);
    stepCommit(c.reg, c.fox, c.f, DT, DT, c.events);
    expect(c.f.line).toHaveLength(0);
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
    c.fox.x = X1 + 1;
    expect(stepCommit(c.reg, c.fox, c.f, 0, DT, c.events)).toBeNull();
    expect(c.events).toHaveLength(0);
  });
});

describe('RefugeRegistry', () => {
  it('looks refuges up by id and iterates them left to right whatever the insertion order', () => {
    const reg = new RefugeRegistry();
    reg.add(defOf('stream', 0, 200, 206));
    reg.add(defOf('meadow', 100000, 120, 140));
    reg.add(defOf('rock', 1, 400, 408));
    expect(reg.get(100000)?.def.kind).toBe('meadow');
    expect([...reg].map((r) => r.def.id)).toEqual([100000, 0, 1]);
    expect(reg.atCol(130)?.def.id).toBe(100000);
    expect(reg.atCol(150)).toBeNull();
  });

  it('rejects a duplicate id', () => {
    const reg = new RefugeRegistry();
    reg.add(defOf('stream', 3));
    expect(() => reg.add(defOf('rock', 3, 300, 306))).toThrow(/duplicate/);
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
