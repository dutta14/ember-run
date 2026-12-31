// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { FIXTURES } from '../../../../scripts/assets/make-fixtures';
import type { Kit } from '../../../../scripts/assets/models';
import { GROUND_ART } from '../../../config/look/ground';
import { ROCK_KIT_3D, ROCK_OUTCROP_3D } from '../../../config/look/three/refuges';
import type { KitPartName, Tier } from '../../../content/contract';
import type { RefugeDefOf } from '../../../sim/terrain';
import { rockFormation, type RockFormation } from '../../shared/rockShelter';
import { plantRise } from './rockDressing';
import { authoredShapes } from '../content/authoredKit.fixture';
import { assembleRock, type KitPlacement, type KitShapes, type RockAssembly, type V3 } from './rockKit';

/** A kit fixture's parts measured as the loader measures a file: bounds, mouth sockets, triangles (12 per box). */
function shapesOf(kit: Kit): KitShapes {
  const out: KitShapes = {};
  for (const { name, pieces } of kit.parts) {
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (const { at, half } of pieces)
      for (let k = 0; k < 3; k++) {
        min[k] = Math.min(min[k] as number, (at[k] as number) - (half[k] as number));
        max[k] = Math.max(max[k] as number, (at[k] as number) + (half[k] as number));
      }
    const l = kit.sockets.find((s) => s.parent === name && s.name === 'socket_mouth_l')?.at;
    const r = kit.sockets.find((s) => s.parent === name && s.name === 'socket_mouth_r')?.at;
    out[name as KitPartName] = { min: min as unknown as V3, max: max as unknown as V3, triangles: pieces.length * 12, ...(l && r ? { sockets: { l, r } } : {}) };
  }
  return out;
}

type Kits = Record<RockFormation, Record<Tier, KitShapes>>;
const KITS: Kits = {
  pile: {
    high: shapesOf(FIXTURES['test-rock-kit']?.tiers.high.kit as Kit),
    medium: shapesOf(FIXTURES['test-rock-kit']?.tiers.medium.kit as Kit),
    low: shapesOf(FIXTURES['test-rock-kit']?.tiers.low.kit as Kit),
  },
  knoll: {
    high: shapesOf(FIXTURES['test-rock-kit-knoll']?.tiers.high.kit as Kit),
    medium: shapesOf(FIXTURES['test-rock-kit-knoll']?.tiers.medium.kit as Kit),
    low: shapesOf(FIXTURES['test-rock-kit-knoll']?.tiers.low.kit as Kit),
  },
};

function rock(x0: number, span: number, inset: number, height: number, depth: number, seed: number): RefugeDefOf<'rock'> {
  return { id: seed, kind: 'rock', x0, x1: x0 + span, bedY: 2, waterY: 2, shelter: { x0: x0 + inset, x1: x0 + inset + 4 }, mass: { height, depth, seed } };
}

/** The first seed from `seed` whose def draws as `formation`. */
function as(formation: RockFormation, x0: number, span: number, inset: number, h: number, depth: number, seed: number): RefugeDefOf<'rock'> {
  for (let s = seed; ; s++) {
    const d = rock(x0, span, inset, h, depth, s);
    if (rockFormation(d) === formation) return d;
  }
}

/** Every shape the sim can plan (spans 20–30, the mouth at either end or the middle, masses 4–8 m by 6–12 m), in both formations. */
const DEFS: RefugeDefOf<'rock'>[] = [];
for (const formation of ['pile', 'knoll'] as const)
  for (const span of [20, 25, 30])
    for (const h of [4, 6, 8])
      for (const inset of [6, Math.floor((span - 4) / 2), span - 10])
        for (const depth of [6, 12])
          DEFS.push(as(formation, 600 + span * 7, span, inset, h, depth, span * 13 + h * 7 + inset + depth));
const BASES = [1, 1.25, 1.9, 2.2];
const SHIPPED: Kits = await authoredShapes();
const TIERS: Tier[] = ['high', 'medium', 'low'];
const EPS = 1e-9;

/** A placement's world z range (front, back) from its matrix and part bounds. */
function zRange(p: KitPlacement, shapes: KitShapes): [number, number] {
  const s = shapes[p.part];
  if (!s) throw new Error(p.part);
  const tz = p.matrix[14] as number;
  return [tz + p.sz * s.max[2], tz + p.sz * s.min[2]];
}

const sideOf = (a: RockAssembly, side: -1 | 1): KitPlacement[] => a.placements.filter((p) => p.side === side);

