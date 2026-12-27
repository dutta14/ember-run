// @vitest-environment node
import { changedIds } from './changed-ids';

const entry = (id: string, type: string, sizeClass: string, tiers: Record<string, string>): string =>
  JSON.stringify({
    contract: 1,
    id,
    type,
    sizeClass,
    heightM: 1,
    motion: 'static',
    critical: false,
    source: { kind: 'authored', tiers },
    licence: { origin: 'authored', spdx: 'MIT', author: 'Ember Run' },
  });
const JSON_FILES = {
  // Tier files named freely: a flat file, a lod folder and a folder whose name isn't the id.
  'content/trees/oak.json': entry('oak', 'trees', 'tree', { high: 'oak_high.glb', medium: 'oak/lod1.glb', low: 'quercus/low.glb' }),
  'content/fixtures/props/test-crate.json': entry('test-crate', 'props', 'prop-small', { high: 'test-crate/high.glb', medium: 'test-crate/medium.glb', low: 'test-crate/low.glb' }),
};
const ASSETS = ['assets/trees/oak_high.glb', 'assets/trees/oak/lod1.glb', 'assets/trees/quercus/low.glb', ...['high', 'medium', 'low'].map((t) => `assets/fixtures/props/test-crate/${t}.glb`)];

describe('changed-ids (CI asset-preview filter)', () => {
  it('maps a changed .glb to its entry through source.tiers, whatever the file layout', () => {
    expect(changedIds(JSON_FILES, ASSETS, ['assets/trees/oak_high.glb']).ids).toEqual(['oak']);
    expect(changedIds(JSON_FILES, ASSETS, ['assets/trees/quercus/low.glb']).ids).toEqual(['oak']);
    expect(changedIds(JSON_FILES, ASSETS, ['assets/fixtures/props/test-crate/medium.glb']).ids).toEqual(['test-crate']);
  });

  it('maps a changed entry by its id and lists each id once, sorted', () => {
    const r = changedIds(JSON_FILES, ASSETS, ['content/trees/oak.json', 'assets/trees/oak/lod1.glb', 'content/fixtures/props/test-crate.json']);
    expect(r).toEqual({ ids: ['oak', 'test-crate'], problems: [] });
  });

  it('reports a changed .glb no entry references, so the job fails instead of previewing nothing', () => {
    expect(changedIds(JSON_FILES, [...ASSETS, 'assets/trees/elm.glb'], ['assets/trees/elm.glb'])).toEqual({
      ids: [],
      problems: ['assets/trees/elm.glb: maps to no valid content entry (run npm run assets:check)'],
    });
  });

  it('reports a changed entry that is not valid, and ignores changed files that are neither entries nor models', () => {
    const json = { ...JSON_FILES, 'content/trees/oak.json': '{ nope' };
    expect(changedIds(json, ASSETS, ['content/trees/oak.json', 'assets/.gitkeep']).problems).toEqual(['content/trees/oak.json: maps to no valid content entry (run npm run assets:check)']);
  });

  it('lists only authored entries: a changed procedural entry or audio entry previews nothing and is no problem', () => {
    const procedural = (id: string, type: string, extra: Record<string, unknown>): string =>
      JSON.stringify({ contract: 1, id, type, critical: false, ...extra, licence: { origin: 'authored', spdx: 'MIT', author: 'Ember Run' } });
    const json = {
      ...JSON_FILES,
      'content/props/log.json': procedural('log', 'props', { sizeClass: 'prop-small', heightM: 1, motion: 'static', source: { kind: 'procedural', generator: 'log', params: {} } }),
      'content/audio/sfx-banked.json': procedural('sfx-banked', 'audio', { source: { kind: 'procedural', generator: 'sfx', params: {} } }),
    };
    expect(changedIds(json, ASSETS, ['content/props/log.json', 'content/audio/sfx-banked.json'])).toEqual({ ids: [], problems: [] });
    expect(changedIds(json, ASSETS, ['content/props/log.json', 'content/trees/oak.json']).ids).toEqual(['oak']);
  });
});
