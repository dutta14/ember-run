import { beforeAll, describe, expect, it } from 'vitest';
import { LAYERS } from '../config/rules/engine';
import { NO_INPUT, type GameEvent, type Input } from '../sim/types';
import { World } from '../sim/world';
import { Autopilot } from './autopilot';

/**
 * M9.5 L1 late-game parity (architecture §7 R-6, PM criteria 2, 3, 5): a seeded autopilot run of 6,000 steps per seed,
 * hashing the whole sim state and the drained events every 250 steps. Pinned at `610cbe6`, before any kernel move;
 * a changed hash is a behaviour change, so fix the code. Re-pinned only for owner-approved gameplay changes (below).
 *
 * The driver chains the debug autopilot over every terrain refuge ahead (backburning every other one, so some bank and
 * some fail) and turns back for a calling owlet, so the run reaches banking, failure, meadows, owlets, spot fires and
 * a wind shift.
 */

const STEPS = 6000;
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

/** Exact plain text of a value: every number round-trips (−0 kept), object keys sorted, functions skipped. */
function ser(v: unknown): string {
  if (typeof v === 'number') return Object.is(v, -0) ? '-0' : String(v);
  if (typeof v === 'string') return JSON.stringify(v);
  if (typeof v !== 'object' || v === null) return String(v);
  if (ArrayBuffer.isView(v)) return `[${Array.from(v as unknown as ArrayLike<number>, ser).join(',')}]`;
  if (Array.isArray(v)) return `[${v.map(ser).join(',')}]`;
  const o = v as Record<string, unknown>;
  const keys = Object.keys(o)
    .filter((k) => typeof o[k] !== 'function')
    .sort();
  return `{${keys.map((k) => `${k}:${ser(o[k])}`).join(',')}}`;
}

/** Every per-cell and per-column fire array over the active window, plus the grid's scalars. */
function fireHash(h: number, w: World): number {
  const f = w.fire;
  const c0 = f.activeMin - f.minCol;
  const c1 = f.activeMax - f.minCol + 1;
  const perCell = [f.fuel, f.fuel0, f.heatWild, f.heatBack, f.state, f.kind, f.arrivedAt];
  const perCol = [f.colIntensity, f.canopyIgnitedAt, f.burntAt, f.trampled, f.creep];
  for (const a of perCell) h = fnvBytes(h, a.subarray(c0 * LAYERS, Math.max(c0, c1) * LAYERS));
  for (const a of perCol) h = fnvBytes(h, a.subarray(c0, Math.max(c0, c1)));
  return fnv(
    h,
    ser({
      min: f.minCol,
      lo: f.activeMin,
      hi: f.activeMax,
      time: f.time,
      n: f.burningCount,
      front: f.frontX,
      ceil: f.spotCeil,
      spots: f.spots,
    }),
  );
}

function stateText(w: World): string {
  const f = w.followers;
  const e = w.embers;
  return ser({
    time: w.time,
    steps: w.steps,
    generatedTo: w.terrain.generatedTo,
    fox: w.fox,
    followers: {
      rabbits: f.rabbits,
      line: f.line,
      carried: f.carried,
      spawned: f.spawned,
      nextId: f.nextId,
      crumbX: f.crumbX,
      crumbY: f.crumbY,
      crumbHead: f.crumbHead,
      crumbCount: f.crumbCount,
    },
    refuges: [...w.refuges],
    meadows: { activeId: w.meadows.activeId, sinceCheck: w.meadows.sinceCheck },
    owlets: { nextAt: w.owlets.nextAt, rng: w.owlets.rng.state() },
    embers: {
      carried: e.carried,
      drifts: e.drifts,
      backburns: e.backburns,
      nextDriftId: e.nextDriftId,
      noEmber: e.noEmberCooldown,
      repick: e.repickLock,
    },
    director: w.director,
    weather: {
      untilNext: w.weather.untilNext,
      shift: w.weather.shift,
      effect: w.weather.effect,
      rng: w.weather.rng.state(),
    },
    smoke: w.smoke,
    score: w.score,
    rng: w.rng.state(),
    over: w.over,
  });
}

interface Run {
  hashes: string[];
  steps: number;
  seen: Set<string>;
}

