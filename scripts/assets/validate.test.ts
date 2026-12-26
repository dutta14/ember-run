// @vitest-environment node
import { crc32, deflateSync } from 'node:zlib';
import { Document, WebIO, type Node } from '@gltf-transform/core';
import { Matrix4 } from 'three';
import { BIRD_BONES, QUADRUPED_BONES } from '../../src/content/contract';
import type { ContentEntry } from '../../src/content/schema';
import { checkGlb } from './checks';
import { validateRepo } from './validate';

type V3 = [number, number, number];
/** Today's fox bone offsets (game frame: +X forward, +Z the animal's right) turned into glTF space: x = −z, z = x. */
const g = (x: number, y: number, z: number): V3 => [-z, y, x];
const QUAD_AT: Record<string, V3> = {
  body: g(-0.04, 0.42, 0),
  hind: g(0, 0, 0),
  head: g(0.36, 0.13, 0),
  ear_r: g(-0.005, 0.075, 0.042),
  ear_l: g(-0.005, 0.075, -0.042),
  fore_upper_r: g(0.22, -0.08, 0.062),
  fore_upper_l: g(0.22, -0.08, -0.062),
  hind_upper_r: g(-0.2, -0.04, 0.062),
  hind_upper_l: g(-0.2, -0.04, -0.062),
  fore_lower_r: g(0, -0.17, 0),
  fore_lower_l: g(0, -0.17, 0),
  hind_lower_r: g(0, -0.21, 0),
  hind_lower_l: g(0, -0.21, 0),
  tail_0: g(-0.31, 0.045, 0),
};
const BIRD_AT: Record<string, V3> = {
  body: [0, 0.1, 0],
  head: [0, 0.08, 0.02],
  wing_upper_r: [-0.05, 0.02, 0],
  wing_upper_l: [0.05, 0.02, 0],
  wing_lower_r: [-0.05, 0, 0],
  wing_lower_l: [0.05, 0, 0],
  leg_r: [-0.02, -0.06, 0],
  leg_l: [0.02, -0.06, 0],
  tail: [0, 0, -0.06],
};

interface Model {
  skeleton?: 'quadruped' | 'bird';
  /** Extra tail bones after tail_1. */
  tails?: number;
  rename?: Record<string, string>;
  reparent?: Record<string, string>;
  /** Rest rotation (quaternion) for one bone. */
  rotate?: [string, [number, number, number, number]];
  /** Applied to every bone offset and vertex (whole-model flips). */
  flip?: V3;
  /** Mesh only: scale, then offset. */
  scale?: number;
  offset?: V3;
  sockets?: string[];
  /** Boxes in the mesh (12 triangles each). */
  boxes?: number;
  texture?: [number, number, boolean?];
  /** Identity inverse bind matrices instead of the rest pose's. */
  staleIbm?: boolean;
  parts?: [name: string, parent: string | null][];
}

/** A tiny PNG: solid grey, or incompressible noise (stored, not deflated) to make a big file. */
function png(w: number, h: number, noise = false): Uint8Array {
  const raw = Buffer.alloc((w * 3 + 1) * h, 0x80);
  let s = 1;
  if (noise) for (let i = 0; i < raw.length; i++) raw[i] = (s = (s * 1103515245 + 12345) >>> 0) >>> 24;
  for (let y = 0; y < h; y++) raw[y * (w * 3 + 1)] = 0;
  const chunk = (type: string, data: Buffer): Buffer => {
    const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const out = Buffer.alloc(td.length + 8);
    out.writeUInt32BE(data.length, 0);
    td.copy(out, 4);
    out.writeUInt32BE(crc32(td), td.length + 4);
    return out;
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr.set([8, 2, 0, 0, 0], 8);
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return new Uint8Array(Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: noise ? 0 : 9 })), chunk('IEND', Buffer.alloc(0))]));
}

