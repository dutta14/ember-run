import { describe, expect, it } from 'vitest';
import { BIOME_GAMEPLAY, mixGameplay, type BiomeGameplay } from './gameplay';
import { PINE_FIRE } from './pine/fire';
import { PINE_GAMEPLAY } from './pine/gameplay';
import { BiomeSampler } from './sampler';
import { PINE_ONLY } from './schedule';

/**
 * M7 P5 (architecture §6), gameplay half. The presentation half and the registry key-set check (P5a) join when
 * `presentation.ts` lands (WP-E).
 */

type Leaf = readonly [path: string, value: number];

/** Every numeric leaf under `o`, arrays included, as dotted paths. */
function leaves(o: unknown, path = ''): Leaf[] {
  if (typeof o === 'number') return [[path, o]];
  if (o === null || typeof o !== 'object') return [];
  return Object.entries(o).flatMap(([k, v]) => leaves(v, path ? `${path}.${k}` : k));
}

/** A copy of `o` with every numeric leaf changed. */
function bump<T>(o: T): T {
  const walk = (v: unknown): unknown => {
    if (typeof v === 'number') return v * 2 + 10;
    if (Array.isArray(v)) return v.map(walk);
    if (v !== null && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]));
    return v;
  };
  return walk(o) as T;
}

/** Groups `mixGameplay` copies from side a by design (heights blend instead; fire tables are never mixed). */
const NOT_MIXED = ['shape', 'fire'];
const INT_BOUNDED = /(_GAP_|STREAM_W_)/;

const mixed = (a: BiomeGameplay, b: BiomeGameplay, t: number): BiomeGameplay => {
  const out = structuredClone(a);
  mixGameplay(a, b, t, out);
  return out;
};

describe('gameplay registry', () => {
  it('holds only pine in production', () => {
    expect(Object.keys(BIOME_GAMEPLAY)).toEqual(['pine']);
    expect(BIOME_GAMEPLAY.pine).toBe(PINE_GAMEPLAY);
  });

  it("uses PINE_FIRE as pine's fire table", () => {
    expect(BIOME_GAMEPLAY.pine?.fire).toBe(PINE_FIRE);
  });

  it('gives pine exactly the per-biome gameplay groups', () => {
    expect(Object.keys(PINE_GAMEPLAY).sort()).toEqual(['fire', 'fuel', 'moisture', 'refuges', 'shape', 'wildlife', 'wind']);
    expect(PINE_GAMEPLAY.wind.MULT).toBe(1);
  });

  it('samples the pine registry object itself everywhere on the production schedule', () => {
    const s = new BiomeSampler(PINE_ONLY, BIOME_GAMEPLAY, mixGameplay);
    for (const x of [-60, 0, 1500, 1620, 3000, 1e7]) expect(s.at(x)).toBe(PINE_GAMEPLAY);
  });
});

describe('mixGameplay', () => {
  const other = bump(PINE_GAMEPLAY);

  it('mixes every leaf except the declared copied-from-a groups', () => {
    const before = new Map(leaves(PINE_GAMEPLAY));
    for (const [path, v] of leaves(mixed(PINE_GAMEPLAY, other, 0.5))) {
      const group = path.split('.')[0] ?? '';
      if (NOT_MIXED.includes(group)) expect(v, path).toBe(before.get(path));
      else expect(v, path).not.toBe(before.get(path));
    }
  });

  it('copies the copied-from-a groups from side a', () => {
    const out = mixed(PINE_GAMEPLAY, other, 0.5);
    expect(out.fire).toBe(PINE_GAMEPLAY.fire);
    expect(out.shape).toEqual(PINE_GAMEPLAY.shape);
  });

  it('returns side a leaf by leaf at t = 0', () => {
    const want = leaves(PINE_GAMEPLAY);
    const got = leaves(mixed(PINE_GAMEPLAY, other, 0));
    expect(got.length).toBe(want.length);
    got.forEach(([path, v], i) => expect(Object.is(v, want[i]?.[1]), path).toBe(true));
  });

  it('keeps integer-bounded keys whole at t = 0.37', () => {
    const ints = leaves(mixed(PINE_GAMEPLAY, other, 0.37)).filter(([path]) => INT_BOUNDED.test(path));
    expect(ints.length).toBe(10);
    for (const [path, v] of ints) expect(Number.isInteger(v), path).toBe(true);
  });

  it('keeps the scratch tuple lengths through a sampler transition', () => {
    const s = new BiomeSampler({ cycle: ['p', 'q'], lengthM: 1000, transitionM: 240 }, { p: PINE_GAMEPLAY, q: other }, mixGameplay);
    const g = s.at(1100);
    expect(g).not.toBe(PINE_GAMEPLAY);
    expect(g.fire.BURN_RATE).toHaveLength(PINE_FIRE.BURN_RATE.length);
    expect(leaves(g).length).toBe(leaves(PINE_GAMEPLAY).length);
  });
});
