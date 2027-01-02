import { describe, expect, it } from 'vitest';
import { REFUGE_KINDS } from '../../config/rules/animals';
import { ROCK_OUTCROP_3D } from '../../config/look/three/refuges';
import { rockColumnHash } from '../../sim/refugeTerrain';
import type { Species } from '../../sim/species';
import type { RefugeDefOf } from '../../sim/terrain';
import { World } from '../../sim/world';
import { crackRise, mouthHeight, planRockSlots, rockApronAt, rockFormation, type RockSlot } from './rockShelter';

const R = REFUGE_KINDS.rock;

function rock(id: number, height = 6): RefugeDefOf<'rock'> {
  return { kind: 'rock', id, x0: 700, x1: 726, bedY: 3, waterY: 3, shelter: { x0: 710, x1: 714 }, mass: { height, depth: 8, seed: 1 } };
}

describe('M9.98 rock shelter layout', () => {
  it('draws a column bare exactly when the sim’s own column hash is below BARE_DRAW_BELOW, outside a 4th low column', () => {
    for (const id of [3, 11, 42]) {
      const d = rock(id);
      let run = 0;
      for (let col = d.x0 - R.APRON_M; col < d.x1 + R.APRON_M; col++) {
        const low = rockColumnHash(d.id, col) < R.BARE_DRAW_BELOW;
        const cell = rockApronAt(d, col);
        if (!low) expect(cell, `col ${col}`).toBe('vegetated');
        else expect(cell, `col ${col}`).toBe(run % 4 === 3 ? 'sparse' : 'bare');
        run = low ? run + 1 : 0;
      }
    }
  });

  it('never draws more than 3 bare columns in a row, and draws nothing outside the apron', () => {
    for (let id = 1; id <= 60; id++) {
      const d = rock(id);
      let run = 0;
      for (let col = d.x0 - R.APRON_M; col < d.x1 + R.APRON_M; col++) {
        run = rockApronAt(d, col) === 'bare' ? run + 1 : 0;
        expect(run).toBeLessThanOrEqual(3);
      }
      expect(rockApronAt(d, d.x0 - R.APRON_M - 1)).toBe('none');
      expect(rockApronAt(d, d.x1 + R.APRON_M)).toBe('none');
    }
  });

  it('draws the mouth 1.9–2.5 m tall, at 0.3 of the mass where that fits', () => {
    expect(mouthHeight(rock(1, 4))).toBeCloseTo(1.9);
    expect(mouthHeight(rock(1, 7))).toBeCloseTo(2.1);
    expect(mouthHeight(rock(1, 8.5))).toBeCloseTo(2.5);
  });

  it('steps the crack floor up at ledges B and C', () => {
    const O = ROCK_OUTCROP_3D;
    expect(crackRise(O.LEDGE_B_AT - 0.2)).toBe(0);
    expect(crackRise(O.LEDGE_B_AT + 0.2)).toBe(O.LEDGE_B_Y);
    expect(crackRise(O.LEDGE_C_AT + 0.2)).toBe(O.LEDGE_C_Y);
  });

  const family: Species[] = ['rabbit', 'rabbit', 'deer', 'owlet', 'rabbit', 'deer', 'rabbit', 'rabbit', 'rabbit', 'owlet', 'owlet', 'deer', 'rabbit', 'rabbit', 'rabbit', 'rabbit'];

  it('keeps every slot inside the mouth and behind the face, for any family and actor scale', () => {
    const d = rock(5);
    const out: RockSlot[] = [];
    for (const scale of [1, 1.25, 1.45]) {
      for (let n = 1; n <= family.length; n++) {
        planRockSlots(d, family.slice(0, n), out, scale);
        for (let i = 0; i < n; i++) {
          const s = out[i] as RockSlot;
          expect(s.x).toBeGreaterThanOrEqual(d.shelter.x0 + 0.3 - 1e-9);
          expect(s.x).toBeLessThanOrEqual(d.shelter.x1 - 0.3 + 1e-9);
          expect(s.z).toBeLessThan(ROCK_OUTCROP_3D.FACE_Z);
          expect(s.z).toBeGreaterThan(ROCK_OUTCROP_3D.FACE_Z - ROCK_OUTCROP_3D.CRACK_DEPTH);
        }
      }
    }
  });

  it('seats rabbits in front, deer behind them and owlets on the side ledges', () => {
    const out: RockSlot[] = [];
    planRockSlots(rock(5), ['rabbit', 'deer', 'owlet', 'rabbit', 'owlet'], out);
    expect(out.slice(0, 5).map((s) => s.row)).toEqual([0, 1, 3, 0, 3]);
  });

  it('keeps an animal’s row and slot when a later one arrives', () => {
    const d = rock(5);
    const a: RockSlot[] = [];
    const b: RockSlot[] = [];
    planRockSlots(d, family.slice(0, 6), a);
    planRockSlots(d, family.slice(0, 7), b);
    for (let i = 0; i < 6; i++) expect(b[i]?.row).toBe(a[i]?.row);
  });

  it('places no two animals of one row at the same x', () => {
    const out: RockSlot[] = [];
    planRockSlots(rock(5), family, out);
    for (let row = 0; row < 3; row++) {
      const xs = out.slice(0, family.length).filter((s) => s.row === row).map((s) => s.x.toFixed(3));
      expect(new Set(xs).size).toBe(xs.length);
    }
  });
});

