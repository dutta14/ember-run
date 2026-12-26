import { loadManifest, parseManifest } from './manifest';
import { validateEntry } from './schema';

const crate = (id = 'test-crate'): Record<string, unknown> => ({
  contract: 1,
  id,
  type: 'props',
  sizeClass: 'prop-small',
  heightM: 0.5,
  motion: 'static',
  critical: false,
  source: { kind: 'authored', tiers: { high: `${id}/high.glb`, medium: `${id}/medium.glb`, low: `${id}/low.glb` } },
  licence: { origin: 'authored', spdx: 'MIT', author: 'Ember Run' },
});
const GLBS = {
  '/assets/fixtures/props/test-crate/high.glb': '/x/high.glb',
  '/assets/fixtures/props/test-crate/medium.glb': '/x/medium.glb',
  '/assets/fixtures/props/test-crate/low.glb': '/x/low.glb',
};

describe('manifest', () => {
  it('ships the procedural, critical visual entries: skinned species (quadruped fox, rabbit, deer; bird owls), static trees, props, rock and scenery (M9 WP-2, WP-3)', () => {
    const m = loadManifest(false);
    expect(m.errors).toEqual([]);
    const ids = m.entries.map((e) => e.id).sort();
    expect(ids).toEqual(['aspen', 'boulder', 'deer', 'fir', 'fox', 'log', 'owlet', 'parent-owl', 'pine', 'rabbit', 'refuge-rock', 'shrub', 'stump', 'trunk', 'tuft']);
    for (const e of m.entries) {
      expect(e, e.id).toMatchObject({ critical: true, source: { kind: 'procedural', generator: e.id }, licence: { origin: 'authored' } });
      if (e.type !== 'species') expect(e.motion, e.id).toBe('static');
      else expect(e, e.id).toMatchObject({ motion: 'skinned', skeleton: e.id === 'owlet' || e.id === 'parent-owl' ? 'bird' : 'quadruped' });
    }
  });

  it('resolves an authored fixture entry to its emitted file URLs under assets/fixtures/', () => {
    const m = parseManifest({ '/content/fixtures/props/test-crate.json': crate() }, GLBS, validateEntry);
    expect(m.errors).toEqual([]);
    expect(m.urls.get('test-crate/low')).toBe('/x/low.glb');
  });

  it('drops an invalid entry with its problem lines instead of throwing', () => {
    const m = parseManifest({ '/content/props/bad.json': { ...crate('bad'), speed: 9 }, '/content/species/fox.json': loadManifest(false).entries.find((e) => e.id === 'fox') }, {}, validateEntry);
    expect(m.entries.map((e) => e.id)).toEqual(['fox']);
    expect(m.errors).toEqual(['content/props/bad.json: unknown key "speed" (manifests are closed; gameplay values belong in rules tables)']);
  });

  it('drops an authored entry whose tier file was not emitted, one line per missing tier', () => {
    const { '/assets/fixtures/props/test-crate/low.glb': _low, ...rest } = GLBS;
    const m = parseManifest({ '/content/fixtures/props/test-crate.json': crate() }, rest, validateEntry);
    expect(m.entries).toEqual([]);
    expect(m.errors).toEqual(['content/fixtures/props/test-crate.json: Low tier file assets/fixtures/props/test-crate/low.glb not found']);
  });

  it('keeps the first of two entries with the same id', () => {
    const files = { '/content/fixtures/props/test-crate.json': crate(), '/content/props/test-crate.json': crate() };
    const m = parseManifest(files, { ...GLBS, '/assets/props/test-crate/high.glb': 'h', '/assets/props/test-crate/medium.glb': 'm', '/assets/props/test-crate/low.glb': 'l' }, validateEntry);
    expect(m.entries).toHaveLength(1);
    expect(m.errors).toEqual(['content/props/test-crate.json: id "test-crate" is already used by content/fixtures/props/test-crate.json']);
  });
});
