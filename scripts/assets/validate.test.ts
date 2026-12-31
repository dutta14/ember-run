// @vitest-environment node
import type { ContentEntry } from '../../src/content/schema';
import { checkGlb, checkKitTiers } from './checks';
import { FIXTURES } from './make-fixtures';
import { buildModel as build, patch, type Kit } from './models';
import { validateRepo } from './validate';

const entry = (patch_: Partial<ContentEntry> = {}): ContentEntry => ({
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
  licence: { origin: 'authored', spdx: 'MIT', author: 'Ember Run' },
  ...patch_,
});
const PATH = 'assets/fixtures/species/test-quadruped/high.glb';
const check = async (bytes: Uint8Array | Promise<Uint8Array>, e: ContentEntry = entry()): Promise<string[]> =>
  checkGlb({ path: PATH, bytes: await bytes, entry: e, tier: 'high' });
const line = (m: string): string[] => [`${PATH}: ${m}`];
const QUAD = { skeleton: 'quadruped' } as const;

describe('assets:check: valid models', () => {
  it('passes a skinned quadruped with all three sockets', async () => {
    expect(await check(build(QUAD))).toEqual([]);
  });

  it('passes a static prop with a power-of-two texture', async () => {
    const crate = entry({ id: 'test-crate', type: 'props', sizeClass: 'prop-small', motion: 'static', skeleton: undefined, sockets: undefined });
    expect(await check(build({ texture: [64, 64] }), crate)).toEqual([]);
  });
});

describe('assets:check: not valid glTF', () => {
  it('rejects a truncated GLB with gltf-validator\'s first error', async () => {
    const whole = await build(QUAD);
    expect(await check(whole.slice(0, 600))).toEqual(line('not valid glTF: 1 errors, first: GLB_UNEXPECTED_END_OF_CHUNK_DATA Unexpected end of chunk data. at byte 600'));
  });

  it.each([
    ['an empty file', new Uint8Array(0), 'GLB_UNEXPECTED_END_OF_HEADER Unexpected end of header. at byte 0'],
    ['bytes with no GLB header', new Uint8Array(64).fill(7), 'GLB_INVALID_MAGIC Invalid GLB magic value (0x07070707). at byte 0'],
    ['a JSON .gltf saved as .glb', new TextEncoder().encode('{"asset":{"version":"2.0"}}'), 'GLB_INVALID_MAGIC Invalid GLB magic value (0x7361227b). at byte 0'],
  ])('reports %s as one invalid-glTF line instead of crashing', async (_, bytes, first) => {
    expect(await check(bytes)).toEqual(line(`not valid glTF: 1 errors, first: ${first}`));
  });

  it('rejects a GLB with the wrong container version', async () => {
    const v1 = (await build(QUAD)).slice();
    v1[4] = 1;
    expect(await check(v1)).toEqual(line('not valid glTF: 1 errors, first: GLB_INVALID_VERSION Invalid GLB version value 1. at byte 4'));
  });

  it('rejects a bad accessor', async () => {
    const bad = patch(await build(QUAD), (j) => Object.assign(j.accessors?.[0] as object, { count: 1e6 }));
    expect((await check(bad))[0]).toMatch(new RegExp(`^${PATH}: not valid glTF: \\d+ errors, first: \\S+ .+ at /accessors/0`));
  });

  it('rejects an external buffer uri', async () => {
    const ext = patch(await build(QUAD), (j) => Object.assign(j.buffers?.[0] as object, { uri: 'model.bin' }));
    expect(await check(ext)).toEqual(line('buffer 0 has an external uri; every buffer and image must be embedded'));
  });

  it('rejects an external image uri', async () => {
    const ext = patch(await build({ ...QUAD, texture: [64, 64] }), (j) => {
      j.images = [{ uri: 'tex.png', mimeType: 'image/png' }];
    });
    expect(await check(ext)).toEqual(line('image 0 has an external uri; every buffer and image must be embedded'));
  });
});

