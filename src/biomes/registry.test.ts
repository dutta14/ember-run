import { describe, expect, it } from 'vitest';
import { BIOME_GAMEPLAY, mixGameplay, type BiomeGameplay } from './gameplay';
import { PINE_CONTENT } from './pine/content';
import { PINE_FIRE } from './pine/fire';
import { PINE_GAMEPLAY } from './pine/gameplay';
import { PINE_PRESENTATION } from './pine/presentation';
import { BIOME_PRESENTATION, COLOURS, mixPresentation, mixRgbLinear, SCALARS, type BiomePresentation } from './presentation';
import { loadVisualManifest } from '../content/visualManifest';
import { BiomeSampler } from './sampler';
import { PINE_ONLY } from './schedule';
import { TEST_GAMEPLAY, TEST_PRESENTATION, TEST_SCHEDULE } from './testBiome.fixture';

/** M7 P5 (architecture §6): the registries' key sets (a), mixer completeness (b), exactness at t = 0 (c) and rounding (d). */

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

describe('registries (P5a)', () => {
  it('have the same key set, pine only in production', () => {
    expect(Object.keys(BIOME_PRESENTATION)).toEqual(Object.keys(BIOME_GAMEPLAY));
    expect(BIOME_PRESENTATION.pine).toBe(PINE_PRESENTATION);
  });
});

describe('presentation registry', () => {
  it('gives pine exactly the per-biome presentation groups', () => {
    expect(Object.keys(PINE_PRESENTATION).sort()).toEqual(['ATMOS', 'FOG', 'GROUND', 'HAZE', 'LIGHT', 'SKY', 'ambience', 'vegetation']);
    expect(PINE_PRESENTATION.ambience).toEqual({ windDb: -40, windHz: 320 });
  });

  it('names its trees, props and scenery pieces by production content id, each of its own type (M9 criterion 17)', () => {
    const { entries } = loadVisualManifest(false);
    const { trees, props, scenery } = PINE_CONTENT;
    const typeOf = (id: string): string | undefined => entries.find((e) => e.id === id)?.type;
    expect([...trees, ...props, ...scenery].map(typeOf)).toEqual([...trees.map(() => 'trees'), ...props.map(() => 'props'), ...scenery.map(() => 'scenery')]);
  });

  it('samples the pine registry object itself everywhere on the production schedule', () => {
    const s = new BiomeSampler(PINE_ONLY, BIOME_PRESENTATION, mixPresentation);
    for (const x of [-60, 0, 1500, 1620, 3000, 1e7]) expect(s.at(x)).toBe(PINE_PRESENTATION);
  });
});