/** Every rock the sim plans in the first 2.5 km of `seed`'s run. */
function plannedRocks(seed: number): RefugeDefOf<'rock'>[] {
  const w = new World({ seed });
  w.terrain.ensure(2500);
  return w.terrain.refuges.filter((d): d is RefugeDefOf<'rock'> => d.kind === 'rock');
}

/** `src/sim/` source text, tests excluded. */
const SIM_SOURCES = Object.entries(import.meta.glob<string>('../../sim/**/*.ts', { query: '?raw', import: 'default', eager: true })).filter(
  ([f]) => !/\.test\.ts$/.test(f),
);

describe('rockFormation over the sim’s own rocks (M9.98 decision 57, QA 2026-12-30)', () => {
  it('draws about half the rocks the sim actually plans as piles and half as knolls', () => {
    const forms = Array.from({ length: 120 }, (_, i) => plannedRocks(i + 1)).flat().map(rockFormation);
    const piles = forms.filter((f) => f === 'pile').length;
    expect(forms.length).toBeGreaterThan(150);
    expect(piles / forms.length).toBeGreaterThan(0.35);
    expect(piles / forms.length).toBeLessThan(0.65);
  });

  it('M9.982 QA (pm 16): uses both formations over seeds 1–50 to 6 km, each within 40–60 %', () => {
    const forms = Array.from({ length: 50 }, (_, i) => {
      const w = new World({ seed: i + 1 });
      w.terrain.ensure(6000);
      return w.terrain.refuges.filter((d): d is RefugeDefOf<'rock'> => d.kind === 'rock');
    })
      .flat()
      .map(rockFormation);
    const share = forms.filter((f) => f === 'pile').length / forms.length;
    expect(share).toBeGreaterThanOrEqual(0.4);
    expect(share).toBeLessThanOrEqual(0.6);
  });

  it('gives the same rock the same formation in a fresh world with the same seed', () => {
    for (const seed of [3, 6, 7, 11, 42]) expect(plannedRocks(seed).map(rockFormation)).toEqual(plannedRocks(seed).map(rockFormation));
  });

  // M13.5's stream gaps (decision 42) moved seed 6's rock from 730 m and turned seeds 7 and 11 to knolls: the piles
  // are now seeds 2 and 12, the two lowest that open on one (decision 31).
  it('keeps the debug fixtures: seed 6 opens on a knoll at 674 m, seeds 2 and 12 on a pile', () => {
    const first = (seed: number) => plannedRocks(seed)[0] as RefugeDefOf<'rock'>;
    expect([first(6).x0, rockFormation(first(6))]).toEqual([674, 'knoll']);
    expect(rockFormation(first(2))).toBe('pile');
    expect(rockFormation(first(12))).toBe('pile');
  });

  it('picks from the mass seed only, so the sim’s span, mouth and mass size never change the drawn formation', () => {
    const d = plannedRocks(6)[0] as RefugeDefOf<'rock'>;
    const moved = { ...d, x0: d.x0 + 40, x1: d.x1 + 40, shelter: { x0: d.shelter.x0 + 40, x1: d.shelter.x1 + 40 }, mass: { ...d.mass, height: 8, depth: 12 } };
    expect(rockFormation(moved)).toBe(rockFormation(d));
  });

  it('stays render-only: no sim file imports render code or three, or names the formation', () => {
    expect(SIM_SOURCES.length).toBeGreaterThan(10);
    for (const [file, src] of SIM_SOURCES) {
      expect(src, file).not.toMatch(/from\s+['"][^'"]*\/render\//);
      expect(src, file).not.toMatch(/from\s+['"]three['"]/);
      expect(src, file).not.toMatch(/rockFormation|RockFormation/);
    }
  });
});
