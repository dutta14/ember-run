import { beforeAll, describe, expect, it } from 'vitest';
import { LAYERS } from '../config/rules/engine';
import { addAnimal } from '../sim/followers';
import { NO_INPUT, type GameEvent, type Input } from '../sim/types';
import { World } from '../sim/world';
import { Autopilot } from './autopilot';

/**
 * M9.5 QA: parity for the branches L1's seeds rarely reach. Two seeded scenarios hash the whole sim state and the
 * drained events every 250 steps, like L1. The hashes were computed by running this file against the `610cbe6`
 * source (before any kernel move), so a changed hash is a behaviour change in the refactor, never a re-pin.
 *
 * - `drift`: `feel: false` (the M2 movement preset), every objective already completed, seeded random input with
 *   jumps, dashes, ember presses and pauses in water, and an ember granted every 10 s (soaked, wading, refused drops).
 * - `riders`: L1's chained autopilot, with three owlets put on the fox's path every 15 s (two ride, the third is
 *   refused), committed stragglers sent to every nearby refuge (banked, failed and still sheltering) and, every
 *   1,000 steps, each sheltering refuge's clock pushed past its safety valve (banking by timeout).
 */

const EVERY = 250;

function fnv(h: number, s: string): number {
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
  return h;
}

function fnvBytes(h: number, a: ArrayBufferView): number {
  const b = new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
  for (let i = 0; i < b.length; i++) h = Math.imul(h ^ (b[i] ?? 0), 0x01000193) >>> 0;
  return h;
}

function ser(v: unknown): string {
  if (typeof v === 'number') return Object.is(v, -0) ? '-0' : String(v);
  if (typeof v === 'string') return JSON.stringify(v);
  if (typeof v !== 'object' || v === null) return String(v);
  if (ArrayBuffer.isView(v)) return `[${Array.from(v as unknown as ArrayLike<number>, ser).join(',')}]`;
  if (Array.isArray(v)) return `[${v.map(ser).join(',')}]`;
  if (v instanceof Set) return `S[${[...(v as Set<unknown>)].map(ser).join(',')}]`;
  const o = v as Record<string, unknown>;
  const keys = Object.keys(o)
    .filter((k) => typeof o[k] !== 'function')
    .sort();
  return `{${keys.map((k) => `${k}:${ser(o[k])}`).join(',')}}`;
}

function stateHash(w: World, events: number): string {
  const f = w.fire;
  const c0 = f.activeMin - f.minCol;
  const c1 = Math.max(c0, f.activeMax - f.minCol + 1);
  let h = events;
  for (const a of [f.fuel, f.fuel0, f.heatWild, f.heatBack, f.state, f.kind, f.arrivedAt]) h = fnvBytes(h, a.subarray(c0 * LAYERS, c1 * LAYERS));
  for (const a of [f.colIntensity, f.canopyIgnitedAt, f.burntAt, f.trampled, f.creep]) h = fnvBytes(h, a.subarray(c0, c1));
  const fo = w.followers;
  const e = w.embers;
  h = fnv(
    h,
    ser({
      fire: { min: f.minCol, lo: f.activeMin, hi: f.activeMax, time: f.time, n: f.burningCount, front: f.frontX, ceil: f.spotCeil, spots: f.spots },
      time: w.time,
      steps: w.steps,
      generatedTo: w.terrain.generatedTo,
      fox: w.fox,
      followers: { rabbits: fo.rabbits, line: fo.line, carried: fo.carried, spawned: fo.spawned, nextId: fo.nextId, crumbX: fo.crumbX, crumbY: fo.crumbY, crumbHead: fo.crumbHead, crumbCount: fo.crumbCount },
      refuges: [...w.refuges],
      meadows: w.meadows,
      owlets: { nextAt: w.owlets.nextAt, rng: w.owlets.rng.state() },
      embers: { carried: e.carried, drifts: e.drifts, backburns: e.backburns, nextDriftId: e.nextDriftId, noEmber: e.noEmberCooldown, repick: e.repickLock },
      director: w.director,
      weather: { untilNext: w.weather.untilNext, shift: w.weather.shift, effect: w.weather.effect, rng: w.weather.rng.state() },
      smoke: w.smoke,
      score: w.score,
      rng: w.rng.state(),
      over: w.over,
      frontX: w.frontX,
      wind: w.wind,
      completed: w.completed,
      completedThisRun: w.completedThisRun,
      snapshot: w.snapshot(),
    }),
  );
  return h.toString(16).padStart(8, '0');
}