describe('assets:check: contract failures', () => {
  it('rejects a model 10× its heightM', async () => {
    expect(await check(build({ ...QUAD, scale: 10 }))).toEqual(line('4.50 m tall, entry says heightM 0.45 (allowed 0.38–0.52 m)'));
  });

  it('rejects an origin at the centre', async () => {
    expect(await check(build({ ...QUAD, offset: [0, -0.225, 0] }))).toEqual(line('origin not at the feet: bounding-box bottom at y = -0.22 m (allowed 0 ± 0.02 m)'));
  });

  it('rejects an origin off-centre in x', async () => {
    expect(await check(build({ ...QUAD, offset: [0.31, 0, 0] }))).toEqual(line('origin not centred: bounding-box centre at x = 0.31 m, z = 0.00 m (allowed ± 0.08 m)'));
  });

  it('rejects a model facing −Z', async () => {
    expect(await check(build({ ...QUAD, flip: [1, 1, -1] }))).toEqual(line('faces −Z: head is behind tail_0 along +Z (models face +Z)'));
  });

  it('rejects a mirrored model (_l bones at −X)', async () => {
    expect(await check(build({ ...QUAD, flip: [-1, 1, 1] }))).toEqual(line('bone "ear_l" is at x = -0.04 m; _l bones are on the animal\'s left (+X)'));
  });

  it('rejects a missing socket_mouth', async () => {
    expect(await check(build({ ...QUAD, sockets: ['socket_back', 'socket_head'] }))).toEqual(line('missing socket "socket_mouth"'));
  });

  it('rejects a renamed bone', async () => {
    expect(await check(build({ ...QUAD, rename: { fore_upper_l: 'foreUpperL' } }))).toEqual([
      `${PATH}: quadruped skeleton is missing bone "fore_upper_l"`,
      `${PATH}: bone "fore_lower_l" has parent "foreUpperL", expected "fore_upper_l"`,
    ]);
  });

  it('rejects a wrong parent', async () => {
    expect(await check(build({ ...QUAD, reparent: { head: 'hind' } }))).toEqual(line('bone "head" has parent "hind", expected "body"'));
  });

  it('rejects a names-correct rig with fore_upper_l rotated 90° at rest', async () => {
    const q = Math.SQRT1_2;
    expect(await check(build({ ...QUAD, rotate: ['fore_upper_l', [q, 0, 0, q]] }))).toEqual(
      line('bone "fore_upper_l" rest rotation is 90.0° from identity; contract v1 does not retarget'),
    );
  });

  it('rejects inverse bind matrices that disagree with the rest pose', async () => {
    expect(await check(build({ ...QUAD, staleIbm: true }))).toContain(`${PATH}: bone "head" inverse bind matrix does not match its rest pose`);
  });

  it('checks a skin with no inverse bind matrices as identity, so joints away from the origin fail', async () => {
    const noIbm = patch(await build(QUAD), (j) => delete (j.skins?.[0] as { inverseBindMatrices?: number }).inverseBindMatrices);
    expect(await check(noIbm)).toContain(`${PATH}: bone "head" inverse bind matrix (identity: the skin has none) does not match its rest pose`);
  });

  it('rejects triangles over budget', async () => {
    expect(await check(build({ ...QUAD, boxes: 150 }))).toEqual(line('1,800 triangles, budget for "small-animal" at High is 1,794'));
  });

  it('rejects bones over budget', async () => {
    expect(await check(build({ ...QUAD, tails: 21 }))).toEqual(line('36 bones, budget for "small-animal" at High is 35'));
  });

  it('rejects a texture over the tier size', async () => {
    expect(await check(build({ ...QUAD, texture: [2048, 1024] }))).toEqual(line('texture 2048×1024, budget for "small-animal" at High is 1024×1024'));
  });

  it('rejects a file over budget', async () => {
    const lines = await check(build({ ...QUAD, texture: [1024, 512, true] }));
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(new RegExp(`^${PATH}: [\\d,]+ bytes, budget for "small-animal" at High is 1,349,968$`));
  });

  it('rejects a non-power-of-two texture', async () => {
    expect(await check(build({ ...QUAD, texture: [1000, 1000] }))).toEqual(line('texture 0 is 1000×1000; sizes must be powers of two'));
  });
});

