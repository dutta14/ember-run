import { Quaternion, SkinnedMesh, Vector3 } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Autopilot } from '../../../game/autopilot';
import { EXIT_3D } from '../../../config/look/actors/exit';
import { FOLLOWERS_VIEW_3D } from '../../../config/look/actors/motion';
import { SHAKE_3D } from '../../../config/look/actors/shake';
import { QUALITY } from '../../../config/look/quality';
import { FOLLOWER } from '../../../config/rules/animals';
import { SIM } from '../../../config/rules/engine';
import { NO_INPUT } from '../../../sim/types';
import { RENDER3D } from '../../../config/look/camera';
import type { Rabbit } from '../../../sim/followers';
import { SPECIES_ORDER, type Species } from '../../../sim/species';
import { World } from '../../../sim/world';
import type { LeaverFact } from '../../diagnostics';
import { createFoxPose } from '../../shared/view3d';
import { ActorFx } from '../actorsFx';
import { FOLLOWER_MOTION } from '../species/motion';
import { MAX_RABBITS } from './parts';
import { animal, buildView, copies, disposeRigs, REFUGE, rig, step, type Rig } from './view.fixture';

/**
 * M9.99 QA: the leaver edge cases the WP-1 tests leave open (pm-spec 2, 3, 14, 19, 23, 24, 25, 28, 29, 30 and the
 * inset's `leaving`), all through the whole actor view.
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

describe('a full species pool (criteria 23, 24, decision 55)', () => {
  it('fades the oldest leaver when the line grows into the pool, drawing it past the cap so none vanishes in one frame', async () => {
    const r = await rig();
    const leavers = banked(r, 3).map((l) => ({ ...l, id: l.id + MAX_RABBITS }));
    const line = Array.from({ length: MAX_RABBITS - 3 }, (_, i) => animal(i + 1, 'rabbit', 'following', -20 - 0.4 * i, 0));
    const all: Rabbit[] = [...leavers, ...line];
    const grow = 30;
    const faded: number[] = [];
    for (let i = 0; i < grow + 2 * fastFrames; i++) {
      // One more live follower than the pool leaves room for.
      if (i === grow) all.push(animal(MAX_RABBITS - 2, 'rabbit', 'following', -40, 0));
      step(r, i, all, 0);
      if (i === 0) continue;
      const now = r.view.leavers();
      const live = all.filter((a) => a.state === 'following').length;
      // Every live follower and every leaver still on stage has a copy (the fading one past the cap).
      expect(r.view.drawnOf('rabbit').copies, `step ${i}`).toHaveLength(live + now.length);
      for (const l of now) if (l.alpha < 1 && !faded.includes(l.id)) faded.push(l.id);
    }
    // Exactly the oldest (first spawned) leaver gave way; the younger two keep walking.
    expect(faded).toEqual([leavers[0]?.id]);
    expect(r.view.leavers().map((l) => l.id)).toEqual([leavers[1]?.id, leavers[2]?.id]);
  });
});

describe('the group walks off spaced (criterion 19)', () => {
  /** A drawn body's length (m): its look row's length at its render scale, as its shadow is sized. */
  const bodyLen = (k: Species): number => (FOLLOWER_MOTION[k].look?.length ?? 0) * RENDER3D.ACTOR_SCALE * FOLLOWERS_VIEW_3D.update.sr * FOLLOWER_MOTION[k].scale;
  const kinds: Species[] = ['rabbit', 'rabbit', 'deer', 'rabbit', 'rabbit', 'deer', 'rabbit', 'rabbit'];

  /** A stream group of rabbits and deer walked off: the closest two walking leavers (× the larger body length), on the frame the later set off and over the whole walk, and the frame each set off. */
  async function spacing(): Promise<{ atStart: number; walk: number; starts: Map<number, number>; heading: Map<number, number> }> {
    const r = await rig();
    r.stream.on = true;
    r.view.refugeBanked(REFUGE);
    const a = kinds.map((k, i) => animal(i + 1, k, 'escaping', 0.3 * (i - kinds.length / 2)));
    const starts = new Map<number, number>();
    const from = new Map<number, LeaverFact>();
    const heading = new Map<number, number>();
    let atStart = Infinity;
    let walk = Infinity;
    run(r, a, 0, goneBy, (i) => {
      const walking = r.view.leavers().filter((l) => l.phase === 'walkOff');
      for (const l of walking) {
        if (!starts.has(l.id)) starts.set(l.id, i);
        const f0 = from.get(l.id);
        if (!f0) from.set(l.id, l);
        else heading.set(l.id, Math.atan2(l.x - f0.x, f0.z - l.z));
      }
      for (let p = 0; p < walking.length; p++) {
        for (let q = p + 1; q < walking.length; q++) {
          const u = walking[p] as LeaverFact;
          const v = walking[q] as LeaverFact;
          const gap = Math.hypot(u.x - v.x, u.z - v.z) / Math.max(bodyLen(u.species), bodyLen(v.species));
          walk = Math.min(walk, gap);
          if (starts.get(u.id) === i || starts.get(v.id) === i) atStart = Math.min(atStart, gap);
        }
      }
    });
    return { atStart, walk, starts, heading };
  }

  it('sets every leaver off at least half the larger body length from the others, and never two in lockstep', async () => {
    const { atStart, starts, heading } = await spacing();
    // The bank rows are laid out at exactly half a body length: float slack only.
    expect(atStart).toBeGreaterThanOrEqual(0.5 - 1e-9);
    expect(starts.size).toBe(kinds.length);
    // Start delays repeat every DELAY_LANES lanes: leavers that set off on one frame walk their own (id-jittered) headings.
    const ids = [...starts.keys()];
    expect(new Set(ids.slice(0, EXIT_3D.DELAY_LANES).map((id) => starts.get(id))).size).toBe(EXIT_3D.DELAY_LANES);
    for (const u of ids) for (const v of ids) if (u < v && starts.get(u) === starts.get(v)) expect(Math.abs((heading.get(u) ?? 0) - (heading.get(v) ?? 0)), `${u} and ${v}`).toBeGreaterThan(1e-3);
  });

  // Known defect (decision 56): the fanned headings close up over the walk (about 0.27 here, 0.01 at seed 6's rock).
  // This fails until the walk keeps its spacing; then drop `.fails`.
  it.fails('keeps every two walking leavers at least half the larger body length apart through the whole walk off', async () => {
    expect((await spacing()).walk).toBeGreaterThanOrEqual(0.5);
  });
});

