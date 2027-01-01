import { Mesh, Quaternion, type Bone, Vector3 } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EXIT_3D } from '../../../config/look/actors/exit';
import { SHAKE_3D } from '../../../config/look/actors/shake';
import { PARTS_3D } from '../../../config/look/actors/stage';
import { FOLLOWER } from '../../../config/rules/animals';
import { FOX } from '../../../config/rules/fox';
import { SIM } from '../../../config/rules/engine';
import { RENDER3D } from '../../../config/look/camera';
import type { Rabbit } from '../../../sim/followers';
import { FOLLOWER_MOTION } from '../species/motion';
import { setValue, valueOf } from '../../../studio-api/registry';
import { ActorFx } from '../actorsFx';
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
// The walk-off may hold for its group (decision 37), so it is bounded by WALK_MAX_S, not WALK_S.
const goneBy = Math.ceil((EXIT_3D.CLIMB_MAX_S + SHAKE_3D.rabbit.S + EXIT_3D.WALK_MAX_S + EXIT_3D.FADE_S) / SIM.DT) + 2;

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
      const copies = r.view.drawnOf('rabbit').copies ?? [];
      // Every live follower keeps its copy; the leavers with no room fade fast, drawn past the cap meanwhile (decision 55).
      // (Frame 0 draws the banked group as live escaping animals, before they are handed to the leavers.)
      if (i > 0) expect(copies.slice(0, MAX_RABBITS).every((c) => c.x < -19), `frame ${i}`).toBe(true);
      expect(copies).toHaveLength(MAX_RABBITS + r.view.leavers().length);
      // A fast fade starts at full alpha: from its second frame on, none waits for a copy to pop in later.
      if (i > 1) expect(r.view.leavers().every((l) => l.alpha < 1), `frame ${i}`).toBe(true);
    }
    expect(r.view.leavers()).toEqual([]);
    expect(r.view.drawnOf('rabbit').copies).toHaveLength(MAX_RABBITS);
  });

  it('disposes cleanly with leavers alive', async () => {
    const r = await rig();
    run(r, banked(r, 3), 0, 60);
    expect(r.view.leavers().length).toBeGreaterThan(0);
    expect(() => disposeRigs()).not.toThrow();
  });
});

/** The first drawn rabbit copy's bones' local rotations, by name. */
function bones(r: Rig): Map<string, Quaternion> {
  const out = new Map<string, Quaternion>();
  copies(r, 'rabbit')[0]?.traverse((o) => {
    if ((o as Bone).isBone) out.set(o.name, o.quaternion.clone());
  });
  return out;
}
const deg = (a: Quaternion, b: Quaternion): number => 2 * Math.acos(Math.min(1, Math.abs(a.dot(b)))) * (180 / Math.PI);
const worst = (a: Map<string, Quaternion>, b: Map<string, Quaternion>): number => Math.max(0, ...[...a].map(([n, q]) => (b.has(n) ? deg(q, b.get(n) as Quaternion) : 0)));
const phaseOf = (r: Rig): string | undefined => r.view.leavers()[0]?.phase;
/** The rabbit shake's angles (deg) and its crouch: zeroed, the bank shake draws the stand it rolls on top of. */
const ANGLES = ['BODY', 'HIND', 'HEAD', 'EAR', 'EARS_BACK', 'SNIFF', 'CROUCH'].map((k) => `shake.rabbit.${k}`);

/** Every pause (or shake) frame's bones of one rabbit leaver run start to end; `each` may flip reduced motion. */
async function bankFrames(reduced: boolean, each?: (r: Rig, n: number) => void): Promise<{ frames: Map<string, Quaternion>[]; soaks: number[]; phases: Set<string> }> {
  const r = await rig('high', reduced);
  const frames: Map<string, Quaternion>[] = [];
  const soaks: number[] = [];
  const phases = new Set<string>();
  run(r, banked(r, 1), 0, goneBy, () => {
    const ph = phaseOf(r);
    if (ph) phases.add(ph);
    if (ph !== 'pause' && ph !== 'shake') return;
    frames.push(bones(r));
    soaks.push(r.view.leavers()[0]?.soak ?? 1);
    each?.(r, frames.length);
  });
  return { frames, soaks, phases };
}

/** The standing rest pose under the shake: the same leaver with the shake's angles at 0 (the gait's own settle included). */
async function standFrames(): Promise<Map<string, Quaternion>[]> {
  const was = ANGLES.map((k) => valueOf(k));
  for (const k of ANGLES) setValue(k, 0);
  try {
    return (await bankFrames(false)).frames;
  } finally {
    ANGLES.forEach((k, i) => setValue(k, was[i] ?? 0));
  }
}
const furthest = (a: readonly Map<string, Quaternion>[], b: readonly Map<string, Quaternion>[]): number =>
  Math.max(...a.map((f, i) => worst(f, b[i] as Map<string, Quaternion>)));

