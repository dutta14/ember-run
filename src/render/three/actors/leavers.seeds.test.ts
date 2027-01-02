import { afterEach, describe, expect, it } from 'vitest';
import { Autopilot, type AutopilotPlan } from '../../../game/autopilot';
import { EXIT_3D } from '../../../config/look/actors/exit';
import { SIM } from '../../../config/rules/engine';
import { RENDER3D } from '../../../config/look/camera';
import { NO_INPUT, type Input, type RefugeKind } from '../../../sim/types';
import type { RefugeDef } from '../../../sim/terrain';
import { World } from '../../../sim/world';
import { ROCK_OUTCROP_3D } from '../../../config/look/three/refuges';
import { FOLLOWERS_VIEW_3D } from '../../../config/look/actors/motion';
import type { Species } from '../../../sim/species';
import { FOLLOWER_MOTION } from '../species/motion';
import type { LeaverFact } from '../../diagnostics';
import { createFoxPose } from '../../shared/view3d';
import { meander } from '../terrain/shared';
import { buildView, disposeRigs } from './view.fixture';
import { pendingRepin } from '../../../sim/pendingRepin.fixture';

/**
 * M9.99 pm-spec criterion 11 (and 13, 14, 16, 17, 20): each fixed seed's refuge kind, headless. The real sim runs
 * the autopilot to the bank (on, at the rock: staying, the fox is run over before the walk ends); the actor view draws every step at 60 Hz from the first shelter until the last leaver
 * has faded, at S = 1.9 and 2.2; every leaver fact is checked on every frame after its climb out.
 */

afterEach(disposeRigs);

interface Run {
  /** Every frame's leaver facts after escape start, with the sim time since then. */
  frames: { t: number; leavers: LeaverFact[]; burning: (x: number, z: number) => boolean; water: (c: number) => boolean }[];
  /** Animals the sim escaped, and the refuge they left. */
  escaped: number;
  def: RefugeDef | null;
}

/** Hover the fox over the first meadow once its backburn is down (the e2e's seed-3 takeover, `m4-refuges.spec.ts`). */
function meadowPilot(plan: AutopilotPlan): { next(w: World): Input } {
  const auto = new Autopilot(plan);
  let hover = Number.NaN;
  return {
    next(w) {
      if (Number.isNaN(hover)) {
        if (w.embers.backburns.length === 0) return auto.next(w);
        hover = w.fox.x + 6;
      }
      const meadow = w.refuges.all().find((r) => r.def.kind === 'meadow');
      if (meadow) hover = (meadow.def.x0 + meadow.def.x1) / 2;
      return { ...NO_INPUT, left: w.fox.x > hover };
    },
  };
}

async function play(seed: number, kind: RefugeKind, S: number): Promise<Run> {
  const world = new World({ seed, completedObjectives: [], feel: true });
  world.terrain.ensure(1200);
  world.refuges.sync(world.terrain);
  // A meadow only exists once a backburn qualifies it.
  const first = world.refuges.all().find((r) => r.def.kind === kind);
  if (kind !== 'meadow') expect(first, `seed ${seed} has a ${kind}`).toBeDefined();
  const pilot =
    kind === 'meadow'
      ? meadowPilot({ refuge: 1, backburnOffset: 30, mode: 'stay', holdS: 1 })
      : new Autopilot(kind === 'stream' ? { refuge: 1, backburnOffset: 12, mode: 'stay', holdS: 1 } : { refuge: first?.def.id ?? 0, backburnOffset: null, mode: 'runOn', holdS: 1 });
  const { view, f } = await buildView('high');
  f.world = world;
  const pose = createFoxPose();
  const out: Run = { frames: [], escaped: 0, def: null };
  let escapeAt = Number.NaN;
  let drawing = false;
  const maxSteps = Math.round(150 / SIM.DT);
  for (let i = 0; i < maxSteps; i++) {
    world.step(pilot.next(world));
    for (const e of world.drainEvents()) {
      if (e.type === 'refugeBanked' && world.refuges.get(e.refugeId)?.def.kind === kind) view.refugeBanked(e.refugeId);
      if (e.type === 'rabbitsEscaping' && Number.isNaN(escapeAt) && world.refuges.get(e.refugeId)?.def.kind === kind) {
        escapeAt = world.time;
        out.escaped = e.n;
        out.def = world.refuges.get(e.refugeId)?.def ?? null;
      }
    }
    drawing ||= world.followers.rabbits.some((r) => r.state === 'sheltered' && world.refuges.get(r.refugeId)?.def.kind === kind);
    if (!drawing) continue;
    const fox = world.fox;
    Object.assign(pose, { x: fox.x, y: fox.y, vx: fox.vx, vy: fox.vy, grounded: fox.grounded, facing: fox.vx < 0 ? -1 : 1 });
    f.time = world.time;
    f.dt = SIM.DT;
    f.c0 = f.viewL = fox.x - 60;
    f.c1 = f.viewR = fox.x + 60;
    view.update(f, { pose, foxVisible: true, carried: -1, scale: S, base: S }, world.followers.rabbits, world.refuges, []);
    if (Number.isNaN(escapeAt)) continue;
    const t = world.time - escapeAt;
    out.frames.push({ t, leavers: view.leavers(), burning: (x, z) => world.fire.isBurning(Math.floor(x - meander(z))), water: (c) => world.terrain.isWater(c) });
    if (t > 9 || world.over) break;
  }
  expect(Number.isNaN(escapeAt), `seed ${seed}'s ${kind} banks and escapes`).toBe(false);
  return out;
}

