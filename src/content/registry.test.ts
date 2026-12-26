import { parseManifest } from './manifest';
import { ContentRegistry } from './registry';
import { validateEntry } from './schema';

const entry = (id: string, type: string, sizeClass: string): Record<string, unknown> => ({
  contract: 1,
  id,
  type,
  sizeClass,
  heightM: 1,
  motion: 'static',
  critical: false,
  source: { kind: 'procedural', generator: 'fox', params: {} },
  licence: { origin: 'authored', spdx: 'MIT', author: 'Ember Run' },
});
const registry = new ContentRegistry(
  parseManifest(
    {
      '/content/props/stump.json': entry('stump', 'props', 'prop-small'),
      '/content/props/boulder.json': entry('boulder', 'props', 'prop-small'),
      '/content/trees/pine.json': entry('pine', 'trees', 'tree'),
      '/content/trees/broken.json': { ...entry('broken', 'trees', 'tree'), fuel: 3 },
    },
    {},
    validateEntry,
  ),
);

describe('ContentRegistry', () => {
  it('returns an entry by id and undefined for an unknown id', () => {
    expect(registry.get('pine')?.type).toBe('trees');
    expect(registry.get('nope')).toBeUndefined();
  });

  it('lists ids of one type, sorted', () => {
    expect(registry.ids('props')).toEqual(['boulder', 'stump']);
    expect(registry.ids('audio')).toEqual([]);
  });

  it('carries the manifest problems and leaves the invalid entry out', () => {
    expect(registry.get('broken')).toBeUndefined();
    expect(registry.errors).toHaveLength(1);
  });

  it('has no file URL for a procedural entry', () => {
    expect(registry.url('pine', 'high')).toBeUndefined();
  });
});
