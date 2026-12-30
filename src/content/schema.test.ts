import { validateEntry } from './schema';

const P = 'content/fixtures/species/test-quadruped.json';
const QUADRUPED = {
  contract: 1,
  id: 'test-quadruped',
  type: 'species',
  sizeClass: 'small-animal',
  heightM: 0.45,
  motion: 'skinned',
  skeleton: 'quadruped',
  sockets: ['socket_mouth', 'socket_back', 'socket_head'],
  critical: false,
  source: { kind: 'authored', tiers: { high: 'test-quadruped/high.glb', medium: 'test-quadruped/medium.glb', low: 'test-quadruped/low.glb' } },
  licence: { origin: 'authored', spdx: 'MIT', author: 'Ember Run (scripts/assets/make-fixtures.ts)' },
};
const FOX = {
  contract: 1,
  id: 'fox',
  type: 'species',
  sizeClass: 'small-animal',
  heightM: 0.77,
  motion: 'skinned',
  skeleton: 'quadruped',
  critical: true,
  source: { kind: 'procedural', generator: 'fox', params: {} },
  licence: { origin: 'authored', spdx: 'MIT', author: 'Ember Run' },
};
const with_ = (base: object, patch: Record<string, unknown>): Record<string, unknown> => ({ ...base, ...patch });
const without = (base: object, key: string): Record<string, unknown> => Object.fromEntries(Object.entries(base).filter(([k]) => k !== key));
const GENERATED = { origin: 'generated', spdx: 'CC0-1.0', author: 'Ember Run', tool: 'gen', plan: 'docs/plan.md', inputs: [{ url: 'https://example.org/a', licence: 'CC0-1.0', author: 'A' }] };

describe('validateEntry: valid entries', () => {
  it('accepts the architecture §4 authored example', () => {
    expect(validateEntry(QUADRUPED, P)).toEqual([]);
  });

  it('accepts a procedural entry and leaves source.params open for its generator', () => {
    expect(validateEntry(with_(FOX, { source: { kind: 'procedural', generator: 'fox', params: { anything: { deep: 1 } } } }), 'content/species/fox.json')).toEqual([]);
  });

  it('accepts a generated licence that names its tool, plan and inputs', () => {
    expect(validateEntry(with_(FOX, { licence: GENERATED }), 'content/species/fox.json')).toEqual([]);
  });

  it('accepts a procedural audio entry without size class, height or motion', () => {
    const audio = { contract: 1, id: 'sfx-jump', type: 'audio', critical: false, source: { kind: 'procedural', generator: 'sfx', params: {} }, licence: FOX.licence };
    expect(validateEntry(audio, 'content/audio/sfx-jump.json')).toEqual([]);
  });
});

describe('validateEntry: closed schema', () => {
  it.each(['speed', 'hitbox', 'fuel'])('rejects the gameplay key "%s" at the top level', (key) => {
    expect(validateEntry(with_(QUADRUPED, { [key]: 1 }), P)).toEqual([`${P}: unknown key "${key}" (manifests are closed; gameplay values belong in rules tables)`]);
  });

  it('rejects an unknown key inside licence', () => {
    expect(validateEntry(with_(QUADRUPED, { licence: { ...QUADRUPED.licence, url: 'x' } }), P)).toEqual([
      `${P}: unknown key "licence.url" (manifests are closed; gameplay values belong in rules tables)`,
    ]);
  });

  it('rejects an unknown key inside source.tiers', () => {
    expect(validateEntry(with_(QUADRUPED, { source: { kind: 'authored', tiers: { ...QUADRUPED.source.tiers, ultra: 'u.glb' } } }), P)).toEqual([
      `${P}: unknown key "source.tiers.ultra" (manifests are closed; gameplay values belong in rules tables)`,
    ]);
  });

  it('reports a missing licence', () => {
    expect(validateEntry(without(QUADRUPED, 'licence'), P)).toEqual([`${P}: missing required key "licence"`]);
  });

  it.each([null, [], 'fox', 3])('returns one problem for a non-object (%j) and never throws', (json) => {
    expect(validateEntry(json, P)).toEqual([`${P}: must be a JSON object`]);
  });
});

describe('validateEntry: safe ids', () => {
  it('rejects an id outside [a-z0-9_-], which the CI asset plan would refuse', () => {
    const audio = { contract: 1, id: 'sfx-uiClick', type: 'audio', critical: false, source: { kind: 'procedural', generator: 'sfx', params: {} }, licence: FOX.licence };
    expect(validateEntry(audio, 'content/audio/sfx-uiClick.json')).toEqual(['content/audio/sfx-uiClick.json: id "sfx-uiClick" is not [a-z0-9_-]']);
  });
});

