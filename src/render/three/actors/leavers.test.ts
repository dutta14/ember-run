import { describe, expect, it } from 'vitest';
import { EXIT_3D } from '../../../config/look/actors/exit';
import { SHAKE_3D } from '../../../config/look/actors/shake';
import { ROCK_OUTCROP_3D } from '../../../config/look/three/refuges';
import { REFUGE_KINDS } from '../../../config/rules/animals';
import { FOX } from '../../../config/rules/fox';
import { TERRAIN } from '../../../config/rules/world';
import { CELL_BURNT, type FireGrid } from '../../../sim/fire';
import type { Species } from '../../../sim/species';
import type { RefugeDef, Terrain } from '../../../sim/terrain';
import type { LeaverPhase } from '../../diagnostics';
import { meander } from '../terrain';
import { createLeaver, EXITS, groupLeavers, leaverAlpha, leaverEnd, leaverPhase, leaverSoak, planLeaver, routeAt, walkStart, type ExitGround, type Leaver } from './leavers';
import type { FollowerMem } from './parts';

/** M9.99 WP-1 (pm-spec §3.A–3.C): each refuge kind's exit route and phases, on a synthetic strip of ground. */

const S = 1.9;
const STEP = 1 / 60;

interface Strip {
  water?: readonly [number, number];
  burnt?: readonly [number, number];
  burning?: readonly [number, number];
}

const inside = (c: number, r?: readonly [number, number]): boolean => !!r && c >= r[0] && c < r[1];

function ground(s: Strip): ExitGround {
  const terrain = { isWater: (c: number) => inside(c, s.water), heightAt: (x: number) => (inside(Math.floor(x), s.water) ? -TERRAIN.WATER_DEPTH : 0) } as unknown as Terrain;
  const fire = { isBurning: (c: number) => inside(c, s.burning), cellState: (c: number) => (inside(c, s.burnt) && !inside(c, s.burning) ? CELL_BURNT : 0) } as unknown as FireGrid;
  return { terrain, fire, S };
}

const mem = {} as FollowerMem;
const stream: RefugeDef = { kind: 'stream', id: 1, x0: 20, x1: 26, bedY: -TERRAIN.WATER_DEPTH, waterY: 0 };
const rock: RefugeDef = { kind: 'rock', id: 2, x0: 40, x1: 48, bedY: 0, waterY: 0, shelter: { x0: 42, x1: 46 }, mass: { height: 2, depth: 2, seed: 1 } };
const meadow: RefugeDef = { kind: 'meadow', id: 3, x0: 60, x1: 74, bedY: 0, waterY: 0, burntAt: 0 };

function leaver(def: RefugeDef, g: ExitGround, x: number, z: number, lane = 0, kind: Species = 'rabbit', shakeS = 0): Leaver {
  const l = createLeaver(100 + lane, kind, def.kind, def.id, 0, lane, mem, x, 0, z, Math.PI);
  planLeaver(l, def, g, shakeS);
  return l;
}

interface Sample {
  age: number;
  phase: LeaverPhase;
  x: number;
  z: number;
  col: number;
}

