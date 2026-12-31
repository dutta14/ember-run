import { PINE_FIRE } from '../biomes/pine/fire';
import { REFUGE_KINDS } from '../config/rules/animals';
import { LAYER, LAYERS } from '../config/rules/engine';
import { CELL_BURNING, CELL_BURNT, FireGrid, KIND_BACKBURN, KIND_WILD, type FireKind } from './fire';
import { addAnimal, createFollowers } from './followers';
import { createMeadowState, findMeadow, stepMeadows } from './meadow';
import { RefugeRegistry } from './refugeRegistry';
import type { Terrain } from './terrain';
import { flatTerrain } from './testHelpers';
import type { GameEvent } from './types';

const M = REFUGE_KINDS.meadow;
const NOBODY = createFollowers();
const FRONT = 200;

interface Rig {
  t: Terrain;
  fire: FireGrid;
  reg: RefugeRegistry;
}

function rig(): Rig {
  const t = flatTerrain(1, 400);
  const fire = new FireGrid(t, PINE_FIRE);
  fire.setWindow(-60, 380);
  return { t, fire, reg: new RefugeRegistry() };
}

function set(fire: FireGrid, col: number, state: number, kind: FireKind, at = 0): void {
  const k = (col - fire.minCol) * LAYERS + LAYER.GROUND;
  fire.state[k] = state;
  fire.kind[k] = kind;
  if (state === CELL_BURNT) fire.burntAt[col - fire.minCol] = at;
}

function burnt(fire: FireGrid, x0: number, x1: number, kind: FireKind = KIND_BACKBURN, at = 0): void {
  for (let c = x0; c < x1; c++) set(fire, c, CELL_BURNT, kind, at);
}

/** The wildfire front sits at FRONT. */
function front(fire: FireGrid, x = FRONT): void {
  set(fire, x, CELL_BURNING, KIND_WILD);
}

describe('findMeadow', () => {
  it('finds a 14 m backburned span right of the front, near the fox, as the next runtime refuge', () => {
    const { t, fire, reg } = rig();
    burnt(fire, 250, 250 + M.MIN_W, KIND_BACKBURN, 3);
    set(fire, 255, CELL_BURNT, KIND_BACKBURN, 7);
    const def = findMeadow(fire, t, 257, FRONT, reg);
    expect(def).toMatchObject({ kind: 'meadow', id: reg.peekRuntimeId(), x0: 250, x1: 264, burntAt: 7 });
  });

  it('ignores a span one metre too narrow', () => {
    const { t, fire, reg } = rig();
    burnt(fire, 250, 250 + M.MIN_W - 1);
    expect(findMeadow(fire, t, 257, FRONT, reg)).toBeNull();
  });

  it('needs at least 60% of the span burnt by the player’s backburn', () => {
    const { t, fire, reg } = rig();
    burnt(fire, 250, 259, KIND_BACKBURN);
    burnt(fire, 259, 265, KIND_WILD);
    expect(findMeadow(fire, t, 257, FRONT, reg)?.x1).toBe(265);
    set(fire, 258, CELL_BURNT, KIND_WILD);
    expect(findMeadow(fire, t, 257, FRONT, reg)).toBeNull();
  });

  it('does not count a span with a column still burning', () => {
    const { t, fire, reg } = rig();
    burnt(fire, 250, 270);
    set(fire, 258, CELL_BURNING, KIND_BACKBURN);
    expect(findMeadow(fire, t, 257, FRONT, reg)).toBeNull();
  });

  it('does not count ground behind the wildfire front', () => {
    const { t, fire, reg } = rig();
    burnt(fire, 250, 270);
    front(fire, 260);
    expect(findMeadow(fire, t, 257, 260, reg)).toBeNull();
  });

  it('does not count a span more than 40 m from the fox', () => {
    const { t, fire, reg } = rig();
    burnt(fire, 250, 270);
    expect(findMeadow(fire, t, 250 - M.FOX_RANGE - 5, FRONT, reg)).toBeNull();
    expect(findMeadow(fire, t, 270 + M.FOX_RANGE + 5, FRONT, reg)).toBeNull();
  });

  it('does not count columns that already belong to a refuge', () => {
    const { t, fire, reg } = rig();
    burnt(fire, 250, 270);
    reg.add({ kind: 'rock', id: 0, x0: 258, x1: 262, bedY: 0, waterY: 0, shelter: { x0: 259, x1: 261 }, mass: { height: 6, depth: 9, seed: 1 } });
    expect(findMeadow(fire, t, 257, FRONT, reg)).toBeNull();
  });
});