/** The assembler's criteria, held for the fixture kits (WP-0) and the shipped kits (WP-3). */
function suite(kits: Kits, known: { knollLowTall?: boolean } = {}): void {
  const build = (def: RefugeDefOf<'rock'>, tier: Tier, base: number, footAt?: (x: number) => number): RockAssembly => {
    const a = assembleRock(def, tier, base, kits[rockFormation(def)][tier], footAt);
    if (!a) throw new Error(`no assembly for rock ${def.id}`);
    return a;
  };
  /** Every (def, tier, base) assembly, made once. */
  const all = DEFS.flatMap((def) => TIERS.flatMap((tier) => BASES.map((base) => ({ def, tier, base, a: build(def, tier, base) }))));
  const every = (): typeof all => all;

  it('has both formations across the grid', () => {
    expect(new Set(DEFS.map(rockFormation))).toEqual(new Set(['pile', 'knoll']));
  });

  it('lands the mouth sockets on shelter.x0 and shelter.x1 (± 0.05 m) at trail level, at actor scales 1, 1.25, 1.9 and 2.2', () => {
    for (const { def, tier, a } of every()) {
      expect(Math.abs(a.sockets[0] - def.shelter.x0)).toBeLessThanOrEqual(0.05);
      expect(Math.abs(a.sockets[1] - def.shelter.x1)).toBeLessThanOrEqual(0.05);
      const core = a.placements[0] as KitPlacement;
      const sock = kits[a.formation][tier][a.core]?.sockets;
      if (!sock) throw new Error('core without sockets');
      expect(Math.abs((core.matrix[13] as number) + core.sy * sock.l[1] - def.waterY)).toBeLessThanOrEqual(0.05);
    }
  });

  it('covers [x0, x1] at ground level with no uncovered interval, at most 3 m past either end', () => {
    for (const { def, a } of every()) {
      const spans = a.placements.map((p) => [p.x0, p.x1] as const).sort((p, q) => p[0] - q[0]);
      expect(spans[0]?.[0]).toBeLessThanOrEqual(def.x0 + EPS);
      expect(spans[0]?.[0]).toBeGreaterThanOrEqual(def.x0 - ROCK_KIT_3D.OVERHANG_M - EPS);
      let reach = spans[0]?.[1] ?? -Infinity;
      for (const [x0, x1] of spans.slice(1)) {
        expect(x0).toBeLessThanOrEqual(reach + EPS);
        reach = Math.max(reach, x1);
      }
      expect(reach).toBeGreaterThanOrEqual(def.x1 - EPS);
      expect(reach).toBeLessThanOrEqual(def.x1 + ROCK_KIT_3D.OVERHANG_M + EPS);
    }
  });

  it('overlaps every pair of neighbouring pieces by 0.5–1 m, the core and its first wing by up to TUCK_MAX more, never within MOUTH_CLEAR of the mouth', () => {
    const K = ROCK_KIT_3D;
    for (const { def, a } of every())
      for (const side of [-1, 1] as const) {
        let prev = a.placements[0] as KitPlacement;
        for (const p of sideOf(a, side)) {
          const o = side < 0 ? p.x1 - prev.x0 : prev.x1 - p.x0;
          expect(o).toBeGreaterThanOrEqual(K.OVERLAP_MIN - EPS);
          // Decision 32: a short side tucks its first wing into the core.
          expect(o).toBeLessThanOrEqual(K.OVERLAP_MAX + (prev.side === 0 ? K.TUCK_MAX : 0) + EPS);
          if (side < 0) expect(p.x1).toBeLessThanOrEqual(def.shelter.x0 - K.MOUTH_CLEAR + EPS);
          else expect(p.x0).toBeGreaterThanOrEqual(def.shelter.x1 + K.MOUTH_CLEAR - EPS);
          prev = p;
        }
      }
  });

  it('keeps the scale limits: core x 0.975–1.025, wings x 0.85–1.15, y/x and z/x 0.8–1.2, no rotation or shear', () => {
    for (const { a } of every())
      for (const p of a.placements) {
        const [lo, hi] = p.side === 0 ? [0.975, 1.025] : [0.85, 1.15];
        expect(p.sx).toBeGreaterThanOrEqual(lo - EPS);
        expect(p.sx).toBeLessThanOrEqual(hi + EPS);
        for (const r of [p.sy / p.sx, p.sz / p.sx]) {
          expect(r).toBeGreaterThanOrEqual(0.8 - EPS);
          expect(r).toBeLessThanOrEqual(1.2 + EPS);
        }
        const m = p.matrix;
        expect([m[1], m[2], m[4], m[6], m[8], m[9]]).toEqual([0, 0, 0, 0, 0, 0]);
        expect(m[0]).toBeCloseTo((p.mirrored ? -1 : 1) * p.sx, 12);
      }
  });

  it('stands at most heightM (9 m) over the base with plants included, its own top within 0.85–1.15 of the lifted target', () => {
    const over: string[] = [];
    for (const { def, base, a } of every()) {
      const plantTop = Math.max(-Infinity, ...a.plants.map((p) => p.y + p.s * plantRise(p.kind)));
      expect(Math.max(a.top, plantTop) - def.waterY).toBeLessThanOrEqual(ROCK_OUTCROP_3D.TOP_M + EPS);
      const own = a.top - def.waterY;
      expect(own).toBeGreaterThanOrEqual(0.85 * a.target);
      if (own > 1.15 * a.target) over.push(`${a.formation} ${a.core} mass ${def.mass.height} ×${base}`);
    }
    if (!known.knollLowTall) expect(over).toEqual([]);
    else {
      // R2 row 2: the knoll's core_low (round 2 6.45 m) can't come down to 1.15 × a 4 m knoll's target at the y floor (0.8).
      expect(over.length).toBeGreaterThan(0);
      for (const o of over) expect(o).toMatch(/^knoll core_low /);
    }
  });

  it('keeps the front out of the run band (z ≤ its near edge, inside FACE_Z + 0.3) and the back within the lifted depth + 10 %, unless at the z scale floor', () => {
    const O = ROCK_OUTCROP_3D;
    let floored = 0;
    for (const { def, tier, a } of every()) {
      const depth = def.mass.depth * Math.min(a.lift, O.DEPTH_LIFT_MAX);
      for (const p of a.placements) {
        const [front, back] = zRange(p, kits[a.formation][tier]);
        expect(front).toBeLessThanOrEqual(O.FACE_Z + 0.3 + EPS);
        // Decision 34: no piece's bounds reach the props run band (the trail the animals run).
        expect(front).toBeLessThanOrEqual(GROUND_ART.PROPS.runBand[0] + EPS);
        if (O.FACE_Z - back <= 1.1 * depth + EPS) continue;
        // Decision 18: the aspect limit (pm-spec 13) wins over the depth (pm-spec 14) for a piece authored deeper than that.
        expect(p.sz).toBeCloseTo(ROCK_KIT_3D.ASPECT_MIN * p.sx, 9);
        floored++;
      }
    }
    expect(floored).toBeGreaterThan(0);
  });

  it('thins the pile toward its ends and ends the knoll on a cap on both sides, after a shoulder where one fits', () => {
    for (const { def, a } of every())
      for (const side of [-1, 1] as const) {
        const wings = sideOf(a, side);
        if (a.formation === 'knoll') {
          expect(wings.length).toBeGreaterThan(0);
          expect(wings[wings.length - 1]?.part.startsWith('cap_')).toBe(true);
          // The crown continues down a shoulder wherever one fits (design-spec §2.2's seam heights).
          const core = a.placements[0] as KitPlacement;
          const need = side < 0 ? core.x0 - def.x0 : def.x1 - core.x1;
          if (need >= 8) expect(wings[0]?.part.startsWith('shoulder_')).toBe(true);
        } else {
          let top = (a.placements[0] as KitPlacement).top;
          for (const w of wings) {
            expect(w.top).toBeLessThanOrEqual(top + EPS);
            top = w.top;
          }
        }
      }
  });

  it('repeats only trail_s on the pile, never next to an unflipped copy of itself', () => {
    for (const { a } of every()) {
      if (a.formation !== 'pile') continue;
      for (const side of [-1, 1] as const) {
        const wings = sideOf(a, side);
        const parts = wings.map((w) => w.part);
        for (const p of new Set(parts)) if (p !== 'trail_s') expect(parts.filter((q) => q === p)).toHaveLength(1);
        for (let i = 1; i < wings.length; i++) {
          const [u, v] = [wings[i - 1] as KitPlacement, wings[i] as KitPlacement];
          if (u.part === v.part) expect(u.mirrored).not.toBe(v.mirrored);
        }
      }
    }
  });

  it('mirrors the left wings (authored for the right) and keeps each on its side of the core', () => {
    for (const { a } of every()) {
      const core = a.placements[0] as KitPlacement;
      for (const w of a.placements.slice(1)) {
        if (w.side < 0) expect(w.x0).toBeLessThan(core.x0);
        else expect(w.x1).toBeGreaterThan(core.x1);
      }
    }
  });

  it('puts plants at the pieces feet, never in the mouth, within the tier caps, and a tuft at every join', () => {
    const O = ROCK_OUTCROP_3D;
    for (const { def, tier, a } of every()) {
      const lo = Math.min(...a.placements.map((p) => p.x0));
      const hi = Math.max(...a.placements.map((p) => p.x1));
      for (const p of a.plants) {
        expect(p.x < def.shelter.x0 || p.x > def.shelter.x1).toBe(true);
        expect(p.x).toBeGreaterThanOrEqual(lo - 1.5);
        expect(p.x).toBeLessThanOrEqual(hi + 1.5);
        expect(Math.abs(p.z - O.FACE_Z)).toBeLessThanOrEqual(1.5);
        expect(Math.abs(p.y - def.waterY)).toBeLessThanOrEqual(0.05 + EPS);
      }
      const tufts = a.plants.filter((p) => p.kind === 'tuft').length;
      const cap = tier === 'low' ? O.TUFTS_LOW : tier === 'medium' ? O.TUFTS_MEDIUM : O.TUFTS_HIGH;
      expect(tufts).toBeLessThanOrEqual(a.formation === 'pile' ? Math.min(cap, O.PILE_TUFTS) : cap);
      const shrubs = a.plants.length - tufts;
      expect(shrubs).toBeLessThanOrEqual(tier === 'low' ? O.SHRUBS_LOW : tier === 'medium' ? O.SHRUBS_MEDIUM : O.SHRUBS_HIGH);
      for (const side of [-1, 1] as const) {
        let prev = a.placements[0] as KitPlacement;
        for (const w of sideOf(a, side)) {
          const join = side < 0 ? (prev.x0 + w.x1) / 2 : (prev.x1 + w.x0) / 2;
          expect(a.plants.some((p) => p.kind === 'tuft' && Math.abs(p.x - join) <= ROCK_KIT_3D.TUFT_SPREAD + EPS)).toBe(true);
          prev = w;
        }
      }
    }
  });

  it('counts each placed copy within the refuge budget (decision 13; measured for the shipped kits, decision 33)', () => {
    const budget = { high: 4000, medium: 2400, low: 1200 };
    for (const { tier, a } of every()) {
      expect(a.triangles).toBe(a.placements.reduce((n, p) => n + (kits[a.formation][tier][p.part]?.triangles ?? 0), 0));
      expect(a.triangles).toBeLessThanOrEqual(budget[tier]);
    }
  });

  it('is deterministic: the same def, tier and scale give a deep-equal plan, whatever was assembled before', () => {
    const def = DEFS[7] as RefugeDefOf<'rock'>;
    const first = build(def, 'high', 1.9);
    for (const other of DEFS.slice(0, 5)) build(other, 'low', 2.2);
    expect(build(def, 'high', 1.9)).toEqual(first);
  });

  it('varies the wings by seed: different seeds pick different sequences or scales on the same shape', () => {
    const plans = new Set<string>();
    for (let seed = 1; seed <= 40; seed++) {
      const a = build(as('pile', 600, 30, 13, 6, 9, seed * 101), 'high', 1.9);
      plans.add(JSON.stringify(a.placements.map((p) => [p.part, p.sx.toFixed(3)])));
    }
    expect(plans.size).toBeGreaterThan(3);
  });

  it('seats the sockets on the crack floor and every wing on or into the drawn ground on a slope', () => {
    const def = as('pile', 600, 30, 13, 6, 9, 5);
    const footAt = (x: number): number => def.waterY + 0.08 * (x - 600);
    const a = build(def, 'high', 1.9, footAt);
    const core = a.placements[0] as KitPlacement;
    const floor = Math.max(footAt(def.shelter.x0), footAt(def.shelter.x0 + 2), footAt(def.shelter.x1 - 0.01));
    expect(core.matrix[13]).toBeCloseTo(floor, 9);
    for (const w of a.placements.slice(1)) {
      expect(w.y).toBeLessThanOrEqual(Math.min(footAt(w.x0), footAt(w.x1)));
      expect(w.y).toBeGreaterThanOrEqual(Math.min(footAt(w.x0), footAt(w.x1)) - ROCK_KIT_3D.SINK - ROCK_KIT_3D.WING_BURY * (w.top - w.y) - EPS);
    }
  });

  it('returns null (the caller draws the code-built stand-in) when the kit has no core with sockets or no wing reaches an end', () => {
    const def = as('pile', 600, 30, 20, 6, 9, 3);
    const { core_low: _l, core_tall: _t, ...wings } = kits.pile.high;
    expect(assembleRock(def, 'high', 1.9, wings)).toBeNull();
    const { core_tall } = kits.pile.high;
    expect(assembleRock(def, 'high', 1.9, { core_tall })).toBeNull();
    expect(assembleRock(as('knoll', 600, 30, 20, 6, 9, 3), 'high', 1.9, kits.pile.high)).toBeNull();
  });
}

describe('rockKit: the authored rock assembler on the fixture kits (M9.982 WP-0)', () => suite(KITS));
describe('rockKit: the authored rock assembler on the shipped kits (M9.982 WP-3)', () => suite(SHIPPED, { knollLowTall: true }));