describe('assets:check: bird and parts', () => {
  const bird = entry({ skeleton: 'bird', sockets: undefined, heightM: 0.45 });
  const parts = entry({ motion: 'parts', skeleton: undefined, sockets: undefined });
  const PARTS: [string, string | null][] = [
    ['body', null],
    ['limb_leg_0', 'body'],
    ['limb_leg_0_lower', 'limb_leg_0'],
  ];

  it('passes a bird rig and names a missing bird bone', async () => {
    expect(await check(build({ skeleton: 'bird' }), bird)).toEqual([]);
    expect(await check(build({ skeleton: 'bird', rename: { wing_lower_l: 'wingL' } }), bird)).toEqual(line('bird skeleton is missing bone "wing_lower_l"'));
  });

  it('passes named parts and rejects a lower part under the wrong pivot', async () => {
    expect(await check(build({ parts: PARTS }), parts)).toEqual([]);
    expect(await check(build({ parts: [['body', null], ['limb_leg_0', 'body'], ['limb_leg_0_lower', 'body']] }), parts)).toEqual(
      line('part "limb_leg_0_lower" has parent "body", expected "limb_leg_0"'),
    );
  });
});

describe('assets:check: trees (contract v1.1)', () => {
  const tree = entry({ type: 'trees', sizeClass: 'tree', heightM: 2, motion: 'static', skeleton: undefined, sockets: undefined });
  const piece = (material: string, y: number): { at: [number, number, number]; half: [number, number, number]; material: string } => ({ at: [0, y, 0], half: [0.3, 0.5, 0.3], material });

  it('passes trunk and foliage materials and names any other', async () => {
    expect(await check(build({ pieces: [piece('trunk', 0.5), piece('foliage', 1.5)] }), tree)).toEqual([]);
    expect(await check(build({ pieces: [piece('bark', 0.5), piece('foliage', 1.5)] }), tree)).toEqual(line('tree material "bark" is not "trunk" or "foliage"'));
  });
});

