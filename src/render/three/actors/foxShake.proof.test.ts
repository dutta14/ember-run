import { afterEach, describe, expect, it } from 'vitest';
import { SHAKE_3D } from '../../../config/look/actors/shake';
import { SIM } from '../../../config/rules/engine';
import { RENDER3D } from '../../../config/look/camera';
import { NO_INPUT, type Input } from '../../../sim/types';
import { World } from '../../../sim/world';
import { CameraDirector } from '../director';
import { CameraRig } from '../rig';
import { FOX_BONE } from '../species/foxSkeleton';
import { buildView, disposeRigs } from './view.fixture';

/**
 * M9.99 pm-spec criterion 49, the fox's shake is visual only, frame by frame. One scripted input trace on seed 1's real
 * sim (through a stream running, out of it running (the shiver), a stop on the bank (the standing shake), a jump during
 * that shake, run on, out of the second stream) is played twice through the camera director and the actor view: the
 * shake on, and forced off through its tunables (amplitudes 0). Every frame's sim state, input-to-movement timing, fox
 * root and camera matrices must match, and only the overlay's bones may differ.
 */

afterEach(disposeRigs);

const F = SHAKE_3D.fox;
const S = RENDER3D.ACTOR_SCALE;

interface Run {
  inputs: Input[];
  sim: string[];
  root: number[][];
  camera: number[][];
  /** Each bone's local quaternion and position, per frame. */
  bones: number[][][];
  kinds: (string | null)[];
}

/**
 * The scripted trace, decided from the sim alone on the first run (and replayed as recorded on the second): run right;
 * 0.3 s out of the first stream, brake (the autopilot's stop: left while still moving right); `STAND_HOLD` + 0.35 s after
 * it has stopped (mid-shake), jump; then run on through the second stream.
 */
function script(): (w: World) => Input {
  let phase = 0;
  let wasIn = false;
  let exitAt = Number.NaN;
  let stillAt = Number.NaN;
  return (w) => {
    const f = w.fox;
    if (wasIn && !f.inWater && Number.isNaN(exitAt)) exitAt = w.time;
    wasIn = f.inWater;
    if (phase === 0 && w.time - exitAt > 0.3) phase = 1;
    if (phase === 1 && Number.isNaN(stillAt) && Math.abs(f.vx) <= F.STAND_SPEED) stillAt = w.time;
    if (phase === 1 && w.time - stillAt >= F.STAND_HOLD + 0.35) {
      phase = 2;
      return { ...NO_INPUT, right: true, jumpHeld: true, jumpPressed: true };
    }
    if (phase === 1) return { ...NO_INPUT, left: f.vx > 0.2 };
    return { ...NO_INPUT, right: true };
  };
}

async function play(trace: Input[] | null): Promise<Run> {
  const world = new World({ seed: 1, completedObjectives: [], feel: true });
  const { view, f } = await buildView('high');
  f.world = world;
  const director = new CameraDirector(new CameraRig());
  director.rig.resize(1280, 720);
  const next = script();
  const out: Run = { inputs: [], sim: [], root: [], camera: [], bones: [], kinds: [] };
  const n = trace?.length ?? Math.round(60 / SIM.DT);
  let exits = 0;
  let wasIn = false;
  let lastExit = 0;
  for (let i = 0; i < n; i++) {
    const input = trace?.[i] ?? next(world);
    out.inputs.push(input);
    world.step(input);
    const events = world.drainEvents();
    for (const e of events) if (e.type === 'refugeBanked') view.refugeBanked(e.refugeId);
    const fox = world.fox;
    if (wasIn && !fox.inWater) {
      exits++;
      lastExit = world.time;
    }
    wasIn = fox.inWater;
    out.sim.push(JSON.stringify({ fox: [fox.x, fox.y, fox.vx, fox.vy, fox.grounded, fox.inWater, fox.soakT, fox.heat], f: world.followers.rabbits.map((r) => [r.id, r.x, r.y, r.vx, r.state]), events }));
    f.time = world.time;
    f.dt = SIM.DT;
    director.update(world, 'play', 1, SIM.DT, world.time, null, false, false);
    f.c0 = f.viewL = fox.x - 60;
    f.c1 = f.viewR = fox.x + 60;
    view.update(f, { pose: director.pose, foxVisible: true, carried: -1, scale: S, base: S }, world.followers.rabbits, world.refuges, []);
    view.group.updateMatrixWorld(true);
    director.rig.camera.updateMatrixWorld(true);
    out.root.push([...view.fox.root.matrixWorld.elements, ...view.fox.body.matrixWorld.elements]);
    out.camera.push([...director.rig.camera.matrixWorld.elements]);
    out.bones.push(view.fox.bones.map((b) => [...b.quaternion.toArray(), ...b.position.toArray()]));
    out.kinds.push(view.fox.shake.playing?.kind ?? null);
    // The trace is long enough once the fox is 1.5 s out of its second stream.
    if (!trace && (world.over || (exits >= 2 && world.time - lastExit > 1.5))) break;
  }
  return out;
}