/** A 0.2 × 0.45 × 0.8 m box (x, y, z) standing on y = 0, repeated `n` times. */
function boxes(n: number, m: Model): { pos: Float32Array<ArrayBuffer>; idx: Uint16Array<ArrayBuffer> } {
  const [sx, sy, sz] = m.flip ?? [1, 1, 1];
  const k = m.scale ?? 1;
  const [ox, oy, oz] = m.offset ?? [0, 0, 0];
  const pos: number[] = [];
  const idx: number[] = [];
  const quads = [0, 1, 2, 3, 4, 5, 6, 7, 0, 1, 4, 5, 2, 3, 6, 7, 0, 2, 4, 6, 1, 3, 5, 7];
  for (let b = 0; b < n; b++) {
    const base = pos.length / 3;
    for (let c = 0; c < 8; c++) pos.push((c & 1 ? 0.1 : -0.1) * k * sx + ox, (c & 2 ? 0.45 : 0) * k * sy + oy, (c & 4 ? 0.4 : -0.4) * k * sz + oz);
    for (let q = 0; q < 24; q += 4) {
      const [a = 0, b1 = 0, c = 0, d = 0] = quads.slice(q, q + 4);
      idx.push(base + a, base + b1, base + d, base + a, base + d, base + c);
    }
  }
  return { pos: new Float32Array(pos), idx: new Uint16Array(idx) };
}

async function build(m: Model = {}): Promise<Uint8Array> {
  const doc = new Document();
  const buf = doc.createBuffer();
  const scene = doc.createScene();
  const { pos, idx } = boxes(m.boxes ?? 1, m);
  const prim = doc
    .createPrimitive()
    .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(pos).setBuffer(buf))
    .setIndices(doc.createAccessor().setType('SCALAR').setArray(idx).setBuffer(buf));
  if (m.texture) {
    const [w, h, noise] = m.texture;
    const tex = doc.createTexture().setImage(png(w, h, noise)).setMimeType('image/png');
    prim.setMaterial(doc.createMaterial().setBaseColorTexture(tex));
    const uv = new Float32Array((pos.length / 3) * 2);
    prim.setAttribute('TEXCOORD_0', doc.createAccessor().setType('VEC2').setArray(uv).setBuffer(buf));
  }
  const meshNode = doc.createNode('mesh').setMesh(doc.createMesh().addPrimitive(prim));
  scene.addChild(meshNode);
  const named = new Map<string, Node>();
  if (m.parts) {
    for (const [name, parent] of m.parts) {
      const n = doc.createNode(name).setMesh(doc.createMesh().addPrimitive(prim));
      named.set(name, n);
      (parent ? named.get(parent) : undefined)?.addChild(n) ?? scene.addChild(n);
    }
    meshNode.getMesh()?.dispose();
    meshNode.dispose();
    return new WebIO().writeBinary(doc);
  }
  if (m.skeleton) {
    const bird = m.skeleton === 'bird';
    const table: [string, string | null, V3][] = (bird ? BIRD_BONES : QUADRUPED_BONES).map(([n, p]) => [n, p, (bird ? BIRD_AT : QUAD_AT)[n] ?? [0, 0, 0]]);
    if (!bird) for (let k = 1; k <= 1 + (m.tails ?? 0); k++) table.push([`tail_${k}`, `tail_${k - 1}`, g(-0.042, 0, 0)]);
    const [fx, fy, fz] = m.flip ?? [1, 1, 1];
    for (const [name, parent, [x, y, z]] of table) {
      const n = doc.createNode(m.rename?.[name] ?? name).setTranslation([x * fx, y * fy, z * fz]);
      if (m.rotate?.[0] === name) n.setRotation(m.rotate[1]);
      named.set(name, n);
      const p = m.reparent?.[name] ?? parent;
      (p ? named.get(p) : undefined)?.addChild(n) ?? scene.addChild(n);
    }
    const joints = table.map(([n]) => named.get(n) as Node);
    const ibm = new Float32Array(joints.length * 16);
    joints.forEach((j, i) => ibm.set((m.staleIbm ? new Matrix4() : new Matrix4().fromArray(j.getWorldMatrix()).invert()).elements, i * 16));
    const skin = doc.createSkin().setInverseBindMatrices(doc.createAccessor().setType('MAT4').setArray(ibm).setBuffer(buf));
    for (const j of joints) skin.addJoint(j);
    const count = pos.length / 3;
    prim.setAttribute('JOINTS_0', doc.createAccessor().setType('VEC4').setArray(new Uint8Array(count * 4)).setBuffer(buf));
    prim.setAttribute('WEIGHTS_0', doc.createAccessor().setType('VEC4').setArray(new Float32Array(count * 4).map((_, i) => (i % 4 === 0 ? 1 : 0))).setBuffer(buf));
    meshNode.setSkin(skin);
    const at: Record<string, string> = { socket_mouth: 'head', socket_back: 'body', socket_head: 'head' };
    for (const s of m.sockets ?? (bird ? [] : ['socket_mouth', 'socket_back', 'socket_head'])) named.get(at[s] ?? 'body')?.addChild(doc.createNode(s));
  }
  return new WebIO().writeBinary(doc);
}