describe('presentation leaf classification', () => {
  type Governed = { path: string; key: string; value: number; mixedAsScalar: boolean };

  /** Every mixed numeric leaf with its nearest ancestor key and the kind `mixNode` gives it (vegetation is never mixed). */
  function governed(p: BiomePresentation): Governed[] {
    const out: Governed[] = [];
    const walk = (v: unknown, path: string, key: string, scalar: boolean): void => {
      if (typeof v === 'number') out.push({ path, key, value: v, mixedAsScalar: scalar });
      else if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${path}.${i}`, key, scalar));
      else if (v !== null && typeof v === 'object') {
        for (const [k, x] of Object.entries(v)) walk(x, path ? `${path}.${k}` : k, k, scalar || SCALARS.has(k));
      }
    };
    for (const [k, x] of Object.entries(p)) if (k !== 'vegetation') walk(x, k, k, false);
    return out;
  }

  const entries: [string, BiomePresentation][] = [...Object.entries(BIOME_PRESENTATION), ['test fixture', TEST_PRESENTATION]];

  it.each(entries)(
    "every presentation number is classified as a colour or a scalar, so a new field can't be mixed as the wrong kind (%s)",
    (_, p) => {
      const leaves = governed(p);
      expect(leaves.length).toBeGreaterThan(0);
      for (const { path, key, value, mixedAsScalar } of leaves) {
        expect(Number(COLOURS.has(key)) + Number(SCALARS.has(key)), `${path}: key '${key}' must be in exactly one of COLOURS or SCALARS`).toBe(1);
        expect(mixedAsScalar, `${path}: mixNode must mix '${key}' as its declared kind`).toBe(SCALARS.has(key));
        if (COLOURS.has(key)) {
          expect(Number.isInteger(value) && value >= 0 && value <= 0xffffff, `${path}: colour ${value} must be 0xRRGGBB`).toBe(true);
        }
      }
    },
  );
});

describe('mixRgbLinear', () => {
  it('mixes in linear light and rounds to 8-bit sRGB', () => {
    expect(mixRgbLinear(0x000000, 0xffffff, 0.5)).toBe(0xbcbcbc);
  });

  it('returns the inputs exactly at t = 0 and t = 1', () => {
    expect(mixRgbLinear(0x6f9cc8, 0x123456, 0)).toBe(0x6f9cc8);
    expect(mixRgbLinear(0x6f9cc8, 0x123456, 1)).toBe(0x123456);
  });

  it('keeps each channel between its ends', () => {
    const c = mixRgbLinear(0x204060, 0xa0c0e0, 0.3);
    for (const sh of [16, 8, 0]) {
      const v = (c >> sh) & 255;
      expect(v).toBeGreaterThan((0x204060 >> sh) & 255);
      expect(v).toBeLessThan((0xa0c0e0 >> sh) & 255);
    }
  });
});

describe('mixPresentation', () => {
  /** Colours (> 255) flip their channels' high bits, so every channel moves; small scalars scale. */
  const other = ((): BiomePresentation => {
    const walk = (v: unknown): unknown => {
      if (typeof v === 'number') return Number.isInteger(v) && v > 255 ? v ^ 0x808080 : v * 2 + 10;
      if (Array.isArray(v)) return v.map(walk);
      if (v !== null && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]));
      return v;
    };
    return walk(PINE_PRESENTATION) as BiomePresentation;
  })();
  /** Picked per tree, never mixed (§5.1 rule 3). */
  const PICKED = ['vegetation'];
  const mixedP = (t: number): BiomePresentation => {
    const out = structuredClone(PINE_PRESENTATION) as BiomePresentation;
    mixPresentation(PINE_PRESENTATION, other, t, out);
    return out;
  };

  it('mixes every leaf except the picked group', () => {
    const before = new Map(leaves(PINE_PRESENTATION));
    const got = leaves(mixedP(0.5));
    expect(got.length).toBe(before.size);
    for (const [path, v] of got) {
      if (PICKED.includes(path.split('.')[0] ?? '')) expect(v, path).toBe(before.get(path));
      else expect(v, path).not.toBe(before.get(path));
    }
  });

  it('mixes colours in linear light and scalars linearly', () => {
    const b = new Map(leaves(other));
    const a = new Map(leaves(PINE_PRESENTATION));
    for (const [path, v] of leaves(mixedP(0.3))) {
      if (path.startsWith('vegetation.')) continue;
      const av = a.get(path) ?? NaN;
      const bv = b.get(path) ?? NaN;
      // Colours are the integers above one byte; the wind bed's centre (320 Hz) is the one scalar that looks like one.
      const colour = Number.isInteger(av) && av > 255 && path !== 'ambience.windHz';
      expect(v, path).toBe(colour ? mixRgbLinear(av, bv, 0.3) : av * 0.7 + bv * 0.3);
    }
  });

  it('copies vegetation from side a', () => {
    expect(mixedP(0.5).vegetation).toBe(PINE_PRESENTATION.vegetation);
  });

  it('returns side a leaf by leaf at t = 0', () => {
    const want = leaves(PINE_PRESENTATION);
    const got = leaves(mixedP(0));
    expect(got.length).toBe(want.length);
    got.forEach(([path, v], i) => expect(Object.is(v, want[i]?.[1]), path).toBe(true));
  });

  it('reuses one scratch through a sampler transition, never a registry entry', () => {
    const s = new BiomeSampler({ cycle: ['p', 'q'], lengthM: 1000, transitionM: 240 }, { p: PINE_PRESENTATION, q: other }, mixPresentation);
    const first = s.at(1060);
    expect(s.at(1180)).toBe(first);
    expect(first).not.toBe(PINE_PRESENTATION);
    expect(first).not.toBe(other);
    expect(first.ATMOS.parallax).toHaveLength(4);
    expect(leaves(first).length).toBe(leaves(PINE_PRESENTATION).length);
  });
});

describe('sampler history independence (a renderer rebuild mid-transition)', () => {
  const XS = [500, 800, 801, 920, 1039.5, 1040, 1300, 1600, 1720, 1840];
  const snap = (v: unknown): Leaf[] => leaves(v);

  it('gives the same presentation at every x whatever was sampled before, forwards or backwards', () => {
    const rows = { ...BIOME_PRESENTATION, test: TEST_PRESENTATION };
    const fresh = (x: number): Leaf[] => snap(new BiomeSampler(TEST_SCHEDULE, rows, mixPresentation).at(x));
    const used = new BiomeSampler(TEST_SCHEDULE, rows, mixPresentation);
    for (const x of [...XS, ...[...XS].reverse()]) expect(snap(used.at(x)), `x ${x}`).toEqual(fresh(x));
  });

  it('gives the same gameplay at every x whatever was sampled before, forwards or backwards', () => {
    const rows = { ...BIOME_GAMEPLAY, test: TEST_GAMEPLAY };
    const fresh = (x: number): Leaf[] => snap(new BiomeSampler(TEST_SCHEDULE, rows, mixGameplay).at(x));
    const used = new BiomeSampler(TEST_SCHEDULE, rows, mixGameplay);
    for (const x of [...XS, ...[...XS].reverse()]) expect(snap(used.at(x)), `x ${x}`).toEqual(fresh(x));
  });

  it('never writes into a registry row while mixing', () => {
    const before = [snap(PINE_PRESENTATION), snap(TEST_PRESENTATION), snap(PINE_GAMEPLAY), snap(TEST_GAMEPLAY)];
    const p = new BiomeSampler(TEST_SCHEDULE, { ...BIOME_PRESENTATION, test: TEST_PRESENTATION }, mixPresentation);
    const g = new BiomeSampler(TEST_SCHEDULE, { ...BIOME_GAMEPLAY, test: TEST_GAMEPLAY }, mixGameplay);
    for (const x of XS) {
      p.at(x);
      g.at(x);
    }
    expect([snap(PINE_PRESENTATION), snap(TEST_PRESENTATION), snap(PINE_GAMEPLAY), snap(TEST_GAMEPLAY)]).toEqual(before);
  });
});