describe('the glance back (M9.99 design §1.6)', () => {
  /** Each walking frame's head bone world rotation and the leaver's place, for the glancing rabbit id 7. */
  async function walk(yaw: number): Promise<{ q: Quaternion; x: number; z: number }[]> {
    const was = valueOf('exit.glance.YAW');
    setValue('exit.glance.YAW', yaw);
    try {
      const r = await rig();
      r.stream.on = true;
      r.view.refugeBanked(REFUGE);
      const a = [animal(7, 'rabbit', 'escaping', 0)];
      const out: { q: Quaternion; x: number; z: number }[] = [];
      run(r, a, 0, goneBy, () => {
        const l = r.view.leavers()[0];
        if (l?.phase !== 'walkOff') return;
        let q = new Quaternion();
        copies(r, 'rabbit')[0]?.traverse((o) => {
          if ((o as Bone).isBone && o.name === 'head') q = o.getWorldQuaternion(new Quaternion());
        });
        out.push({ q, x: l.x - r.pose.x, z: l.z });
      });
      return out;
    } finally {
      setValue('exit.glance.YAW', was);
    }
  }

  it("turns a glancing leaver's head toward the fox, then back", async () => {
    const look = await walk(EXIT_3D.glance.YAW);
    const none = await walk(0);
    expect(look).toHaveLength(none.length);
    const turns = look.map((f, i) => deg(f.q, (none[i] as { q: Quaternion }).q));
    const at = turns.indexOf(Math.max(...turns));
    expect(turns[at]).toBeGreaterThan(EXIT_3D.glance.YAW / 2);
    expect(turns[turns.length - 1]).toBeLessThan(1);
    // The turn moves the head's facing toward the fox (behind it, at +z).
    const f = look[at] as { q: Quaternion; x: number; z: number };
    const d = f.q.clone().multiply((none[at] as { q: Quaternion }).q.clone().invert());
    const ahead = new Vector3(0, 0, -1);
    const toFox = new Vector3(-f.x, 0, PARTS_3D.FOX_Z - f.z).normalize();
    expect(ahead.clone().applyQuaternion(d).dot(toFox)).toBeGreaterThan(ahead.dot(toFox));
  });
});

describe('the bank shake in the actor view (M9.99 WP-2)', () => {
  it('holds still through the pause under reduced motion, every bone within 1° of its stand, drying as it waits (criterion 41)', async () => {
    const stand = await standFrames();
    const { frames, soaks, phases } = await bankFrames(true);
    expect(phases.has('shake')).toBe(false);
    expect(frames).toHaveLength(stand.length);
    expect(frames.length).toBeGreaterThan(SHAKE_3D.rabbit.S / SIM.DT - 2);
    expect(furthest(frames, stand)).toBeLessThanOrEqual(1);
    expect(soaks[0]).toBeGreaterThan(0.9);
    expect(soaks[soaks.length - 1]).toBeLessThanOrEqual(0.35);
  });

  it('turns a shake into the pause when reduced motion comes on mid-shake, never over 30° a frame (criterion 42)', async () => {
    const half = Math.round(SHAKE_3D.rabbit.S / 2 / SIM.DT);
    const { frames, phases } = await bankFrames(false, (r, n) => {
      if (n === half) r.f.flags.reducedMotion = true;
    });
    expect(phases).toContain('shake');
    expect(phases).toContain('pause');
    const turns = frames.slice(1).map((f, i) => worst(frames[i] as Map<string, Quaternion>, f));
    expect(Math.max(...turns)).toBeLessThanOrEqual(30);
    // Once the blend is out, the rest of the pause is the stand.
    const stand = await standFrames();
    const after = half + Math.ceil(SHAKE_3D.BLEND_S / SIM.DT) + 1;
    expect(furthest(frames.slice(after), stand.slice(after))).toBeLessThanOrEqual(1);
  });

  it('never shakes late when reduced motion goes off mid-pause (criterion 42)', async () => {
    const stand = await standFrames();
    const { frames, phases } = await bankFrames(true, (r, n) => {
      if (n === Math.round(SHAKE_3D.rabbit.S / 3 / SIM.DT)) r.f.flags.reducedMotion = false;
    });
    expect(phases.has('shake')).toBe(false);
    expect(furthest(frames, stand)).toBeLessThanOrEqual(1);
  });

  it("flings the shake's droplets, and none in the reduced-motion pause", async () => {
    const drops = async (reduced: boolean): Promise<number> => {
      let n = 0;
      const spy = vi.spyOn(ActorFx.prototype, 'add').mockImplementation(function (this: ActorFx, ...a) {
        if (a[0] === 'droplet') n++;
        return true;
      });
      const r = await rig('high', reduced);
      let seen = 0;
      let mark = 0;
      run(r, banked(r, 1), 0, goneBy, () => {
        const ph = phaseOf(r);
        if (ph === 'shake' || ph === 'pause') seen += n - mark;
        mark = n;
      });
      spy.mockRestore();
      return seen;
    };
    expect(await drops(false)).toBe(SHAKE_3D.drops.rabbit.N);
    expect(await drops(true)).toBe(0);
  });

  it('darkens only the wet leaver: a dry follower of its species keeps the family look (criterion 37)', async () => {
    const r = await rig();
    const leaver = banked(r, 1);
    const dry = animal(50, 'rabbit', 'following', -20, 0);
    const all = [...leaver, dry];
    for (let i = 0; i < 10; i++) step(r, i, all, 0);
    expect(r.view.leavers()[0]?.soak).toBeGreaterThan(0.9);
    const materials = copies(r, 'rabbit').map((c) => {
      const ms = new Set<unknown>();
      c.traverse((o) => o instanceof Mesh && ms.add(o.material));
      return ms;
    });
    expect(materials).toHaveLength(2);
    const [x, y] = materials;
    // The two copies share no material: the leaver draws its own soaked clone.
    expect([...(x ?? [])].some((m) => y?.has(m))).toBe(false);
  });
});