interface Run {
  hashes: string[];
  steps: number;
  seen: Set<string>;
  maxRiders: number;
}

/** A tiny LCG so the input script is seeded and independent of the sim's streams. */
function lcg(seed: number): () => number {
  let x = seed >>> 0 || 1;
  return () => (x = (Math.imul(x, 1664525) + 1013904223) >>> 0) / 4294967296;
}

function drift(seed: number, steps: number): Run {
  const w = new World({ seed, feel: false, completedObjectives: ['save3InRun', 'backburnRefuge', 'reach800'] });
  const rnd = lcg(seed * 7919);
  let hold = 0;
  let wait = 0;
  let cur: Input = { ...NO_INPUT, right: true };
  return record(w, steps, () => {
    if (w.steps % 600 === 300 && !w.embers.carried) w.grantEmber();
    if (hold-- <= 0) {
      const r = rnd();
      hold = 5 + Math.floor(rnd() * 90);
      cur = { ...NO_INPUT, right: r < 0.72, left: r >= 0.72 && r < 0.85, jumpHeld: rnd() < 0.3 };
    }
    let input: Input = { ...cur, jumpPressed: rnd() < 0.02, dashPressed: rnd() < 0.02, emberPressed: rnd() < 0.015 };
    if (w.fox.inWater && wait < 240) {
      input = { ...NO_INPUT, emberPressed: rnd() < 0.05 };
      wait++;
    } else if (!w.fox.inWater) wait = 0;
    if (input.jumpPressed) input.jumpHeld = true;
    return input;
  });
}

function riders(seed: number, steps: number): Run {
  const w = new World({ seed });
  let plans = 0;
  const plan = (refuge: number): Autopilot => new Autopilot({ refuge, backburnOffset: plans++ % 2 === 0 ? 12 : null, mode: 'runOn', holdS: 2 });
  let ap = plan([...w.refuges][0]?.def.id ?? 0);
  return record(
    w,
    steps,
    () => {
      if (w.steps % 900 === 60) for (const dx of [6, 9, 12]) addAnimal(w.followers, 'owlet', w.fox.x + dx, w.terrain.heightAt(w.fox.x + dx), w.time);
      // M9.98: the rock at 809 m is now 20–30 m deep with its mouth inside, so the line shelters there at step 5523, after
      // the 5500 force; one more force at 5700 (past every rock-caused divergence) keeps the valve branch covered.
      // (That was seed 11; M13.5 moved riders to seed 5, and the extra force is kept so the pinned hashes hold.)
      if (w.steps % 1000 === 500 || w.steps === 5700) for (const r of w.refuges) if (r.state === 'sheltering') r.shelterT = 500;
      if (w.steps % 400 === 200) {
        for (const r of w.refuges) {
          if (r.state === 'idle' || Math.abs(r.def.x0 - w.fox.x) >= 80) continue;
          const a = addAnimal(w.followers, 'rabbit', r.def.x0 - 2, w.terrain.heightAt(r.def.x0 - 2), w.time);
          a.state = 'committed';
          a.refugeId = r.def.id;
        }
      }
      return ap.next(w);
    },
    () => {
      if (ap.phase !== 'leaving') return;
      const fx = w.fox.x;
      const next = [...w.refuges].find((r) => r.def.x0 > fx + 20 && r.def.kind !== 'meadow');
      if (next) ap = plan(next.def.id);
    },
  );
}

function record(w: World, steps: number, input: () => Input, after = (): void => {}): Run {
  const run: Run = { hashes: [], steps: 0, seen: new Set(), maxRiders: 0 };
  const resolved = new Map<number, string>();
  let events = 0x811c9dc5;
  const note = (e: GameEvent): void => {
    events = fnv(events, `${w.steps}|${ser(e)};`);
    run.seen.add(e.type);
    if (e.type === 'refugeBanked' || e.type === 'refugeFailed') {
      if (resolved.has(e.refugeId)) run.seen.add(`straggler:${e.type}`);
      else if (e.type === 'refugeBanked' && (w.refuges.get(e.refugeId)?.shelterT ?? 0) >= 500) run.seen.add('bankedByValve');
      resolved.set(e.refugeId, e.type);
    }
    if (e.type === 'followerScattered' && resolved.get(w.followers.rabbits.find((r) => r.id === e.id)?.refugeId ?? -1) === 'refugeFailed') {
      run.seen.add('straggler:scattered');
    }
  };
  while (w.steps < steps && !w.over) {
    w.step(input());
    run.maxRiders = Math.max(run.maxRiders, w.followers.carried.length);
    if (w.followers.carried.length === 2 && w.followers.rabbits.some((r) => r.kind === 'owlet' && r.state === 'idle' && Math.abs(r.x - w.fox.x) < 0.5)) {
      run.seen.add('thirdOwletRefused');
    }
    if (w.fox.inWater && w.fox.soakT > 0) run.seen.add('wading');
    for (const e of w.drainEvents()) note(e);
    after();
    if (w.steps % EVERY === 0 || w.over) {
      run.hashes.push(stateHash(w, events));
      events = 0x811c9dc5;
    }
  }
  run.steps = w.steps;
  return run;
}