describe('validateEntry: conditional keys', () => {
  it('requires a skeleton for skinned motion', () => {
    expect(validateEntry(without(QUADRUPED, 'skeleton'), P)).toEqual([`${P}: missing required key "skeleton"`]);
  });

  it('requires a non-empty clips list for clips motion', () => {
    expect(validateEntry(with_(QUADRUPED, { motion: 'clips' }), P)).toEqual([`${P}: missing required key "clips"`]);
    expect(validateEntry(with_(QUADRUPED, { motion: 'clips', clips: [] }), P)).toEqual([`${P}: "clips" must be a non-empty list of clip names (got [])`]);
  });

  it('requires all three tiers for an authored source, one line per missing tier', () => {
    const tiers = { high: 'a/high.glb' };
    expect(validateEntry(with_(QUADRUPED, { source: { kind: 'authored', tiers } }), P)).toEqual([
      `${P}: missing required key "source.tiers.medium"`,
      `${P}: missing required key "source.tiers.low"`,
    ]);
  });

  it('rejects a tier path that leaves the asset folder', () => {
    const tiers = { ...QUADRUPED.source.tiers, low: '../props/x.glb' };
    expect(validateEntry(with_(QUADRUPED, { source: { kind: 'authored', tiers } }), P)).toEqual([
      `${P}: "source.tiers.low" must be a relative path to a .glb (got "../props/x.glb")`,
    ]);
  });

  it('requires a known generator and an object params for a procedural source', () => {
    const path = 'content/species/fox.json';
    expect(validateEntry(with_(FOX, { source: { kind: 'procedural' } }), path)).toEqual([
      `${path}: missing required key "source.generator"`,
      `${path}: missing required key "source.params"`,
    ]);
    expect(validateEntry(with_(FOX, { source: { kind: 'procedural', generator: 'wolf', params: [] } }), path)).toEqual([
      `${path}: "source.generator" must be one of fox, rabbit, deer, owlet, parent-owl, pine, fir, aspen, boulder, log, stump, refuge-rock, shrub, tuft, trunk (got "wolf")`,
      `${path}: "source.params" must be an object (got [])`,
    ]);
  });

  it('takes the sfx generator for audio only, and only the sfx generator for audio (contract v1.1)', () => {
    expect(validateEntry(with_(FOX, { source: { kind: 'procedural', generator: 'sfx', params: {} } }), 'content/species/fox.json')).toEqual([
      'content/species/fox.json: "source.generator" must be one of fox, rabbit, deer, owlet, parent-owl, pine, fir, aspen, boulder, log, stump, refuge-rock, shrub, tuft, trunk (got "sfx")',
    ]);
    const audio = { contract: 1, id: 'sfx-jump', type: 'audio', critical: false, source: FOX.source, licence: FOX.licence };
    expect(validateEntry(audio, 'content/audio/sfx-jump.json')).toEqual(['content/audio/sfx-jump.json: "source.generator" must be one of sfx (got "fox")']);
  });

  it.each(['tool', 'plan', 'inputs'])('requires licence.%s for a generated asset', (key) => {
    expect(validateEntry(with_(QUADRUPED, { licence: without(GENERATED, key) }), P)).toEqual([`${P}: generated assets need licence.${key}`]);
  });

  it('requires url, licence and author on every generated input', () => {
    const licence = { ...GENERATED, inputs: [{ url: 'https://example.org/a', licence: 'CC0-1.0' }] };
    expect(validateEntry(with_(QUADRUPED, { licence }), P)).toEqual([`${P}: missing required key "licence.inputs[0].author"`]);
  });

  it('rejects a licence that does not allow public redistribution', () => {
    expect(validateEntry(with_(QUADRUPED, { licence: { ...QUADRUPED.licence, spdx: 'CC-BY-NC-4.0' } }), P)).toEqual([
      `${P}: licence "CC-BY-NC-4.0" does not allow public redistribution (allowed: CC0-1.0, CC-BY-4.0, MIT, Apache-2.0)`,
    ]);
  });

  it('rejects an unknown socket name and a duplicate socket', () => {
    expect(validateEntry(with_(QUADRUPED, { sockets: ['socket_tail'] }), P)).toEqual([
      `${P}: "sockets" must be a list of distinct names from socket_mouth, socket_back, socket_head (got ["socket_tail"])`,
    ]);
    expect(validateEntry(with_(QUADRUPED, { sockets: ['socket_back', 'socket_back'] }), P)).toHaveLength(1);
  });
});