describe('assets:check: refuge kits (contract 2, M9.982 criteria 2, 3)', () => {
  const pile = FIXTURES['test-rock-kit'];
  const kit = entry(pile?.entry as Partial<ContentEntry>);
  const base = (): Kit => structuredClone(pile?.tiers.high.kit as Kit);
  const KIT_PATH = PATH;
  const at = (k: Kit, core: string, name: string): number[] => k.sockets.find((s) => s.parent === core && s.name === name)?.at ?? [];

  it('passes the pile fixture at every tier, and the knoll fixture', async () => {
    for (const t of ['high', 'medium', 'low'] as const) expect(await checkGlb({ path: KIT_PATH, bytes: await build(pile?.tiers[t]), entry: kit, tier: t }), t).toEqual([]);
    const knoll = FIXTURES['test-rock-kit-knoll'];
    expect(await check(build(knoll?.tiers.high), entry(knoll?.entry as Partial<ContentEntry>))).toEqual([]);
  });

  it('names a missing part', async () => {
    const k = base();
    k.parts = k.parts.filter((p) => p.name !== 'trail_s');
    expect(await check(build({ kit: k }), kit)).toEqual(line('missing part "trail_s"'));
  });

  it('names an undeclared mesh node', async () => {
    const k = base();
    k.parts.push({ name: 'rock_07', pieces: [{ at: [0, 0.5, 0], half: [0.5, 0.5, 0.5] }] });
    expect(await check(build({ kit: k }), kit)).toEqual(line('node "rock_07" is not a declared part'));
  });

  it('names a missing socket under a core', async () => {
    const k = base();
    k.sockets = k.sockets.filter((s) => !(s.parent === 'core_tall' && s.name === 'socket_mouth_r'));
    expect(await check(build({ kit: k }), kit)).toEqual(line('missing socket "socket_mouth_r" under "core_tall"'));
  });

  it('rejects sockets 4.4 m apart, and a socket off trail level', async () => {
    const k = base();
    at(k, 'core_low', 'socket_mouth_r')[0] = 2.15;
    at(k, 'core_tall', 'socket_mouth_l')[1] = 0.3;
    expect(await check(build({ kit: k }), kit)).toEqual([
      ...line('socket_mouth_r is 4.40 m from socket_mouth_l along x under "core_low"; contract 2 needs 4.0 ± 0.1 m'),
      ...line('socket_mouth_l under "core_tall" at y = 0.30 m; contract 2 needs 0 ± 0.05 m'),
    ]);
  });

  it('rejects a third image, a second-name material and a texture under the tier cap', async () => {
    expect(await check(build({ kit: { ...base(), extraImage: true } }), kit)).toEqual(line('3 images; a kit has 2 (base colour and normal map)'));
    expect(await check(build({ kit: { ...base(), material: 'granite' } }), kit)).toEqual(line('a kit has one material "rock" (found "granite")'));
    expect(await check(build({ kit: { ...base(), tex: 512 } }), kit)).toEqual([
      ...line('texture 0 is 512×512; a kit\'s textures are 1024×1024 at High'),
      ...line('texture 1 is 512×512; a kit\'s textures are 1024×1024 at High'),
    ]);
  });

  it('rejects a part whose origin is not at its foot', async () => {
    const k = base();
    const s = k.parts.find((p) => p.name === 'trail_m');
    for (const piece of s?.pieces ?? []) piece.at[1] += 0.5;
    expect(await check(build({ kit: k }), kit)).toEqual(line('part "trail_m" origin not at its foot: bottom at y = 0.50 m (allowed 0 ± 0.02 m)'));
  });

  it('rejects triangles over the refuge budget (4,000 at High)', async () => {
    const k = base();
    const s = k.parts.find((p) => p.name === 'trail_s');
    s?.pieces.push(...Array.from({ length: 340 }, () => ({ at: [0, 0.2, 0] as [number, number, number], half: [0.2, 0.2, 0.2] as [number, number, number] })));
    expect((await check(build({ kit: k }), kit))[0]).toMatch(/: 4,\d{3} triangles, budget for "refuge" at High is 4,000$/);
  });
});

describe('M9.982 QA: assets:check rejects malformed kits at every tier (pm 2, 5)', () => {
  const pile = FIXTURES['test-rock-kit'];
  const kit = entry(pile?.entry as Partial<ContentEntry>);

  it.each(['medium', 'low'] as const)('names a part missing from the %s tier file only', async (tier) => {
    const k = structuredClone(pile?.tiers[tier].kit as Kit);
    k.parts = k.parts.filter((p) => p.name !== 'trail_l');
    expect(await checkGlb({ path: PATH, bytes: await build({ kit: k }), entry: kit, tier })).toEqual(line('missing part "trail_l"'));
  });

  it('names every part taller than the entry’s heightM', async () => {
    const lines = await check(build(pile?.tiers.high), { ...kit, heightM: 1 });
    expect(lines.length).toBeGreaterThan(0);
    for (const l of lines) expect(l).toMatch(/: part "[a-z_]+" is \d+\.\d{2} m tall, over heightM 1$/);
    expect(lines.some((l) => l.includes('part "core_tall"'))).toBe(true);
  });

  it('rejects a kit whose parts use two materials, even both named "rock"', async () => {
    const two = patch(await build({ kit: structuredClone(pile?.tiers.high.kit as Kit) }), (json) => {
      json.materials?.push(structuredClone(json.materials[0]));
      const mesh = json.meshes?.[1] as { primitives: { material?: number }[] };
      for (const p of mesh.primitives) p.material = 1;
    });
    expect(await check(two, kit)).toEqual(line('a kit has one material "rock" (found "rock", "rock")'));
  });
});