describe('stepMeadows', () => {
  const STEP = M.DETECT_EVERY;

  function qualified(): Rig & { s: ReturnType<typeof createMeadowState>; events: GameEvent[] } {
    const r = rig();
    front(r.fire);
    burnt(r.fire, 250, 266);
    const s = createMeadowState();
    const events: GameEvent[] = [];
    stepMeadows(s, r.reg, r.fire, r.t, 257, NOBODY, STEP, events);
    return { ...r, s, events };
  }

  it('checks only every 0.25 s', () => {
    const { t, fire, reg } = rig();
    front(fire);
    burnt(fire, 250, 266);
    const s = createMeadowState();
    const events: GameEvent[] = [];
    stepMeadows(s, reg, fire, t, 257, NOBODY, STEP / 2, events);
    expect(reg.size).toBe(0);
    stepMeadows(s, reg, fire, t, 257, NOBODY, STEP / 2, events);
    expect(reg.size).toBe(1);
  });

  it('adds the meadow and announces it once', () => {
    const q = qualified();
    expect(q.s.activeId).not.toBeNull();
    expect(q.events).toEqual([{ type: 'meadowQualified', refugeId: q.s.activeId, x0: 250, x1: 266 }]);
    stepMeadows(q.s, q.reg, q.fire, q.t, 257, NOBODY, STEP, q.events);
    expect(q.events).toHaveLength(1);
  });

  it('keeps only one active meadow at a time', () => {
    const q = qualified();
    burnt(q.fire, 270, 290);
    stepMeadows(q.s, q.reg, q.fire, q.t, 280, NOBODY, STEP, q.events);
    expect(q.reg.size).toBe(1);
  });

  it('retires an unused meadow silently once the wildfire front passes it', () => {
    const q = qualified();
    const id = q.s.activeId ?? -1;
    front(q.fire, 270);
    stepMeadows(q.s, q.reg, q.fire, q.t, 257, NOBODY, STEP, q.events);
    expect(q.reg.get(id)).toBeUndefined();
    expect(q.s.activeId).toBeNull();
    expect(q.events).toHaveLength(1);
  });

  it('retires an unused meadow once the fox is 60 m past it', () => {
    const q = qualified();
    stepMeadows(q.s, q.reg, q.fire, q.t, 266 + M.RETIRE_BEHIND_FOX + 1, NOBODY, STEP, q.events);
    expect(q.reg.size).toBe(0);
  });

  it('keeps an idle meadow while committed animals are still walking to it', () => {
    const q = qualified();
    const id = q.s.activeId ?? -1;
    const f = createFollowers();
    const a = addAnimal(f, 'rabbit', 240, 0, 0);
    a.state = 'committed';
    a.refugeId = id;
    front(q.fire, 270);
    stepMeadows(q.s, q.reg, q.fire, q.t, 266 + M.RETIRE_BEHIND_FOX + 1, f, STEP, q.events);
    expect(q.reg.get(id)?.state).toBe('idle');
    expect(q.s.activeId).toBe(id);
  });

  it('keeps a sheltering meadow even when the fox runs on', () => {
    const q = qualified();
    const r = q.reg.get(q.s.activeId ?? -1);
    if (!r) throw new Error('no meadow');
    r.state = 'sheltering';
    stepMeadows(q.s, q.reg, q.fire, q.t, 266 + M.RETIRE_BEHIND_FOX + 1, NOBODY, STEP, q.events);
    expect(q.reg.get(r.def.id)).toBe(r);
  });

  it('frees the slot after a meadow banks but keeps it on record', () => {
    const q = qualified();
    const r = q.reg.get(q.s.activeId ?? -1);
    if (!r) throw new Error('no meadow');
    r.state = 'banked';
    stepMeadows(q.s, q.reg, q.fire, q.t, 257, NOBODY, STEP, q.events);
    expect(q.s.activeId).toBeNull();
    expect(q.reg.get(r.def.id)).toBe(r);
  });
});
