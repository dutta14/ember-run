import { WORLD } from '../../../config/rules/world';
import { firstRefugeAt, spacingPairs, terrainSpans } from './spacing';
import { editDistance, prefixKey, variety } from './variety';
import type { Token } from './definitions';

describe('refuge spacing (PM criterion 21)', () => {
  const defs = [
    { kind: 'rock', x0: 700, x1: 720 },
    { kind: 'stream', x0: 200, x1: 210 },
    { kind: 'meadow', x0: 300, x1: 330 },
    { kind: 'stream', x0: 450, x1: 470 },
  ];

  it('keeps streams and rocks up to a distance, in x order, and never a meadow', () => {
    expect(terrainSpans(defs, 700)).toEqual([[200, 210, 'stream'], [450, 470, 'stream'], [700, 720, 'rock']]);
    expect(terrainSpans(defs, 699)).toHaveLength(2);
  });

  it('measures edge to edge, stops at the furthest reach, and stages by the reference fox’s reach', () => {
    const spans = terrainSpans(defs, Infinity);
    expect(spacingPairs(spans, 800, [300, 600, null, null])).toEqual([
      { gap: 240, stage: 0, band: 0 },
      { gap: 230, stage: 1, band: 0 },
    ]);
    expect(spacingPairs(spans, 699, [300])).toEqual([{ gap: 240, stage: 0, band: 0 }]);
    expect(spacingPairs(spans, 800, [100])[1]).toEqual({ gap: 230, stage: null, band: 0 });
  });

  it('puts a pair in the 500 m band of its earlier refuge', () => {
    expect(spacingPairs([[520, 530, 'rock'], [900, 910, 'rock'], [1001, 1010, 'stream']], 2000, [])).toEqual([
      { gap: 370, stage: null, band: 1 },
      { gap: 91, stage: null, band: 1 },
    ]);
  });

  it('measures the first refuge from the fox’s start, and gives null with none', () => {
    expect(firstRefugeAt([[200, 210, 'stream']])).toBe(200 - WORLD.FOX_START_X);
    expect(firstRefugeAt([])).toBeNull();
  });
});

describe('decision variety (PM criteria 28–29)', () => {
  const seq = (s: string): Token[] => s.split(' ').filter(Boolean) as Token[];

  it('is unit-cost Levenshtein over tokens, with unequal lengths', () => {
    expect(editDistance(['a', 'b', 'c'], ['a', 'c'])).toBe(1);
    expect(editDistance([], ['a', 'b'])).toBe(2);
    expect(editDistance(['a', 'b'], ['b', 'a'])).toBe(2);
  });

  it('gives modal and distinct shares, normalised entropy and mean pairwise edit distance', () => {
    const v = variety([seq('animal ember stream'), seq('animal ember stream'), seq('ember animal stream'), seq('owlet')]);
    expect(v.n).toBe(4);
    expect(v.modal).toBe(0.5);
    expect(v.distinct).toBe(0.75);
    expect(v.entropy).toBeCloseTo(1.5 / 2);
    // Pairs: (a,a) 0, (a,b)×2 2, (a,c)×2 3, (b,c) 3 → 13 / 6.
    expect(v.edit).toBeCloseTo(13 / 6);
    expect(v.short).toBe(4);
    expect(v.tokens.animal).toBe(3);
  });

  it('ranks openings by count, then token string ascending', () => {
    const v = variety([seq('rock'), seq('animal'), seq('ember'), seq('ember')]);
    expect(v.top.map((t) => t.prefix)).toEqual(['ember', 'animal', 'rock']);
  });

  it('takes only the first six tokens as the opening but counts tokens over the whole window', () => {
    const v = variety([seq('animal animal animal animal animal animal ember'), seq('animal animal animal animal animal animal owlet')]);
    expect(v.distinct).toBe(0.5);
    expect(v.tokens.ember).toBe(1);
    expect(v.short).toBe(0);
  });

  it('shares the modal count across a tie and ranks the tied openings by token string', () => {
    const v = variety([seq('rock'), seq('ember'), seq('rock'), seq('ember'), seq('animal')]);
    expect(v.modal).toBe(2 / 5);
    expect(v.top).toEqual([{ prefix: 'ember', count: 2 }, { prefix: 'rock', count: 2 }, { prefix: 'animal', count: 1 }]);
  });

  it('gives entropy 1 and every share distinct when no two seeds open alike', () => {
    const v = variety([seq('rock'), seq('ember'), seq('animal'), seq('owlet')]);
    expect(v).toMatchObject({ modal: 0.25, distinct: 1, entropy: 1, edit: 1 });
  });

  it('counts seeds with no arrival as one empty opening, six edits from a full one', () => {
    const full = seq('rock rock rock rock rock rock');
    const v = variety([[], [], full]);
    expect(v).toMatchObject({ short: 2, modal: 2 / 3, top: [{ prefix: '', count: 2 }, { prefix: prefixKey(full), count: 1 }] });
    expect(v.edit).toBeCloseTo((0 + 6 + 6) / 3);
  });

  it('keeps only the top five openings', () => {
    const v = variety(['rock', 'ember', 'animal', 'owlet', 'stream', 'rock', 'ember'].map(seq));
    expect(v.top.map((t) => t.prefix)).toEqual(['ember', 'rock', 'animal', 'owlet', 'stream']);
    expect(variety(['rock', 'ember', 'animal', 'owlet', 'stream', 'rock+worth'].map(seq)).top).toHaveLength(5);
  });

  it('gives entropy 0 and no edit distance for one seed, and nothing for none', () => {
    expect(variety([seq('animal')])).toMatchObject({ n: 1, modal: 1, distinct: 1, entropy: 0, edit: null });
    expect(variety([])).toMatchObject({ n: 0, modal: null, distinct: null, entropy: null, edit: null });
  });
});
