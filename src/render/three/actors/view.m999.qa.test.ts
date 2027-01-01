import { Quaternion, SkinnedMesh, Vector3 } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EXIT_3D } from '../../../config/look/actors/exit';
import { SHAKE_3D } from '../../../config/look/actors/shake';
import { QUALITY } from '../../../config/look/quality';
import { FOLLOWER } from '../../../config/rules/animals';
import { SIM } from '../../../config/rules/engine';
import { RENDER3D } from '../../../config/look/camera';
import type { Rabbit } from '../../../sim/followers';
import type { LeaverFact } from '../../diagnostics';
import { ActorFx } from '../actorsFx';
import { FOLLOWER_MOTION } from '../species/motion';
import { animal, copies, disposeRigs, REFUGE, rig, step, type Rig } from './view.fixture';

/**
 * M9.99 QA: the leaver edge cases the WP-1 tests leave open (pm-spec 2, 3, 14, 23, 28, 29, 30 and the inset's
 * `leaving`), all through the whole actor view.
 */

afterEach(() => {
  disposeRigs();
  vi.restoreAllMocks();
});

const S = RENDER3D.ACTOR_SCALE * FOLLOWER_MOTION.rabbit.scale;
const removeAt = Math.round(FOLLOWER.ESCAPE_S / SIM.DT);
const goneBy = Math.ceil((EXIT_3D.CLIMB_MAX_S + SHAKE_3D.rabbit.S + EXIT_3D.WALK_MAX_S + EXIT_3D.FADE_S) / SIM.DT) + 2;
const fastFrames = Math.ceil(EXIT_3D.FAST_FADE_S / SIM.DT) + 1;

function banked(r: Rig, n: number): Rabbit[] {
  r.stream.on = true;
  r.view.refugeBanked(REFUGE);
  return Array.from({ length: n }, (_, i) => animal(i + 1, 'rabbit', 'escaping', 0.3 * (i - n / 2)));
}

function run(r: Rig, a: Rabbit[], from: number, to: number, each?: (i: number) => void): void {
  for (let i = from; i < to; i++) {
    if (i === removeAt) a.length = 0;
    step(r, i, a, 0);
    each?.(i);
  }
}

const byId = (r: Rig): Map<number, LeaverFact> => new Map(r.view.leavers().map((l) => [l.id, l]));
const where = (l: LeaverFact): number[] => [l.x, l.y, l.z];

/** Every drawn rabbit bone's local rotation, keyed by copy root and bone index. */
function bones(r: Rig): Map<string, Quaternion> {
  const out = new Map<string, Quaternion>();
  for (const m of r.view.drawMeshes('rabbit')) {
    if (!m.parent?.visible || !(m instanceof SkinnedMesh)) continue;
    m.skeleton.bones.forEach((b, k) => out.set(`${m.parent?.uuid}:${k}`, b.quaternion.clone()));
  }
  return out;
}

describe('leaver spawn and sim removal (criteria 2, 3)', () => {
  it('never spawns a leaver for an animal first drawn already escaping: nothing pops in', async () => {
    const r = await rig();
    const a = banked(r, 2);
    // Start at step 1: the fixture draws an escaping animal as banked only on step 0.
    for (let i = 1; i < 30; i++) step(r, i, a, 0);
    expect(r.view.leavers()).toEqual([]);
    expect(copies(r, 'rabbit')).toHaveLength(0);
  });

  it('carries on across the sim removal frame: the root moves ≤ 0.05 m × S and no bone turns over 30°', async () => {
    const r = await rig();
    const a = banked(r, 1);
    run(r, a, 0, removeAt);
    const before = r.view.leavers()[0];
    const poseBefore = bones(r);
    run(r, a, removeAt, removeAt + 1);
    const after = r.view.leavers()[0];
    expect(before && after).toBeTruthy();
    if (!before || !after) return;
    expect(after.id).toBe(before.id);
    expect(new Vector3(...where(after)).distanceTo(new Vector3(...where(before)))).toBeLessThanOrEqual(0.05 * S);
    const poseAfter = bones(r);
    expect(poseAfter.size).toBeGreaterThan(0);
    for (const [k, q] of poseAfter) {
      const was = poseBefore.get(k);
      if (was) expect(q.angleTo(was)).toBeLessThanOrEqual(Math.PI / 6);
    }
  });
});

describe('never into fire (criterion 14)', () => {
  it('starts the fade at once when fire spreads under a walking leaver, gone within the fast fade', async () => {
    const r = await rig();
    const a = banked(r, 1);
    let caught = Number.NaN;
    run(r, a, 0, goneBy, (i) => {
      const l = r.view.leavers()[0];
      if (Number.isNaN(caught) && l?.phase === 'walkOff') {
        r.world.fire.isBurning = () => true;
        caught = i;
      }
    });
    expect(Number.isNaN(caught)).toBe(false);
    const seen: LeaverFact[][] = [];
    const r2 = await rig();
    const a2 = banked(r2, 1);
    run(r2, a2, 0, caught + fastFrames + 1, (i) => {
      if (i === caught) r2.world.fire.isBurning = () => true;
      if (i >= caught) seen.push(r2.view.leavers());
    });
    expect(seen[1]?.[0]?.phase).toBe('fade');
    expect(seen.at(-1)).toEqual([]);
  });
});