/** Horizontal distance (meander-adjusted x) from the root to the nearest water column's edge; Infinity when none near. */
function waterGap(x: number, z: number, water: (c: number) => boolean): number {
  const xp = x - meander(z);
  const c0 = Math.floor(xp);
  let best = Infinity;
  for (let c = c0 - 3; c <= c0 + 3; c++) if (water(c)) best = Math.min(best, xp < c ? c - xp : xp >= c + 1 ? xp - (c + 1) : 0);
  return best;
}

const SEEDS: readonly [RefugeKind, number][] = [
  ['stream', 1],
  ['rock', 6],
  ['meadow', 3],
];

/**
 * Criteria 16 and 17 at the rock (decision 36, amending the pm spec): the face leg stays on the apron (in front of the
 * face, behind the fox's lane); once a leaver clears the outcrop's end (W1, `END_M` × S past it) every step heads within
 * ±35° of −z and it makes ≥ 2.0 m × S of −z before its fade starts.
 */
function rockRule(run: Run, S: number): void {
  const d = run.def;
  expect(d?.kind).toBe('rock');
  if (!d) return;
  const left = d.x0 - EXIT_3D.END_M * S;
  const right = d.x1 + EXIT_3D.END_M * S;
  const clearAt = new Map<number, number>();
  const last = new Map<number, LeaverFact>();
  const away = new Map<number, number>();
  const turned = new Set<number>();
  for (const fr of run.frames) {
    for (const l of fr.leavers) {
      const at = `${l.species} ${l.id} ${l.phase} t ${fr.t.toFixed(3)} x ${l.x.toFixed(2)} z ${l.z.toFixed(2)}`;
      const prev = last.get(l.id);
      last.set(l.id, l);
      if (l.phase !== 'walkOff') continue;
      const xp = l.x - meander(l.z);
      const z0 = clearAt.get(l.id);
      if (z0 === undefined) {
        expect(l.z, `${at}: the face leg stays in front of the face`).toBeGreaterThanOrEqual(ROCK_OUTCROP_3D.FACE_Z);
        expect(l.z, `${at}: and behind the fox's lane`).toBeLessThan(0);
        if (xp <= left + 1e-6 || xp >= right - 1e-6) clearAt.set(l.id, l.z);
        continue;
      }
      away.set(l.id, z0 - l.z);
      if (!prev || prev.phase !== 'walkOff') continue;
      const dx = l.x - prev.x;
      const dz = l.z - prev.z;
      if (Math.hypot(dx, dz) < 1e-9) continue;
      const off = (Math.atan2(Math.abs(dx), -dz) * 180) / Math.PI;
      // Past the end it rounds an arc onto its heading (decision 38): outside the face's span, never back toward the lane.
      if (!turned.has(l.id)) {
        expect(xp <= left + 1e-6 || xp >= right - 1e-6, `${at}: the turn is past the outcrop's end`).toBe(true);
        expect(dz, `${at}: the turn never heads back toward the lane`).toBeLessThanOrEqual(1e-9);
        if (off <= 35) turned.add(l.id);
        continue;
      }
      expect(off, `${at}: heading off −z`).toBeLessThanOrEqual(35);
    }
  }
  expect(turned.size, 'every rock leaver is on its heading before its fade').toBe(last.size);
  expect(clearAt.size, 'every rock leaver clears the outcrop end before its fade').toBe(last.size);
  for (const [id, dz] of away) expect(dz, `rock leaver ${id} walked −z past the end`).toBeGreaterThanOrEqual(2 * S);
}