describe('assets:check: a kit across its tiers (pm 7, QA R2 row 14)', () => {
  const pile = FIXTURES['test-rock-kit'];
  const kit = entry(pile?.entry as Partial<ContentEntry>);
  const P = (t: string): string => `assets/fixtures/refuges/test-rock-kit/${t}.glb`;
  const tiersOf = async (edit: (t: 'high' | 'medium' | 'low', k: Kit) => void = () => {}) =>
    Promise.all(
      (['high', 'medium', 'low'] as const).map(async (tier) => {
        const k = structuredClone(pile?.tiers[tier].kit as Kit);
        edit(tier, k);
        return { path: P(tier), bytes: await build({ kit: k }), entry: kit, tier };
      }),
    );

  it('passes the fixture kit’s three tiers', async () => {
    expect(await checkKitTiers(await tiersOf())).toEqual([]);
  });

  it('names a socket that moves more than 0.02 m between tiers', async () => {
    const lines = await checkKitTiers(
      await tiersOf((t, k) => {
        const s = k.sockets.find((x) => x.parent === 'core_tall' && x.name === 'socket_mouth_l');
        if (t === 'medium' && s) s.at[2] += 0.05;
      }),
    );
    expect(lines).toEqual([`${P('medium')}: "socket_mouth_l" under "core_tall" is 0.05 m from High's; tiers keep the sockets within ± 0.02 m`]);
  });

  it('names a Low tier no lighter than Medium, and a Medium heavier than High', async () => {
    const heavier = (k: Kit, n: number): void => {
      const s = k.parts.find((p) => p.name === 'trail_s');
      s?.pieces.push(...Array.from({ length: n }, () => ({ at: [0, 0.2, 0] as [number, number, number], half: [0.2, 0.2, 0.2] as [number, number, number] })));
    };
    const lines = await checkKitTiers(await tiersOf((t, k) => (t === 'low' ? heavier(k, 80) : t === 'medium' ? heavier(k, 60) : undefined)));
    expect(lines).toHaveLength(2);
    expect(lines[0]).toMatch(/medium\.glb: [\d,]+ triangles at Medium, over High's [\d,]+; a kit's tiers run High ≥ Medium > Low$/);
    expect(lines[1]).toMatch(/low\.glb: [\d,]+ triangles at Low, not under Medium's [\d,]+; a kit's tiers run High ≥ Medium > Low$/);
  });
});