/** Rewrites the GLB's JSON chunk (for cases gltf-transform won't write). */
function patch(bytes: Uint8Array, edit: (json: Record<string, unknown[]>) => void): Uint8Array {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const len = dv.getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + len))) as Record<string, unknown[]>;
  edit(json);
  let text = JSON.stringify(json);
  while (text.length % 4) text += ' ';
  const rest = bytes.subarray(20 + len);
  const out = new Uint8Array(20 + text.length + rest.length);
  const ov = new DataView(out.buffer);
  out.set(bytes.subarray(0, 20));
  ov.setUint32(8, out.length, true);
  ov.setUint32(12, text.length, true);
  out.set(new TextEncoder().encode(text), 20);
  out.set(rest, 20 + text.length);
  return out;
}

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
    expect(r.summary).toBe('assets:check: 1 entries, 3 files, contract v1, OK');
  });

  it.each([
    ['an unknown key', { ...e, speed: 4 }, `${J}: unknown key "speed" (manifests are closed; gameplay values belong in rules tables)`],
    ['a missing licence', { ...e, licence: undefined }, `${J}: missing required key "licence"`],
    ['a disallowed licence', { ...e, licence: { origin: 'authored', spdx: 'CC-BY-NC-4.0', author: 'A' } }, `${J}: licence "CC-BY-NC-4.0" does not allow public redistribution (allowed: CC0-1.0, CC-BY-4.0, MIT, Apache-2.0)`],
    ['a generated licence without tool', { ...e, licence: { origin: 'generated', spdx: 'MIT', author: 'A', plan: 'p', inputs: [{ url: 'u', licence: 'MIT', author: 'A' }] } }, `${J}: generated assets need licence.tool`],
    ['a type that does not match its folder', { ...e, type: 'props' }, `${J}: type "props" does not match folder "species"`],
    ['an id that does not match its file name', { ...e, id: 'crate' }, `${J}: id "crate" does not match file name "test-quadruped"`],
    ['an unsupported contract', { ...e, contract: 2 }, `${J}: contract 2 is not supported (this build accepts 1)`],
  ])('rejects %s with its exact line', async (_, json, want) => {
    const problems = await repo(json);
    expect(problems[0]).toBe(want);
  });

  it('rejects authored audio', async () => {
    const audio = { contract: 1, id: 'wind', type: 'audio', critical: false, source: e.source, licence: e.licence };
    expect(await repo(audio, {}, 'content/audio/wind.json')).toContain('content/audio/wind.json: authored audio needs a milestone decision (contract v1 accepts procedural audio only)');
  });

  it('rejects a missing tier file', async () => {
    const files = await glbs();
    delete files['assets/fixtures/species/test-quadruped/low.glb'];
    expect(await repo(e, files)).toEqual([`${J}: Low tier file assets/fixtures/species/test-quadruped/low.glb not found`]);
  });

  it('rejects an orphan .glb and counts problems per file in the summary', async () => {
    const files = { ...(await glbs()), 'assets/props/stray.glb': await build() };
    const r = await validateRepo({ [J]: JSON.stringify(e) }, files);
    expect(r.problems).toEqual(['assets/props/stray.glb: not referenced by any content entry']);
    expect(r.summary).toBe('assets:check: 1 problems in 1 files');
  });
});
