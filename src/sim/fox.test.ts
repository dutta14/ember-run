import { PINE_FIRE } from '../biomes/pine/fire';
import { LAYER } from '../config/rules/engine';
import { FOX } from '../config/rules/fox';
import { wildFrontX } from './burnKind';
import { FireGrid, KIND_BACKBURN } from './fire';
import { createFox, exposeFox, preHeat } from './fox';
import { createRng } from '../kernel/rng';
import { inShelter } from './refugeKinds';
import { createRefuge, type Refuge } from './refuges';
import { World } from './world';
import { flatTerrain, pineTerrain } from './testHelpers';
import type { GameEvent } from './types';

const DT = 1 / 60;

describe('fox exposure', () => {
  it('heats up beside flames and cools down away from them', () => {
    const t = flatTerrain();
    const fire = new FireGrid(t, PINE_FIRE);
    fire.setWindow(-60, 300);
    for (let c = 18; c < 22; c++) fire.ignite(c, LAYER.GROUND);
    fire.step(DT, 2.5, 1, createRng(1), 0);
    const fox = createFox(t, 23);
    for (let i = 0; i < 60; i++) exposeFox(fox, t, fire, 2.5, DT, [], 0, wildFrontX(fire), false);
    const hot = fox.heat;
    expect(hot).toBeGreaterThan(0.05);
    const far = createFox(t, 200);
    far.heat = 0.5;
    for (let i = 0; i < 60; i++) exposeFox(far, t, fire, 2.5, DT, [], 0, wildFrontX(fire), false);
    expect(far.heat).toBeLessThan(0.5);
  });

  it('is soaked in stream water and takes no heat while soaked', () => {
    const t = pineTerrain(1);
    const r = t.refuges[0];
    if (!r) throw new Error('missing refuge');
    const fire = new FireGrid(t, PINE_FIRE);
    fire.setWindow(-60, r.x1 + 20);
    for (let c = r.x0 - 4; c < r.x0; c++) {
      fire.ignite(c, LAYER.GROUND);
      fire.ignite(c, LAYER.CANOPY);
    }
    fire.step(DT, 2.5, 1, createRng(1), 0);
    const fox = createFox(t, r.x0 + 1);
    fox.y = r.waterY;
    const events: GameEvent[] = [];
    exposeFox(fox, t, fire, 2.5, DT, events, 0, wildFrontX(fire), false);
    expect(events).toContainEqual({ type: 'soaked' });
    expect(fox.inWater).toBe(true);
    for (let i = 0; i < 60; i++) exposeFox(fox, t, fire, 2.5, DT, events, 0, wildFrontX(fire), false);
    expect(fox.heat).toBe(0);
    expect(fox.soakT).toBe(FOX.SOAK_TIME);
  });

  /** Heat gained in one tick (from 0.5) by a fox at x 50.5 over a burning ground cell (col 50), and the gain without the base. */
  function inFireGain(opts: { airborne: boolean; backburn?: boolean }): { gain: number; terms: number } {
    const t = flatTerrain();
    const fire = new FireGrid(t, PINE_FIRE);
    fire.setWindow(-60, 300);
    fire.ignite(50, LAYER.GROUND, opts.backburn ? KIND_BACKBURN : undefined);
    fire.step(DT, 0, 1, createRng(1), 0);
    const fox = createFox(t, 50.5);
    fox.heat = 0.5;
    if (opts.airborne) {
      // A tap jump: 0.3 m up, well inside the 1.2 m "near the ground" band where the intensity term still applies.
      fox.grounded = false;
      fox.y += 0.3;
    }
    exposeFox(fox, t, fire, 0, DT, [], 0, wildFrontX(fire), false);
    const exposure = fire.exposureAt(fox.x, FOX.HEAT_RADIUS, 0);
    const cool = exposure < FOX.COOL_EXPOSURE ? FOX.HEAT_COOL : 0;
    const pre = preHeat(fox.x - wildFrontX(fire));
    const terms = (exposure * FOX.HEAT_GAIN + fire.intensityAt(fox.x) * FOX.IN_FIRE_HEAT + pre - cool) * DT;
    return { gain: fox.heat - 0.5, terms };
  }

  it('adds the wildfire in-flames base heat to a grounded fox', () => {
    const { gain, terms } = inFireGain({ airborne: false });
    expect(gain).toBeCloseTo(terms + FOX.IN_FIRE_BASE.WILD * DT, 6);
  });

  it('takes no in-flames base heat during a tap jump over a burning cell', () => {
    const { gain, terms } = inFireGain({ airborne: true });
    expect(gain).toBeCloseTo(terms, 6);
  });

  it('takes no in-flames base heat standing in its own backburn', () => {
    const { gain, terms } = inFireGain({ airborne: false, backburn: true });
    expect(gain).toBeCloseTo(terms, 6);
    expect(gain / DT).toBeLessThan(0.1);
  });

  it('warns once when heat crosses the warning line', () => {
    const t = flatTerrain();
    const fire = new FireGrid(t, PINE_FIRE);
    fire.setWindow(-60, 300);
    for (let c = 18; c < 24; c++) fire.ignite(c, LAYER.GROUND);
    fire.step(DT, 2.5, 1, createRng(1), 0);
    const fox = createFox(t, 21);
    fox.heat = FOX.HEAT_WARN - 0.01;
    const events: GameEvent[] = [];
    for (let i = 0; i < 30; i++) exposeFox(fox, t, fire, 2.5, DT, events, 0, wildFrontX(fire), false);
    expect(events.filter((e) => e.type === 'heatWarning')).toHaveLength(1);
  });

  it('awards a close call after surviving very high heat', () => {
    const t = flatTerrain();
    const fire = new FireGrid(t, PINE_FIRE);
    fire.setWindow(-60, 300);
    const fox = createFox(t, 200);
    fox.heat = 0.9;
    const events: GameEvent[] = [];
    exposeFox(fox, t, fire, 2.5, DT, events, 0, wildFrontX(fire), false);
    fox.heat = 0.45;
    exposeFox(fox, t, fire, 2.5, DT, events, 0, wildFrontX(fire), false);
    expect(events.find((e) => e.type === 'closeCall')).toBeDefined();
  });
});