/** Frames from each input edge until the fox's vx first changes. */
function latencies(r: Run): number[] {
  const vx = r.sim.map((s) => (JSON.parse(s) as { fox: number[] }).fox[2] ?? 0);
  const key = (x: Input): string => `${x.right}${x.left}${x.jumpHeld}`;
  const out: number[] = [];
  for (let i = 1; i < r.inputs.length; i++) {
    const [a, b] = [r.inputs[i - 1], r.inputs[i]];
    if (!a || !b || key(a) === key(b)) continue;
    let j = i;
    while (j < vx.length && vx[j] === vx[i - 1]) j++;
    out.push(j - i);
  }
  return out;
}

/** The overlay's bones: the spine (body, hind), head, ears and tail, and (during the standing shake only) the upper legs. */
const overlay = (i: number, kind: string | null): boolean => i < FOX_BONE.leg || i >= FOX_BONE.tail || (kind === 'stand' && i < FOX_BONE.shin);

describe("the fox's shake is visual only (M9.99 criterion 49)", () => {
  it('replays one input trace with the shake on and off: sim, timing, root and camera identical; only overlay bones differ', async () => {
    const on = await play(null);
    expect(on.kinds).toContain('run');
    expect(on.kinds).toContain('stand');
    expect(on.kinds.filter((k) => k === 'stand').length, 'the jump cut the standing shake short').toBeLessThan(Math.round(F.S / SIM.DT));
    expect(on.kinds.filter((k, i) => k === 'run' && on.kinds[i - 1] !== 'run').length, 'a shiver out of each stream').toBe(2);
    const was = { ...F, run: { ...F.run } };
    for (const k of ['HEAD', 'BODY', 'HIND', 'TAIL', 'HEAD_DOWN', 'EARS_BACK', 'EAR', 'FLAG'] as const) F[k] = 0;
    for (const k of ['BODY', 'TAIL', 'EAR'] as const) F.run[k] = 0;
    let off: Run;
    try {
      off = await play(on.inputs);
    } finally {
      Object.assign(F, was);
    }
    expect(off.sim.length).toBe(on.sim.length);
    let differed = 0;
    for (let i = 0; i < on.sim.length; i++) {
      expect(off.sim[i], `sim at frame ${i}`).toBe(on.sim[i]);
      expect(off.root[i], `fox root at frame ${i}`).toEqual(on.root[i]);
      expect(off.camera[i], `camera at frame ${i}`).toEqual(on.camera[i]);
      const a = on.bones[i] ?? [];
      const b = off.bones[i] ?? [];
      a.forEach((q, j) => {
        if (overlay(j, on.kinds[i] ?? null)) {
          if (q.some((v, k) => v !== b[j]?.[k])) differed++;
        } else expect(b[j], `bone ${j} at frame ${i}`).toEqual(q);
      });
    }
    expect(differed, 'the shake drew something').toBeGreaterThan(0);
    expect(latencies(off)).toEqual(latencies(on));
    expect(latencies(on).length).toBeGreaterThan(2);
  });
});