/** The route every 60 Hz frame from escape start until the leaver is gone. */
/** Design §1.6: a glancing deer halts for its look (off the rock), its walk lengthened by exactly the halt. */
describe('the deer halt', () => {
  it('stands still through its look and ends where it would have, later', () => {
    const g = ground({ water: [20, 26], burnt: [0, 20] });
    const D = EXIT_3D.glance.deer;
    const plain = leaver(stream, g, 23, -0.3, 0, 'deer', SHAKE_3D.deer.S);
    const l = createLeaver(100, 'deer', 'stream', stream.id, 0, 0, mem, 23, 0, -0.3, Math.PI);
    l.glanceIn = EXIT_3D.glance.FROM;
    planLeaver(l, stream, g, SHAKE_3D.deer.S);
    expect(l.halt).toBeCloseTo(D.EASE + D.LOOK, 9);
    // Lengthened by the halt as far as WALK_MAX_S lets it, the pace raised to walk as far.
    expect(l.walkS).toBeCloseTo(Math.min(plain.walkS + D.EASE + D.LOOK, EXIT_3D.WALK_MAX_S), 9);
    expect(l.walkV).toBeGreaterThanOrEqual(plain.walkV);
    const a = new Float64Array(3);
    const b = new Float64Array(3);
    const still = walkStart(l) + l.glanceIn + D.EASE;
    routeAt(l, still + 0.01, a);
    routeAt(l, still + D.LOOK - 0.01, b);
    expect(Math.hypot((a[0] ?? 0) - (b[0] ?? 0), (a[1] ?? 0) - (b[1] ?? 0))).toBeLessThan(1e-9);
    routeAt(l, walkStart(l) + l.walkS, a);
    routeAt(plain, walkStart(plain) + plain.walkS, b);
    expect(Math.hypot((a[0] ?? 0) - (b[0] ?? 0), (a[1] ?? 0) - (b[1] ?? 0))).toBeLessThan(1e-6);
  });

  it('never halts at the rock, a rabbit, or a deer that does not glance', () => {
    const g = ground({ water: [20, 26], burnt: [0, 20] });
    const rabbit = createLeaver(100, 'rabbit', 'stream', stream.id, 0, 0, mem, 23, 0, -0.3, Math.PI);
    rabbit.glanceIn = EXIT_3D.glance.FROM;
    planLeaver(rabbit, stream, g, SHAKE_3D.rabbit.S);
    expect(rabbit.halt).toBe(0);
    expect(leaver(stream, g, 23, -0.3, 0, 'deer', SHAKE_3D.deer.S).halt).toBe(0);
  });
});

function samples(l: Leaver, reduced = false): Sample[] {
  const out: Sample[] = [];
  const at = new Float64Array(3);
  for (let age = 0; age < leaverEnd(l); age += STEP) {
    routeAt(l, age, at);
    const x = at[0] ?? 0;
    const z = at[1] ?? 0;
    out.push({ age, phase: leaverPhase(l, age, reduced), x, z, col: Math.floor(x - meander(z)) });
  }
  return out;
}

const ORDER: Record<LeaverPhase, number> = { climbOut: 0, shake: 1, pause: 1, walkOff: 2, fade: 3 };