/**
 * Re-pinned once in M9.98 (rock refuges): drift from checkpoint 14 (step 3750) and riders from checkpoint 8 (step
 * 2250), where a new rock def enters the refuge registry. With rock defs masked, drift is identical to 610cbe6 for
 * the whole run and riders until terrain generation covers the first column the new rock changes (step 4000).
 * Riders checkpoints 15–21 (steps 4000–5500) moved again in M9.98 WP-3 (criterion 51): the snapshot's rock pill counts to the crack's
 * near edge, which the hash reads through `snapshot()`; the sim state is unchanged.
 * Re-pinned in M13.5 (decision 42: lower opening wind, closer streams) with a seed move (decision 24): drift 2 → 49
 * (drift seed 2 no longer refuses a drop with nothing to burn or puts its ember out; 49 is the lowest seed up to 200
 * that reaches every drift event) and riders 11 → 5 (seed 11 no longer fails a refuge or scatters a straggler; 5 is the
 * lowest seed that reaches every riders event).
 */
const PINNED = {
  drift: {
    seed: 49,
    steps: 4000,
    hashes: [
      '065ae2e5', '4023b76e', '6b838f7f', 'aae28b05', '80e1fa4b', '1e2e42f1', '27810ec2', 'c609d92d',
      'cbd8a433', '97c9e435', 'd5235813', '95c9848a', '431e4b7c', '3cbe78e9', 'ac5ca4ee', '47cd470c',
    ],
  },
  riders: {
    seed: 5,
    steps: 6000,
    hashes: [
      '7084d0b5', '32851400', '3aa6fc22', 'e339987d', '7fe54ae2', 'ec1d5a01', '0fd03837', 'cfdbd170',
      '1dd1578d', '1c4fc76a', '4e76bebd', '10ae50a1', '179c0fe4', 'e64d6b37', '662e3c97', '8c87b9d1',
      '11c62e67', 'a34a155b', '1733d0f9', '2d653066', 'c816d57c', 'dfb7863c', '7d3f846f', 'cd5586fe',
    ],
  },
};

let driftRun: Run;
let ridersRun: Run;

describe('M9.5 QA rare-branch parity (hashes from 610cbe6)', () => {
  beforeAll(() => {
    driftRun = drift(PINNED.drift.seed, PINNED.drift.steps);
    ridersRun = riders(PINNED.riders.seed, PINNED.riders.steps);
  });

  it('replays the pre-refactor hashes for a feel=false run with every objective done, wading and soaked', () => {
    expect(driftRun.hashes).toEqual(PINNED.drift.hashes);
  });

  it('the feel=false run reaches water with an ember, refused drops and no objective announcement', () => {
    for (const t of ['soaked', 'wading', 'emberPicked', 'emberDropped', 'nothingToBurn', 'emberOut']) expect(driftRun.seen).toContain(t);
    expect(driftRun.seen).not.toContain('objectiveComplete');
  });

  it('replays the pre-refactor hashes for two owlet riders, stragglers and banking by timeout', () => {
    expect(ridersRun.hashes).toEqual(PINNED.riders.hashes);
  });

  it('the riders run carries two owlets at once, refuses a third and never carries more', () => {
    expect(ridersRun.maxRiders).toBe(2);
    expect(ridersRun.seen).toContain('thirdOwletRefused');
  });

  it('the riders run banks stragglers at a banked refuge, scatters them at a failed one and banks by timeout', () => {
    for (const t of ['refugeFailed', 'straggler:refugeBanked', 'straggler:scattered', 'bankedByValve']) expect(ridersRun.seen).toContain(t);
    // M9.98: the treeless clearing round the deeper rock at 809 m left no meadow to qualify before step 6000 on seed 11,
    // so the drift run carries this assertion (M13.5: drift seed 49 qualifies one too).
    expect(driftRun.seen).toContain('meadowQualified');
  });
});