describe('the pools settle after each bank (criterion 25)', () => {
  it('draws exactly the live followers again within 8 s of each bank\'s last escape over a 120 s run with two banks, with no copy left over', async () => {
    // Seed 12, the autopilot sheltering at each refuge ahead in turn and running on: refuges 1 and 2 bank and escape.
    const world = new World({ seed: 12, completedObjectives: [], feel: true });
    world.terrain.ensure(1200);
    world.refuges.sync(world.terrain);
    const { view, f } = await buildView('high');
    f.world = world;
    const pose = createFoxPose();
    const Sv = RENDER3D.ACTOR_SCALE;
    const used: number[] = [];
    let pilot: Autopilot | null = null;
    const lastEscape = new Map<number, number>();
    const checked = new Set<number>();
    const drawnLive = (): [number, number] => {
      const live = world.followers.rabbits.filter((b) => b.state !== 'escaping' && b.state !== 'carried' && b.state !== 'fetched' && b.x > f.c0 - 2 && b.x < f.c1 + 2).length;
      return [view.rabbitKinds.length, live];
    };
    for (let i = 0; i < Math.round(120 / SIM.DT) && !world.over; i++) {
      if (!pilot || pilot.phase === 'leaving') {
        const next = world.refuges.all().find((g) => g.def.x0 > world.fox.x + 3 && !used.includes(g.def.id));
        if (next) {
          used.push(next.def.id);
          pilot = new Autopilot({ refuge: next.def.id, backburnOffset: null, mode: 'runOn', holdS: 1 });
        }
      }
      world.step(pilot ? pilot.next(world) : { ...NO_INPUT, right: true });
      for (const e of world.drainEvents()) {
        if (e.type === 'refugeBanked') view.refugeBanked(e.refugeId);
        if (e.type === 'rabbitsEscaping') lastEscape.set(e.refugeId, world.time);
      }
      const fox = world.fox;
      Object.assign(pose, { x: fox.x, y: fox.y, vx: fox.vx, vy: fox.vy, grounded: fox.grounded, facing: fox.vx < 0 ? -1 : 1 });
      f.time = world.time;
      f.dt = SIM.DT;
      f.c0 = f.viewL = fox.x - 60;
      f.c1 = f.viewR = fox.x + 60;
      view.update(f, { pose, foxVisible: true, carried: -1, scale: Sv, base: Sv }, world.followers.rabbits, world.refuges, []);
      for (const [id, at] of lastEscape) {
        if (checked.has(id) || world.time < at + 8) continue;
        checked.add(id);
        expect(view.leaving(id), `refuge ${id}'s leavers gone`).toBe(false);
        const [drawn, live] = drawnLive();
        expect(drawn, `refuge ${id}, ${(world.time - at).toFixed(2)} s after its last escape`).toBe(live);
      }
    }
    expect(checked.size, 'two banks escaped and were checked').toBeGreaterThanOrEqual(2);
    // No copy leaks: every visible copy of every species is a drawn animal.
    const visible = SPECIES_ORDER.reduce((n, k) => n + (view.drawnOf(k).copies?.length ?? 0), 0);
    expect(view.leavers()).toEqual([]);
    expect(visible).toBe(drawnLive()[0]);
  });
});