describe('radiant pre-heat (M13.5 decision 36)', () => {
  /** A wildfire head at col 50 (`wildFrontX` 50) on flat ground, and a fox `gap` m ahead of it. */
  function nearHead(gap: number) {
    const t = flatTerrain();
    const fire = new FireGrid(t, PINE_FIRE);
    fire.setWindow(-60, 300);
    fire.ignite(50, LAYER.GROUND);
    fire.step(DT, 0, 1, createRng(1), 0);
    const fox = createFox(t, 50 + gap);
    return { t, fire, fox };
  }

  it('adds nothing at or beyond the range, or with the head level with or past the fox', () => {
    expect(preHeat(FOX.PRE_HEAT_RANGE)).toBe(0);
    expect(preHeat(FOX.PRE_HEAT_RANGE + 10)).toBe(0);
    expect(preHeat(-0.5)).toBe(0);
    expect(preHeat(-Infinity)).toBe(0);
    expect(preHeat(Infinity)).toBe(0);
    const { t, fire, fox } = nearHead(FOX.PRE_HEAT_RANGE + 1);
    expect(fire.exposureAt(fox.x, FOX.HEAT_RADIUS, 0)).toBeLessThan(FOX.COOL_EXPOSURE);
    for (let i = 0; i < 60; i++) exposeFox(fox, t, fire, 0, DT, [], 0, wildFrontX(fire), false);
    expect(fox.heat).toBe(0);
  });

  it('rises steadily as the head closes in, to the full gain at contact', () => {
    let prev = 0;
    for (let gap = FOX.PRE_HEAT_RANGE - 0.5; gap >= 0; gap -= 0.5) {
      const r = preHeat(gap);
      expect(r).toBeGreaterThan(prev);
      prev = r;
    }
    expect(preHeat(0)).toBe(FOX.PRE_HEAT_GAIN);
  });

  it('warms a fox standing inside the range but never lifts it past the ceiling on its own', () => {
    const { t, fire, fox } = nearHead(FOX.HEAT_RADIUS + 2);
    expect(fire.exposureAt(fox.x, FOX.HEAT_RADIUS, 0)).toBeLessThan(FOX.COOL_EXPOSURE);
    const events: GameEvent[] = [];
    for (let i = 0; i < 60 * 30; i++) exposeFox(fox, t, fire, 0, DT, events, 0, 50, false);
    // Held at the ceiling, less one tick of the normal cooling (the exposure there is below COOL_EXPOSURE).
    expect(fox.heat).toBeCloseTo(FOX.PRE_HEAT_CEIL - FOX.HEAT_COOL * DT, 9);
    expect(fox.heat).toBeGreaterThanOrEqual(FOX.HEAT_WARN);
    expect(events.filter((e) => e.type === 'heatWarning')).toHaveLength(1);
  });

  it('cools a fox that pulls away out of range', () => {
    const { t, fire, fox } = nearHead(FOX.HEAT_RADIUS + 2);
    for (let i = 0; i < 60 * 5; i++) exposeFox(fox, t, fire, 0, DT, [], 0, 50, false);
    const hot = fox.heat;
    expect(hot).toBeGreaterThanOrEqual(FOX.HEAT_WARN);
    fox.x = 50 + FOX.PRE_HEAT_RANGE + 5;
    for (let i = 0; i < 60; i++) exposeFox(fox, t, fire, 0, DT, [], 0, 50, false);
    expect(fox.heat).toBeCloseTo(hot - FOX.HEAT_COOL, 6);
  });

  it('takes no pre-heat while soaked', () => {
    const { t, fire, fox } = nearHead(FOX.HEAT_RADIUS + 2);
    fox.soakT = FOX.SOAK_TIME;
    exposeFox(fox, t, fire, 0, DT, [], 0, 50, false);
    expect(fox.heat).toBe(0);
  });

  it('takes no pre-heat while sheltered in a refuge, and the same fox in the open does (decision 41)', () => {
    const gap = FOX.PRE_HEAT_RANGE / 2;
    const covered = nearHead(gap);
    const open = nearHead(gap);
    for (let i = 0; i < 30; i++) {
      exposeFox(covered.fox, covered.t, covered.fire, 0, DT, [], 0, 50, true);
      exposeFox(open.fox, open.t, open.fire, 0, DT, [], 0, 50, false);
    }
    expect(covered.fox.heat).toBe(0);
    expect(open.fox.heat).toBeGreaterThan(0.3);
  });

  it('counts a fox in a rock’s crack mouth as sheltered, and not one at the outcrop’s near end or once the rock fails', () => {
    const w = new World({ seed: 6 });
    w.terrain.ensure(1200);
    w.refuges.sync(w.terrain);
    const rock = w.refuges.all().find((r) => r.def.kind === 'rock');
    if (rock?.def.kind !== 'rock') throw new Error('no rock on seed 6');
    const mouth = (rock.def.shelter.x0 + rock.def.shelter.x1) / 2;
    expect(inShelter(w.refuges, mouth)).toBe(true);
    expect(inShelter(w.refuges, rock.def.x0)).toBe(false);
    rock.state = 'failed';
    expect(inShelter(w.refuges, mouth)).toBe(false);
  });

  it('is deterministic: the same gaps give the same heat, tick for tick', () => {
    const trace = () => {
      const { t, fire, fox } = nearHead(FOX.PRE_HEAT_RANGE);
      const out: number[] = [];
      for (let i = 0; i < 240; i++) {
        fox.x = 50 + FOX.PRE_HEAT_RANGE * (1 - i / 240);
        exposeFox(fox, t, fire, 0, DT, [], 0, 50, false);
        out.push(fox.heat);
      }
      return out;
    };
    expect(trace()).toEqual(trace());
  });
});