describe('the exit per refuge kind (M9.99 WP-1)', () => {
  it('has an exit row for every refuge kind', () => {
    expect(Object.keys(EXITS).sort()).toEqual(Object.keys(REFUGE_KINDS).sort());
  });

  it('passes through climb out, walk off and fade in order, within the timing bounds', () => {
    const g = ground({ water: [20, 26], burnt: [0, 20] });
    for (let lane = 0; lane < EXIT_3D.CAP.high; lane++) {
      const l = leaver(stream, g, 23, -0.3, lane);
      const s = samples(l);
      for (let i = 1; i < s.length; i++) expect(ORDER[s[i]?.phase ?? 'fade']).toBeGreaterThanOrEqual(ORDER[s[i - 1]?.phase ?? 'climbOut']);
      expect([...new Set(s.map((x) => x.phase))]).toEqual(['climbOut', 'walkOff', 'fade']);
      expect(l.climbEnd).toBeGreaterThanOrEqual(0.4);
      expect(l.climbEnd).toBeLessThanOrEqual(1);
      expect(l.walkEnd - l.shakeEnd).toBeGreaterThanOrEqual(2.5);
      expect(l.walkEnd - l.shakeEnd).toBeLessThanOrEqual(4);
      expect(leaverEnd(l) - l.walkEnd).toBeGreaterThanOrEqual(0.4);
      expect(leaverEnd(l) - l.walkEnd).toBeLessThanOrEqual(0.8);
      expect(leaverEnd(l)).toBeGreaterThanOrEqual(4);
      expect(leaverEnd(l)).toBeLessThanOrEqual(8);
    }
  });

  it('fades monotonically to zero while it keeps walking', () => {
    const g = ground({ water: [20, 26], burnt: [0, 20] });
    const l = leaver(stream, g, 23, -0.3);
    const s = samples(l).filter((x) => x.phase === 'fade');
    for (let i = 1; i < s.length; i++) {
      expect(leaverAlpha(l, s[i]?.age ?? 0)).toBeLessThanOrEqual(leaverAlpha(l, s[i - 1]?.age ?? 0));
      expect(s[i]?.z ?? 0).toBeLessThan(s[i - 1]?.z ?? 0);
    }
    expect(leaverAlpha(l, leaverEnd(l))).toBeCloseTo(0, 9);
  });

  it('climbs out of a stream on the burnt x0 bank, then walks off over burnt ground away from the trail', () => {
    const g = ground({ water: [20, 26], burnt: [0, 20] });
    for (let lane = 0; lane < EXIT_3D.CAP.high; lane++) {
      const l = leaver(stream, g, 23 + 0.3 * (lane - 4), -0.3, lane);
      const s = samples(l);
      const out = s.filter((x) => x.age >= l.climbEnd);
      for (const x of out) {
        expect(x.col, `lane ${lane} at ${x.age.toFixed(2)} s`).toBeLessThan(20);
        expect(20 - (x.x - meander(x.z))).toBeGreaterThanOrEqual(0.1 * S);
      }
      const walk = s.filter((x) => x.phase === 'walkOff');
      for (let i = 1; i < walk.length; i++) expect(walk[i]?.z ?? 0).toBeLessThanOrEqual(walk[i - 1]?.z ?? 0);
      for (const x of walk) expect(g.fire.cellState(x.col, 0)).toBe(CELL_BURNT);
      const net = (walk[0]?.z ?? 0) - (walk.at(-1)?.z ?? 0);
      expect(net).toBeGreaterThanOrEqual(2 * S);
      expect(Math.max(...s.map((x) => x.z))).toBeLessThanOrEqual(-0.3);
    }
  });

  it('climbs out on the far bank when only the far bank is burnt', () => {
    const g = ground({ water: [20, 26], burnt: [26, 60] });
    const l = leaver(stream, g, 23, -0.3);
    const walk = samples(l).filter((x) => x.phase === 'walkOff');
    expect(walk.every((x) => x.col >= 26 && g.fire.cellState(x.col, 0) === CELL_BURNT)).toBe(true);
  });

  it('crosses the widest stream from its huddle no faster than the run (followerTurns holds the climb to the run bound)', () => {
    const wide: RefugeDef = { ...stream, x1: 27 };
    const g = ground({ water: [20, 27], burnt: [0, 20] });
    const at = new Float64Array(3);
    for (let lane = 0; lane < EXIT_3D.CAP.high; lane++) {
      const x0 = 23.5 + 0.8;
      const l = leaver(wide, g, x0, -0.3, lane);
      let [px, pz] = [x0, -0.3];
      let top = 0;
      for (let age = 0; age < l.climbEnd; age += STEP) {
        routeAt(l, age, at);
        top = Math.max(top, Math.hypot((at[0] ?? 0) - px, (at[1] ?? 0) - pz) / STEP);
        [px, pz] = [at[0] ?? 0, at[1] ?? 0];
      }
      expect(top, `lane ${lane}`).toBeLessThanOrEqual(FOX.RUN_SPEED);
    }
  });

  it('keeps the walk within non-burning columns', () => {
    const g = ground({ water: [20, 26], burnt: [0, 20], burning: [0, 17] });
    const l = leaver(stream, g, 23, -0.3);
    for (const x of samples(l).filter((s) => s.phase === 'walkOff')) expect(g.fire.isBurning(x.col)).toBe(false);
  });

  it('falls back to dry ground, flagged, when no burnt ground is within reach', () => {
    const g = ground({ water: [20, 26] });
    const l = leaver(stream, g, 23, -0.3);
    expect(l.fallback).toBe(true);
    for (const x of samples(l).filter((s) => s.age >= l.climbEnd)) expect(g.terrain.isWater(x.col)).toBe(false);
  });

  it('leaves a rock straight out of its mouth, then along the face toward the nearer end, never back toward the trail', () => {
    const g = ground({ burnt: [0, 40] });
    const l = leaver(rock, g, 43, -2.4);
    const s = samples(l);
    const climb = s.filter((x) => x.phase === 'climbOut');
    for (let i = 1; i < climb.length; i++) expect(climb[i]?.x).toBeCloseTo(climb[0]?.x ?? 0, 6);
    const walk = s.filter((x) => x.phase === 'walkOff');
    for (let i = 1; i < walk.length; i++) {
      expect(walk[i]?.x ?? 0).toBeLessThan(walk[i - 1]?.x ?? 0);
      expect(walk[i]?.z ?? 0).toBeLessThanOrEqual(walk[i - 1]?.z ?? 0);
    }
    expect(Math.max(...s.map((x) => x.z))).toBeLessThanOrEqual(ROCK_OUTCROP_3D.FACE_Z + EXIT_3D.FACE_M * S + 1e-9);
  });

  it('gathers a stream group on the bank and walks it off together: the rabbits wait for the deer, within the gather cap (decision 37)', () => {
    const g = ground({ water: [20, 26], burnt: [0, 20] });
    const group = [leaver(stream, g, 23, -0.3, 0, 'rabbit', SHAKE_3D.rabbit.S), leaver(stream, g, 23.5, -0.6, 1, 'deer', SHAKE_3D.deer.S), leaver(stream, g, 22.5, 0, 2, 'rabbit', SHAKE_3D.rabbit.S)];
    const apart = Math.max(...group.map((l) => l.shakeEnd)) - Math.min(...group.map((l) => l.shakeEnd));
    expect(apart).toBeGreaterThan(0.5);
    groupLeavers(group, stream.id, 0, S);
    const starts = group.map(walkStart);
    expect(Math.max(...starts) - Math.min(...starts)).toBeLessThanOrEqual(EXIT_3D.STAGGER_S * (EXIT_3D.DELAY_LANES - 1) + 1e-9);
    for (const l of group) {
      expect(l.holdS).toBeLessThanOrEqual(EXIT_3D.GROUP_S + EXIT_3D.STAGGER_S * (EXIT_3D.DELAY_LANES - 1));
      expect(l.walkEnd - l.shakeEnd).toBeLessThanOrEqual(EXIT_3D.WALK_MAX_S + 1e-9);
      const s = samples(l).filter((x) => x.phase === 'walkOff' && x.age < walkStart(l));
      for (const x of s) expect(x.z).toBeCloseTo(s[0]?.z ?? 0, 9);
    }
  });

  it('breaks a tie at the middle of the rock toward −x, and just past the middle toward +x (decision 14)', () => {
    const g = ground({ burnt: [0, 100] });
    const heading = (x: number): number => {
      const walk = samples(leaver(rock, g, x, -2.4)).filter((s) => s.phase === 'walkOff');
      return Math.sign((walk.at(-1)?.x ?? 0) - (walk[0]?.x ?? 0));
    };
    const mid = (rock.x0 + rock.x1) / 2;
    expect(heading(mid)).toBe(-1);
    expect(heading(mid + 0.01)).toBe(1);
  });

  it('files a rock group off nearest-the-end first, never a leaver already walking, at one pace', () => {
    const g = ground({ burnt: [0, 40] });
    // 42.5, 43 and 43.5 leave round the −x end; 45.5 round the +x end, a file of its own (decision 56).
    const group = [43.5, 42.5, 45.5, 43].map((x, i) => leaver(rock, g, x, -2.4, i));
    groupLeavers(group, rock.id, 0, S);
    const left = group.filter((l) => l.dirX < 0).sort((a, b) => walkStart(a) - walkStart(b));
    expect(left.map((l) => l.p[0])).toEqual([42.5, 43, 43.5].map((x) => x - meander(-2.4)));
    for (let i = 1; i < left.length; i++) expect(walkStart(left[i] as Leaver) - walkStart(left[i - 1] as Leaver)).toBeGreaterThanOrEqual(EXIT_3D.FILE_S - 1e-9);
    expect(new Set(group.map((l) => l.walkV)).size).toBe(1);
    const held = group.map((l) => l.holdS);
    groupLeavers(group, rock.id, 10, S);
    expect(group.map((l) => l.holdS)).toEqual(held);
  });

  it('rises from a meadow huddle and walks off across the burnt strip', () => {
    const g = ground({ burnt: [55, 80] });
    const l = leaver(meadow, g, 66, 0.5);
    const walk = samples(l).filter((x) => x.phase === 'walkOff');
    expect(l.fallback).toBe(false);
    for (const x of walk) expect(g.fire.cellState(x.col, 0)).toBe(CELL_BURNT);
    for (let i = 1; i < walk.length; i++) expect(walk[i]?.z ?? 0).toBeLessThanOrEqual(walk[i - 1]?.z ?? 0);
  });

  it('gives a stream leaver its bank shake (the still pause under reduced motion), and no dry refuge one', () => {
    const g = ground({ water: [20, 26], burnt: [0, 20] });
    const l = leaver(stream, g, 23, -0.3, 0, 'rabbit', 0.7);
    expect(leaverPhase(l, l.climbEnd + 0.1, false)).toBe('shake');
    expect(leaverPhase(l, l.climbEnd + 0.1, true)).toBe('pause');
    const m = leaver(meadow, ground({ burnt: [55, 80] }), 66, 0.5, 0, 'rabbit', 0.7);
    expect(m.shakeEnd).toBe(m.climbEnd);
  });

  it('keeps a stream leaver soaked to the bank, dries it through the shake to the damp level, and dry by the fade (criterion 38)', () => {
    const g = ground({ water: [20, 26], burnt: [0, 20] });
    const l = leaver(stream, g, 23, -0.3, 0, 'rabbit', SHAKE_3D.rabbit.S);
    const at = samples(l).map((x) => ({ ...x, soak: leaverSoak(l, x.age) }));
    for (const x of at.filter((y) => y.phase === 'climbOut')) expect(x.soak).toBeGreaterThanOrEqual(0.9);
    const shake = at.filter((y) => y.phase === 'shake').map((y) => y.soak);
    for (let i = 1; i < shake.length; i++) expect(shake[i]).toBeLessThanOrEqual(shake[i - 1] ?? 1);
    expect(leaverSoak(l, l.shakeEnd)).toBeLessThanOrEqual(0.35);
    for (const x of at.filter((y) => y.phase === 'fade')) expect(x.soak).toBe(0);
  });

  it('never wets a rock or meadow leaver, and dries a stream owlet over its walk off (criterion 39)', () => {
    const r = leaver(rock, ground({ burnt: [30, 60] }), 44, 0.5);
    const m = leaver(meadow, ground({ burnt: [55, 80] }), 66, 0.5);
    for (const l of [r, m]) for (const x of samples(l)) expect(leaverSoak(l, x.age)).toBe(0);
    const o = leaver(stream, ground({ water: [20, 26], burnt: [0, 20] }), 23, -0.3, 0, 'owlet', 0);
    const walk = samples(o).filter((x) => x.phase === 'walkOff').map((x) => leaverSoak(o, x.age));
    expect(walk[0]).toBeGreaterThan(0.9);
    for (let i = 1; i < walk.length; i++) expect(walk[i]).toBeLessThan(walk[i - 1] ?? 1);
    expect(leaverSoak(o, o.walkEnd)).toBe(0);
  });

  it('lays out the same route for the same animal every time (no randomness)', () => {
    const g = ground({ water: [20, 26], burnt: [0, 20] });
    expect(samples(leaver(stream, g, 23, -0.3, 2))).toEqual(samples(leaver(stream, g, 23, -0.3, 2)));
  });
});