describe('validateEntry: identity and version', () => {
  it('requires id to equal the file name', () => {
    expect(validateEntry(with_(QUADRUPED, { id: 'crate' }), P)).toEqual([`${P}: id "crate" does not match file name "test-quadruped"`]);
  });

  it('requires type to equal the folder under its root', () => {
    expect(validateEntry(with_(QUADRUPED, { type: 'props' }), P)).toEqual([`${P}: type "props" does not match folder "species"`]);
  });

  it('rejects an unsupported contract version, and still accepts contract 1 beside contract 2 (M9.982 decision 12)', () => {
    expect(validateEntry(with_(QUADRUPED, { contract: 3 }), P)).toEqual([`${P}: contract 3 is not supported (this build accepts 1 or 2)`]);
    expect(validateEntry(with_(QUADRUPED, { contract: 2 }), P)).toEqual([]);
    expect(validateEntry(QUADRUPED, P)).toEqual([]);
  });

  it('rejects authored audio with the reserved-audio message', () => {
    const audio = { contract: 1, id: 'wind', type: 'audio', critical: false, source: QUADRUPED.source, licence: QUADRUPED.licence };
    expect(validateEntry(audio, 'content/audio/wind.json')).toEqual([
      'content/audio/wind.json: authored audio needs a milestone decision (contract v1 accepts procedural audio only)',
    ]);
  });

  it('requires size class, height and motion for every non-audio type', () => {
    const bare = without(without(without(FOX, 'sizeClass'), 'heightM'), 'motion');
    expect(validateEntry(bare, 'content/species/fox.json')).toEqual([
      'content/species/fox.json: missing required key "sizeClass"',
      'content/species/fox.json: missing required key "heightM"',
      'content/species/fox.json: missing required key "motion"',
    ]);
  });
});

describe('validateEntry: contract 2 refuge kits (M9.982 criteria 2, 3)', () => {
  const K = 'content/fixtures/refuges/test-rock-kit.json';
  const KIT = {
    contract: 2,
    id: 'test-rock-kit',
    type: 'refuges',
    sizeClass: 'refuge',
    heightM: 9,
    motion: 'static',
    parts: ['core_low', 'core_tall', 'trail_l', 'trail_m', 'trail_s'],
    sockets: ['socket_mouth_l', 'socket_mouth_r'],
    critical: false,
    source: { kind: 'authored', tiers: { high: 'test-rock-kit/high.glb', medium: 'test-rock-kit/medium.glb', low: 'test-rock-kit/low.glb' } },
    licence: QUADRUPED.licence,
  };

  it('accepts a pile kit and a knoll kit with both cores and the two mouth sockets', () => {
    expect(validateEntry(KIT, K)).toEqual([]);
    expect(validateEntry(with_(KIT, { parts: ['core_low', 'core_tall', 'shoulder_l', 'shoulder_r', 'cap_l', 'cap_r'] }), K)).toEqual([]);
  });

  it('names a part outside the kit names, a missing core and mixed wing families', () => {
    expect(validateEntry(with_(KIT, { parts: ['core_low', 'trail_l', 'rock_07'] }), K)).toEqual([
      `${K}: part "rock_07" is not a kit part name (core_low, core_tall, trail_l, trail_m, trail_s, shoulder_l, shoulder_r, cap_l, cap_r)`,
      `${K}: kit is missing part "core_tall"`,
    ]);
    expect(validateEntry(with_(KIT, { parts: ['core_low', 'core_tall', 'trail_l', 'cap_l'] }), K)).toEqual([
      `${K}: a kit's wings are one family: trail_* (pile) or shoulder_* and cap_* (knoll)`,
    ]);
    expect(validateEntry(with_(KIT, { parts: ['core_low', 'core_tall', 'shoulder_l'] }), K)).toEqual([
      `${K}: a knoll kit needs a cap_l or cap_r (the knoll always ends in a cap)`,
    ]);
  });

  it('requires exactly the two mouth sockets, contract 2 and an authored static refuge', () => {
    expect(validateEntry(with_(KIT, { sockets: ['socket_mouth_l'] }), K)).toEqual([`${K}: "sockets" must be socket_mouth_l and socket_mouth_r on a kit (got ["socket_mouth_l"])`]);
    expect(validateEntry(with_(KIT, { contract: 1 }), K)).toEqual([`${K}: "parts" needs contract 2`]);
    expect(validateEntry(with_(KIT, { motion: 'skinned', skeleton: 'quadruped' }), K)).toEqual([`${K}: "parts" is for authored static refuge kits only`]);
  });

  it('keeps the mouth sockets off entries without parts', () => {
    expect(validateEntry(with_(QUADRUPED, { sockets: ['socket_mouth_l'] }), P)).toEqual([
      `${P}: "sockets" must be a list of distinct names from socket_mouth, socket_back, socket_head (got ["socket_mouth_l"])`,
    ]);
  });
});