function play(seed: number): Run {
  const w = new World({ seed });
  let plans = 0;
  const plan = (refuge: number): Autopilot =>
    new Autopilot({
      refuge,
      backburnOffset: plans++ % 2 === 0 ? 12 : null,
      mode: 'runOn',
      holdS: 2,
    });
  let ap = plan([...w.refuges][0]?.def.id ?? 0);
  const back: Input = { ...NO_INPUT, left: true };
  let owlet: number | null = null;
  const hashes: string[] = [];
  const seen = new Set<string>();
  let events = 0x811c9dc5;
  const note = (e: GameEvent): void => {
    events = fnv(events, `${w.steps}|${ser(e)};`);
    seen.add(e.type === 'followerCarried' ? `followerCarried:${e.species}` : e.type);
    if (e.type === 'owletCalling' && ap.phase !== 'sheltering') owlet = e.id;
  };
  while (w.steps < STEPS && !w.over) {
    let input = ap.next(w);
    if (owlet !== null) {
      const id = owlet;
      const a = w.followers.rabbits.find((r) => r.id === id);
      if (!a || a.state !== 'idle') owlet = null;
      else if (w.fox.x > a.x) input = back;
    }
    w.step(input);
    for (const e of w.drainEvents()) note(e);
    if (ap.phase === 'leaving') {
      const fx = w.fox.x;
      const next = [...w.refuges].find((r) => r.def.x0 > fx + 20 && r.def.kind !== 'meadow');
      if (next) ap = plan(next.def.id);
    }
    if (w.steps % EVERY === 0 || w.over) {
      const h = fireHash(fnv(events, stateText(w)), w);
      hashes.push(h.toString(16).padStart(8, '0'));
      events = 0x811c9dc5;
    }
  }
  return { hashes, steps: w.steps, seen };
}

/**
 * Re-pinned once in M9.98 (rock refuges): seed 11 from checkpoint 7 (step 2000) and seed 42 from checkpoint 15
 * (step 4000), the first checkpoints whose state holds a new rock def; with rock defs masked, both stay equal to
 * the 610cbe6 hashes until terrain generation reaches the first column the new rock changes.
 *
 * Re-pinned again in M13.5 (decision 42: lower opening wind, closer streams). Seeds 11 and 42 (like most seeds) now
 * end near 33 s, caught by the front soon after the first bank. Seeds 19 and 49 are the lowest pair over seeds 1–60
 * that both run 6,000 steps and together reach every late-game event below (decision 24: a seed move, not a lower bar).
 */
const PINNED: Record<number, { steps: number; hashes: readonly string[] }> = {
  19: {
    steps: 6000,
    hashes: [
      '4555486a', 'e03a6356', 'c1f69124', 'f7bfd9b3', '5734b51c', 'f2e7a1b4', 'f2ece0f9', '13641c95',
      'b20bf414', '02584ff6', 'aa282970', '0da9d1ea', '3763a8d9', '5b59c703', '5df2f289', 'b8b7425b',
      '386d2d2e', '33a92db1', 'f8be957a', 'f36eefec', '3cea9a5a', '5299b103', '28e5206a', '8b2d9d34',
    ],
  },
  49: {
    steps: 6000,
    hashes: [
      'defee5e5', '31327f9a', '04983714', 'b6ac5d53', '78717098', '9e0dc03d', '6af1aeb6', 'fc510c89',
      'af20fd7f', '1cd5ca18', 'b4909c30', '7efc6d24', 'a97cd455', '29b0f53a', '13f2b6df', '6b54f2d1',
      '9452ff70', '265e95cb', '2e1d8879', 'bce88a5f', 'ba168325', '6b74308d', '9f31e442', '6317cdb5',
    ],
  },
};

const SEEDS = Object.keys(PINNED).map(Number);
const runs = new Map<number, Run>();

describe('M9.5 L1 late-game parity (pinned at 610cbe6; re-pinned for M9.98 rocks and M13.5 tuning)', () => {
  beforeAll(() => {
    for (const seed of SEEDS) runs.set(seed, play(seed));
  });

  it.each(SEEDS)('seed %i replays the pinned late-game hashes every 250 steps', (seed) => {
    const run = runs.get(seed);
    expect(run?.steps).toBe(PINNED[seed]?.steps);
    expect(run?.hashes).toEqual(PINNED[seed]?.hashes);
  });

  it('runs at least 5,000 live steps per seed', () => {
    for (const seed of SEEDS) expect(runs.get(seed)?.steps).toBeGreaterThanOrEqual(5000);
  });

  it('reaches the late game: banking, failure, a dropped ember, a meadow, a carried owlet, spot fires and a wind shift', () => {
    const seen = new Set<string>();
    for (const run of runs.values()) for (const t of run.seen) seen.add(t);
    for (const t of ['refugeBanked', 'emberDropped', 'meadowQualified', 'followerCarried:owlet', 'spotFire', 'windShift']) expect(seen).toContain(t);
    expect(seen.has('refugeFailed') || seen.has('followerScattered')).toBe(true);
  });
});
