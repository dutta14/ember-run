import { Vector3 } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EXIT_3D } from '../../../config/look/actors/exit';
import { FOLLOWER } from '../../../config/rules/animals';
import { FOX } from '../../../config/rules/fox';
import { SIM } from '../../../config/rules/engine';
import { RENDER3D } from '../../../config/look/camera';
import type { Rabbit } from '../../../sim/followers';
import { FOLLOWER_MOTION } from '../species/motion';
import { MAX_RABBITS } from './parts';
import { animal, copies, disposeRigs, REFUGE, rig, snapshot, step, type Rig } from './view.fixture';

/**
 * M9.99 (D17) through the whole actor view: a banked group the sim escapes becomes leavers that start where they were
 * drawn, outlive the sim's removal, are capped per tier, lose the pool to live followers, freeze on pause and clear on
 * reset.
 */

afterEach(() => {
  disposeRigs();
  vi.restoreAllMocks();
});

const S = RENDER3D.ACTOR_SCALE * FOLLOWER_MOTION.rabbit.scale;
const removeAt = Math.round(FOLLOWER.ESCAPE_S / SIM.DT);
const goneBy = Math.ceil((EXIT_3D.CLIMB_MAX_S + EXIT_3D.WALK_S + EXIT_3D.FADE_S) / SIM.DT) + 2;

function banked(r: Rig, n: number): Rabbit[] {
  r.stream.on = true;
  r.view.refugeBanked(REFUGE);
  return Array.from({ length: n }, (_, i) => animal(i + 1, 'rabbit', 'escaping', 0.3 * (i - n / 2)));
}

/** Steps `from..to` (exclusive); the sim drops its escaping animals at ESCAPE_S. */
function run(r: Rig, a: Rabbit[], from: number, to: number, each?: (i: number) => void): void {
  for (let i = from; i < to; i++) {
    if (i === removeAt) a.length = 0;
    step(r, i, a, 0);
    each?.(i);
  }
}

const rootAt = (r: Rig): Vector3 => new Vector3().setFromMatrixPosition((copies(r, 'rabbit')[0] ?? r.view.group).matrixWorld);

describe('leavers in the actor view (M9.99 WP-1)', () => {
  it('starts a leaver where its banked animal was drawn, with no jump', async () => {
    const r = await rig();
    const a = banked(r, 1);
    step(r, 0, a, 0);
    const before = rootAt(r);
    step(r, 1, a, 0);
    const after = rootAt(r);
    expect(r.view.leavers()).toHaveLength(1);
    expect(after.distanceTo(before)).toBeLessThanOrEqual(EXIT_3D.EDGE_M * S + FOX.RUN_SPEED * SIM.DT);
  });

  it('keeps drawing a leaver after the sim removes it, then fades it out and draws nothing', async () => {
    const r = await rig();
    const a = banked(r, 3);
    let afterRemoval = 0;
    run(r, a, 0, goneBy, (i) => {
      if (i > removeAt) afterRemoval = Math.max(afterRemoval, r.view.leavers().length);
    });
    expect(afterRemoval).toBe(3);
    expect(r.view.leavers()).toEqual([]);
    expect(copies(r, 'rabbit')).toHaveLength(0);
  });

  it('reports every leaver through diagnostics with finite, burnt, dry ground once out of the water', async () => {
    const r = await rig();
    const a = banked(r, 4);
    const phases = new Set<string>();
    run(r, a, 0, goneBy, () => {
      for (const l of r.view.leavers()) {
        phases.add(l.phase);
        expect([l.x, l.y, l.z, l.ground, l.alpha, l.phaseAge].every(Number.isFinite)).toBe(true);
        if (l.phase === 'walkOff' || l.phase === 'fade') expect(l.inWater || !l.onBurnt).toBe(false);
      }
    });
    expect(phases).toContain('climbOut');
    expect(phases).toContain('walkOff');
    expect(phases).toContain('fade');
  });

  it('freezes every leaver while the sim clock stands still (pause)', async () => {
    const r = await rig();
    const a = banked(r, 2);
    run(r, a, 0, 90);
    const held = snapshot(r);
    const facts = r.view.leavers();
    for (let k = 0; k < 5; k++) step(r, 89, a, 0, true, true);
    expect(snapshot(r)).toEqual(held);
    expect(r.view.leavers()).toEqual(facts);
  });

  it('clears leavers on reset, and a replay draws the same frames', async () => {
    const r = await rig();
    const first: number[][] = [];
    run(r, banked(r, 3), 0, 120, (i) => i % 20 === 0 && first.push(snapshot(r)));
    r.view.reset();
    expect(r.view.leavers()).toEqual([]);
    const again: number[][] = [];
    run(r, banked(r, 3), 0, 120, (i) => i % 20 === 0 && again.push(snapshot(r)));
    expect(again).toEqual(first);
  });

  it('holds the leavers to the tier cap: past it the oldest fade fast, so no more than the cap are left soon after', async () => {
    const r = await rig('low');
    const a = banked(r, EXIT_3D.CAP.low + 4);
    const settle = Math.ceil(EXIT_3D.FAST_FADE_S / SIM.DT) + 2;
    run(r, a, 0, settle);
    expect(r.view.leavers().length).toBeLessThanOrEqual(EXIT_3D.CAP.low);
  });

  it('gives the pool to live followers: a full line is all drawn while leavers walk off', async () => {
    const r = await rig();
    const leavers = banked(r, 4).map((l) => ({ ...l, id: l.id + MAX_RABBITS }));
    const line = Array.from({ length: MAX_RABBITS }, (_, i) => animal(i + 1, 'rabbit', 'following', -20 - 0.4 * i, 0));
    const all = [...leavers, ...line];
    for (let i = 0; i < 60; i++) {
      step(r, i, all, 0);
      expect(r.view.drawnOf('rabbit').copies).toHaveLength(MAX_RABBITS);
    }
    // None of the leavers got a copy, so each fades rather than popping in later.
    expect(r.view.leavers().every((l) => l.alpha < 1)).toBe(true);
  });

  it('disposes cleanly with leavers alive', async () => {
    const r = await rig();
    run(r, banked(r, 3), 0, 60);
    expect(r.view.leavers().length).toBeGreaterThan(0);
    expect(() => disposeRigs()).not.toThrow();
  });
});