describe('the tier cap (criteria 23, 28)', () => {
  it('fades the extras over the fast fade, never in one frame, and keeps no more than the cap unfaded', async () => {
    const r = await rig('low');
    const a = banked(r, EXIT_3D.CAP.low + 4);
    const lastAlpha = new Map<number, number>();
    const firstFade = new Map<number, number>();
    const lastSeen = new Map<number, number>();
    const popped: number[] = [];
    run(r, a, 0, 60, (i) => {
      const now = byId(r);
      for (const id of now.keys()) lastSeen.set(id, i);
      for (const [id, alpha] of lastAlpha) if (!now.has(id) && alpha > 0.5) popped.push(id);
      lastAlpha.clear();
      for (const [id, l] of now) {
        lastAlpha.set(id, l.alpha);
        if (l.alpha < 1 && !firstFade.has(id)) firstFade.set(id, i);
      }
      // A fast fade starts at full alpha on its first frame, so the cap holds from the frame after the spawn.
      if (i > 1) expect([...now.values()].filter((l) => l.alpha === 1).length).toBeLessThanOrEqual(EXIT_3D.CAP.low);
    });
    expect(popped).toEqual([]);
    // Exactly the extras faded, each gone within the fast fade.
    expect(firstFade.size).toBe(4);
    for (const [id, at] of firstFade) expect((lastSeen.get(id) ?? Infinity) - at).toBeLessThanOrEqual(fastFrames);
  });

  it('keeps every surviving leaver on its path through a High → Low → High switch, fading only the extras', async () => {
    const n = EXIT_3D.CAP.high;
    const ref = await rig('high');
    const path: Map<number, LeaverFact>[] = [];
    run(ref, banked(ref, n), 0, 150, () => path.push(byId(ref)));

    const r = await rig('high');
    const a = banked(r, n);
    const high = r.f.caps;
    const off = new Set<number>();
    run(r, a, 0, 150, (i) => {
      if (i === 60) r.f.caps = QUALITY.low;
      if (i === 100) r.f.caps = high;
      for (const l of r.view.leavers()) {
        const want = path[i]?.get(l.id);
        expect(want).toBeDefined();
        if (!want) continue;
        expect(l.phase === want.phase || l.phase === 'fade').toBe(true);
        expect(where(l)).toEqual(where(want));
        if (l.alpha < want.alpha) off.add(l.id);
      }
    });
    // Exactly the extras faded (the cap shrank by High − Low); switching back restarted none of them.
    expect(off.size).toBe(n - EXIT_3D.CAP.low);
  });
});

describe('sim clock (criteria 29, 30)', () => {
  it('follows the path under a 0.25 s dt spike: the same place as a steady run, no skipped phase half-drawn', async () => {
    const ref = await rig();
    const at: Map<number, LeaverFact>[] = [];
    run(ref, banked(ref, 2), 0, 120, () => at.push(byId(ref)));

    const r = await rig();
    const a = banked(r, 2);
    const spike = Math.round(0.25 / SIM.DT);
    run(r, a, 0, 60);
    // One long frame: the clock jumps 0.25 s.
    run(r, a, 60 + spike, 61 + spike);
    const now = byId(r);
    expect(now.size).toBe(2);
    for (const [id, l] of now) {
      const want = at[60 + spike]?.get(id);
      expect(want).toBeDefined();
      if (!want) continue;
      expect(l.phase).toBe(want.phase);
      expect(where(l)).toEqual(where(want));
    }
  });

  it('clears every leaver when a restart turns the sim clock back without a reset', async () => {
    const r = await rig();
    run(r, banked(r, 3), 0, 60);
    expect(r.view.leavers()).toHaveLength(3);
    step(r, 0, [], 0);
    expect(r.view.leavers()).toEqual([]);
    expect(copies(r, 'rabbit')).toHaveLength(0);
  });
});

describe('the refuge is leaving (the inset linger, design §5)', () => {
  it('is not leaving when a banked refuge had no animals to escape', async () => {
    const r = await rig();
    run(r, banked(r, 0), 0, 60);
    expect(r.view.leaving(REFUGE)).toBe(false);
  });

  it('is leaving while its leavers walk off, and not once the last has faded', async () => {
    const r = await rig();
    let during = false;
    run(r, banked(r, 2), 0, goneBy, (i) => {
      if (i === 60) during = r.view.leaving(REFUGE);
    });
    expect(during).toBe(true);
    expect(r.view.leaving(REFUGE)).toBe(false);
  });
});

describe('ash puffs through the view (design §1.9)', () => {
  it('puffs at footfalls on the burnt walk at High, and none at Low or under reduced motion', async () => {
    const ash = async (tier: 'high' | 'low', reduced: boolean): Promise<number> => {
      let n = 0;
      const spy = vi.spyOn(ActorFx.prototype, 'add').mockImplementation(function (this: ActorFx, ...a) {
        if (a[0] === 'ash') n++;
        return true;
      });
      const r = await rig(tier, reduced);
      run(r, banked(r, 2), 0, goneBy);
      spy.mockRestore();
      return n;
    };
    expect(await ash('high', false)).toBeGreaterThan(0);
    expect(await ash('low', false)).toBe(0);
    expect(await ash('high', true)).toBe(0);
  });
});