describe('radiant pre-heat edge cases (M13.5 QA)', () => {
  /** Flat ground; optionally a fire at col 50 of `kind`. The fox sits at `x`; every step passes the head `front`. */
  function setup(x: number, lit: 'wild' | 'backburn' | null = null) {
    const t = flatTerrain();
    const fire = new FireGrid(t, PINE_FIRE);
    fire.setWindow(-60, 300);
    if (lit) fire.ignite(50, LAYER.GROUND, lit === 'backburn' ? KIND_BACKBURN : undefined);
    fire.step(DT, 0, 1, createRng(1), 0);
    return { t, fire, fox: createFox(t, x) };
  }

  function heatAfter(x: number, heat: number, front: number, sheltered: boolean, n = 30, lit: 'wild' | 'backburn' | null = null): number {
    const { t, fire, fox } = setup(x, lit);
    fox.heat = heat;
    for (let i = 0; i < n; i++) exposeFox(fox, t, fire, 0, DT, [], 0, front, sheltered);
    return fox.heat;
  }

  /** The same start stepped `n` ticks in the open and under cover: any difference is the pre-heat's alone. */
  function openVsCovered(x: number, heat: number, front: number, n = 30, lit: 'wild' | 'backburn' | null = null) {
    return { open: heatAfter(x, heat, front, false, n, lit), covered: heatAfter(x, heat, front, true, n, lit) };
  }

  const FAR = 50 + FOX.HEAT_RADIUS + 4; // radiant exposure there is under COOL_EXPOSURE

  it('adds nothing for a fox behind the head (the head has passed it)', () => {
    for (const gap of [-0.01, -1, -FOX.PRE_HEAT_RANGE / 2]) {
      const { open, covered } = openVsCovered(FAR, 0.3, FAR - gap);
      expect(open).toBe(covered);
    }
  });

  it('gives the full gain with the head exactly level with the fox (decision 37: 0 ≤ gap)', () => {
    const { open, covered } = openVsCovered(FAR, 0.3, FAR, 1);
    expect(open - covered).toBeCloseTo(FOX.PRE_HEAT_GAIN * DT, 12);
  });

  it('adds nothing with no wildfire at all (front −Infinity), even beside a burning backburn', () => {
    const none = openVsCovered(FAR, 0.3, -Infinity);
    expect(none.open).toBe(none.covered);
    const { fire } = setup(FAR, 'backburn');
    expect(wildFrontX(fire)).toBe(-Infinity);
    const back = openVsCovered(54, 0.3, wildFrontX(fire), 30, 'backburn');
    expect(back.open).toBe(back.covered);
  });

  it('switches on just inside PRE_HEAT_RANGE and off at it', () => {
    const at = openVsCovered(FAR, 0.3, FAR - FOX.PRE_HEAT_RANGE, 1);
    expect(at.open).toBe(at.covered);
    const inside = openVsCovered(FAR, 0.3, FAR - (FOX.PRE_HEAT_RANGE - 0.5), 1);
    expect(inside.open - inside.covered).toBeCloseTo(FOX.PRE_HEAT_GAIN * (0.5 / FOX.PRE_HEAT_RANGE) * DT, 12);
  });

  it('neither raises nor lowers heat already at or above PRE_HEAT_CEIL', () => {
    for (const heat of [FOX.PRE_HEAT_CEIL, FOX.PRE_HEAT_CEIL + 0.05, 0.95]) {
      const { open, covered } = openVsCovered(FAR, heat, FAR - 1, 1);
      expect(open).toBe(covered);
      expect(open).toBeCloseTo(heat - FOX.HEAT_COOL * DT, 12);
    }
  });

  it('stops at PRE_HEAT_CEIL from just below it, never overshooting in one step', () => {
    const { open } = openVsCovered(FAR, FOX.PRE_HEAT_CEIL - 0.001, FAR - 0.1, 1);
    expect(open).toBeCloseTo(FOX.PRE_HEAT_CEIL - FOX.HEAT_COOL * DT, 12);
  });

  it('holds a fox kept close at or above HEAT_WARN (the HUD\'s warning state) and short of a close call, never at 1', () => {
    const { open } = openVsCovered(FAR, 0, FAR - 1, 60 * 20);
    expect(open).toBeGreaterThanOrEqual(FOX.HEAT_WARN);
    expect(open).toBeLessThan(FOX.CLOSE_CALL_HIGH);
    expect(open).toBeLessThan(1);
  });

  it('adds nothing while soaked, even with the head level with the fox', () => {
    const { t, fire, fox } = setup(FAR);
    fox.soakT = FOX.SOAK_TIME;
    fox.heat = 0.3;
    exposeFox(fox, t, fire, 0, DT, [], 0, FAR, false);
    expect(fox.heat).toBeCloseTo(0.3 - FOX.HEAT_COOL * DT, 12);
  });

  it('is step-size independent below the ceiling: two half steps equal one full step', () => {
    const step = (n: number, dt: number) => {
      const { t, fire, fox } = setup(FAR);
      fox.heat = 0.2;
      for (let i = 0; i < n; i++) exposeFox(fox, t, fire, 0, dt, [], 0, FAR - 5, false);
      return fox.heat;
    };
    expect(step(2, DT / 2)).toBeCloseTo(step(1, DT), 12);
    expect(step(20, DT / 2)).toBeCloseTo(step(10, DT), 12);
  });

  it('lets a fox that escapes out of range cool below HEAT_WARN within a second, rearming the warning for the next approach', () => {
    const { t, fire, fox } = setup(FAR);
    const events: GameEvent[] = [];
    for (let i = 0; i < 60 * 5; i++) exposeFox(fox, t, fire, 0, DT, events, 0, FAR - 2, false);
    expect(fox.heat).toBeGreaterThanOrEqual(FOX.HEAT_WARN);
    expect(events.filter((e) => e.type === 'heatWarning')).toHaveLength(1);
    let steps = 0;
    while (fox.heat >= FOX.HEAT_WARN && steps < 600) {
      exposeFox(fox, t, fire, 0, DT, events, 0, FAR - FOX.PRE_HEAT_RANGE - 5, false);
      steps++;
    }
    expect(steps * DT).toBeLessThanOrEqual(1);
    for (let i = 0; i < 60 * 2; i++) exposeFox(fox, t, fire, 0, DT, events, 0, FAR - FOX.PRE_HEAT_RANGE - 5, false);
    expect(fox.heat).toBeLessThan(FOX.HEAT_WARN - 0.05);
    for (let i = 0; i < 60 * 5; i++) exposeFox(fox, t, fire, 0, DT, events, 0, FAR - 2, false);
    expect(events.filter((e) => e.type === 'heatWarning')).toHaveLength(2);
  });

  describe('cover in each refuge kind (decision 41)', () => {
    /** The first terrain refuge of `kind` on seed 6 (stream and rock); a meadow is a runtime refuge (burnt ground), so
     * one is built over seed 6's first stream span as `findMeadow` would register it. */
    function firstOf(kind: 'stream' | 'rock' | 'meadow'): Refuge {
      const w = new World({ seed: 6 });
      w.terrain.ensure(1200);
      w.refuges.sync(w.terrain);
      const r = w.refuges.all().find((q) => q.def.kind === (kind === 'meadow' ? 'stream' : kind));
      if (!r) throw new Error(`no ${kind} on seed 6`);
      return kind === 'meadow' ? createRefuge({ ...r.def, kind: 'meadow', burntAt: 0 }) : r;
    }

    it.each(['stream', 'rock', 'meadow'] as const)('covers a fox in a %s’s shelter zone, and not once that refuge has failed', (kind) => {
      const r = firstOf(kind);
      const z = r.def.kind === 'rock' ? r.def.shelter : r.def;
      const mid = (z.x0 + z.x1) / 2;
      expect(inShelter([r], z.x0)).toBe(true);
      expect(inShelter([r], mid)).toBe(true);
      expect(inShelter([r], z.x1)).toBe(false);
      expect(inShelter([r], z.x0 - 0.01)).toBe(false);
      const { open, covered } = openVsCovered(FAR, 0.3, FAR - 3);
      expect(open).toBeGreaterThan(covered);
      expect(heatAfter(FAR, 0.3, FAR - 3, inShelter([r], mid))).toBe(covered);
      r.state = 'failed';
      expect(inShelter([r], mid)).toBe(false);
      expect(heatAfter(FAR, 0.3, FAR - 3, inShelter([r], mid))).toBe(open);
    });

    it('with several refuges, covers only inside a live one', () => {
      const w = new World({ seed: 1 });
      w.terrain.ensure(2000);
      w.refuges.sync(w.terrain);
      const rs = w.refuges.all();
      const [a, b] = rs;
      if (!a || !b) throw new Error('fewer than two refuges on seed 1');
      const zone = (r: typeof a) => (r.def.kind === 'rock' ? r.def.shelter : r.def);
      const za = zone(a);
      const zb = zone(b);
      const midB = (zb.x0 + zb.x1) / 2;
      expect(inShelter(rs, (za.x1 + zb.x0) / 2)).toBe(false);
      a.state = 'failed';
      expect(inShelter(rs, midB)).toBe(true);
      b.state = 'banked';
      expect(inShelter(rs, midB)).toBe(true);
      b.state = 'failed';
      expect(inShelter(rs, midB)).toBe(false);
      expect(inShelter([], midB)).toBe(false);
    });
  });
});