describe('assets:check: manifests and files', () => {
  const J = 'content/fixtures/species/test-quadruped.json';
  const glbs = async (): Promise<Record<string, Uint8Array>> => {
    const b = await build(QUAD);
    return Object.fromEntries(['high', 'medium', 'low'].map((t) => [`assets/fixtures/species/test-quadruped/${t}.glb`, b]));
  };
  const repo = async (json: Record<string, unknown>, files?: Record<string, Uint8Array>, path = J): Promise<string[]> =>
    (await validateRepo({ [path]: JSON.stringify(json) }, files ?? (await glbs()))).problems.slice();
  const e = entry() as unknown as Record<string, unknown>;

  it('passes a valid entry with its three files and prints the OK summary', async () => {
    const r = await validateRepo({ [J]: JSON.stringify(e) }, await glbs());
    expect(r.problems).toEqual([]);
    expect(r.summary).toBe('assets:check: 1 entries, 3 files, contract v2, OK');
  });

  it('fails when it finds no content entry at all, so a run that read the wrong place never passes', async () => {
    const r = await validateRepo({}, {});
    expect(r.problems).toEqual(['content/: no content entries found; nothing was checked']);
    expect(r.summary).toBe('assets:check: 1 problems in 1 files');
  });

  it.each([
    ['an unknown key', { ...e, speed: 4 }, `${J}: unknown key "speed" (manifests are closed; gameplay values belong in rules tables)`],
    ['a missing licence', { ...e, licence: undefined }, `${J}: missing required key "licence"`],
    ['a disallowed licence', { ...e, licence: { origin: 'authored', spdx: 'CC-BY-NC-4.0', author: 'A' } }, `${J}: licence "CC-BY-NC-4.0" does not allow public redistribution (allowed: CC0-1.0, CC-BY-4.0, MIT, Apache-2.0)`],
    ['a generated licence without tool', { ...e, licence: { origin: 'generated', spdx: 'MIT', author: 'A', plan: 'p', inputs: [{ url: 'u', licence: 'MIT', author: 'A' }] } }, `${J}: generated assets need licence.tool`],
    ['a type that does not match its folder', { ...e, type: 'props' }, `${J}: type "props" does not match folder "species"`],
    ['an id that does not match its file name', { ...e, id: 'crate' }, `${J}: id "crate" does not match file name "test-quadruped"`],
    ['an unsupported contract', { ...e, contract: 3 }, `${J}: contract 3 is not supported (this build accepts 1 or 2)`],
  ])('rejects %s with its exact line', async (_, json, want) => {
    const problems = await repo(json);
    expect(problems).toEqual([want]);
  });

  it('rejects authored audio', async () => {
    const audio = { contract: 1, id: 'wind', type: 'audio', critical: false, source: e.source, licence: e.licence };
    expect(await repo(audio, {}, 'content/audio/wind.json')).toContain('content/audio/wind.json: authored audio needs a milestone decision (contract v1 accepts procedural audio only)');
  });

  it('rejects an authored bird and authored scenery (contract v1.1 exceptions)', async () => {
    const owl = { ...e, id: 'owlet', skeleton: 'bird', sockets: undefined };
    expect(await repo(owl, {}, 'content/species/owlet.json')).toContain('content/species/owlet.json: authored "owlet" needs the bird binding (M16 A2); contract v1.1 accepts procedural birds only');
    const shrub = { ...e, id: 'shrub', type: 'scenery', sizeClass: 'prop-small', motion: 'static', skeleton: undefined, sockets: undefined };
    expect(await repo(shrub, {}, 'content/scenery/shrub.json')).toContain('content/scenery/shrub.json: authored "shrub" has no consumer until M16.1; contract v1.1 accepts procedural scenery only');
  });

  it('rejects a missing tier file', async () => {
    const files = await glbs();
    delete files['assets/fixtures/species/test-quadruped/low.glb'];
    expect(await repo(e, files)).toEqual([`${J}: Low tier file assets/fixtures/species/test-quadruped/low.glb not found`]);
  });

  it('reports an empty tier file as a problem line in the repo check, never a crash', async () => {
    const files = { ...(await glbs()), 'assets/fixtures/species/test-quadruped/low.glb': new Uint8Array(0) };
    const r = await validateRepo({ [J]: JSON.stringify(e) }, files);
    expect(r.problems).toEqual(['assets/fixtures/species/test-quadruped/low.glb: not valid glTF: 1 errors, first: GLB_UNEXPECTED_END_OF_HEADER Unexpected end of header. at byte 0']);
    expect(r.summary).toBe('assets:check: 1 problems in 1 files');
  });

  it('rejects an orphan .glb and counts problems per file in the summary', async () => {
    const files = { ...(await glbs()), 'assets/props/stray.glb': await build() };
    const r = await validateRepo({ [J]: JSON.stringify(e) }, files);
    expect(r.problems).toEqual(['assets/props/stray.glb: not referenced by any content entry']);
    expect(r.summary).toBe('assets:check: 1 problems in 1 files');
  });

  it('skips generator sources under assets/src/, whatever their type, and still checks the rest of assets/', async () => {
    const text = new TextEncoder().encode('print(1)');
    const files = { ...(await glbs()), 'assets/src/refuge-rock/build.py': text, 'assets/src/refuge-rock/stray.glb': await build(), 'assets/props/notes.txt': text };
    const r = await validateRepo({ [J]: JSON.stringify(e) }, files);
    expect(r.problems).toEqual(['assets/props/notes.txt: not a .glb; every asset is one self-contained .glb']);
  });
});