/** A drawn body's length at actor scale `S` (m): its look row's length at its render scale. */
const bodyLen = (k: Species, S: number): number => (FOLLOWER_MOTION[k].look?.length ?? 0) * S * FOLLOWERS_VIEW_3D.update.sr * FOLLOWER_MOTION[k].scale;

/** Criterion 19: the closest two walking-off leavers of one refuge on any frame, over the larger body's length. */
function closest(run: Run, S: number): { gap: number; at: string } {
  let gap = Infinity;
  let at = '';
  for (const fr of run.frames) {
    const w = fr.leavers.filter((l) => l.phase === 'walkOff');
    for (let p = 0; p < w.length; p++) {
      for (let q = p + 1; q < w.length; q++) {
        const u = w[p] as LeaverFact;
        const v = w[q] as LeaverFact;
        const g = Math.hypot(u.x - v.x, u.z - v.z) / Math.max(bodyLen(u.species, S), bodyLen(v.species, S));
        if (g < gap) {
          gap = g;
          at = `t ${fr.t.toFixed(3)}: ${u.species} ${u.id} (${u.phaseAge.toFixed(2)} s, ${u.x.toFixed(2)}, ${u.z.toFixed(2)}) and ${v.species} ${v.id} (${v.phaseAge.toFixed(2)} s, ${v.x.toFixed(2)}, ${v.z.toFixed(2)})`;
        }
      }
    }
  }
  return { gap, at };
}

describe('leavers on the fixed seeds, headless (M9.99 criterion 11)', () => {
  for (const [kind, seed] of SEEDS) {
    for (const S of [RENDER3D.ACTOR_SCALE, RENDER3D.ACTOR_SCALE_SMALL]) {
      it.skipIf(pendingRepin(`leavers.seeds › seed ${seed} ${kind}`))(`seed ${seed}'s ${kind}, S ${S}: out of the water after the climb, on burnt ground, never into fire, away from the trail and gone by 9 s`, async () => {
        const run = await play(seed, kind, S);
        expect(run.escaped).toBeGreaterThan(0);
        const seen = new Set<number>();
        const lastZ = new Map<number, number>();
        const walkStart = new Map<number, number>();
        const walked = new Map<number, number>();
        for (const fr of run.frames) {
          for (const l of fr.leavers) {
            seen.add(l.id);
            if (l.phase === 'climbOut') continue;
            const at = `${l.species} ${l.id} ${l.phase} t ${fr.t.toFixed(3)} x ${l.x.toFixed(2)} z ${l.z.toFixed(2)}`;
            expect(l.inWater, at).toBe(false);
            expect(waterGap(l.x, l.z, fr.water), at).toBeGreaterThanOrEqual(0.1 * S);
            expect(Math.abs(l.y - l.ground), at).toBeLessThanOrEqual(0.005 * S);
            if (l.phase !== 'walkOff') continue;
            expect(l.onBurnt || l.fallback, at).toBe(true);
            expect(fr.burning(l.x, l.z), at).toBe(false);
            const z0 = lastZ.get(l.id);
            if (z0 !== undefined) expect(l.z, at).toBeLessThanOrEqual(z0 + 1e-9);
            lastZ.set(l.id, l.z);
            if (!walkStart.has(l.id)) walkStart.set(l.id, l.z);
            walked.set(l.id, (walkStart.get(l.id) ?? l.z) - l.z);
          }
        }
        expect(seen.size, 'every escaped animal became a leaver').toBe(Math.min(run.escaped, EXIT_3D.CAP.high));
        expect(run.frames.at(-1)?.leavers ?? [], 'gone by 9 s after escape start').toEqual([]);
        const near = closest(run, S);
        expect(near.gap, `criterion 19, closest pair at ${near.at}`).toBeGreaterThanOrEqual(0.5);
        if (kind !== 'rock') for (const [id, dz] of walked) expect(dz, `leaver ${id} walked −z`).toBeGreaterThanOrEqual(2 * S);
        else rockRule(run, S);
      }, 60_000);
    }
  }
});
