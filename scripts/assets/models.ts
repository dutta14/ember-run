import { crc32, deflateSync } from 'node:zlib';
import { Document, WebIO, type Node } from '@gltf-transform/core';
import { Matrix4 } from 'three';
import { BIRD_BONES, QUADRUPED_BONES } from '../../src/content/contract.ts';

/**
 * In-memory glTF models for tests: a box mesh, optionally skinned on the quadruped or bird skeleton (today's fox bone
 * offsets in glTF space), with sockets, textures and the deliberate faults the validator cases need. Nothing here is
 * committed as a file.
 */

type V3 = [number, number, number];
/** One box of a fixture model: centre and half-size in glTF space, the bone it rides (skinned) and a vertex colour. */
export interface Piece {
  at: V3;
  half: V3;
  bone?: string;
  rgb?: V3;
  /** Material name (default `body`): pieces sharing one are one primitive, in first-use order. */
  material?: string;
}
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
  /** Paint the texture as horizontal planks instead of flat grey. */
  planks?: boolean;
  /** Fixture geometry (replaces `boxes`): flat-shaded boxes with normals, 0..1 UVs per face and vertex colours. */
  pieces?: Piece[];
  /** Socket offsets in their bone's frame (default: at the bone). */
  socketAt?: Record<string, V3>;
  /** Identity inverse bind matrices instead of the rest pose's. */
  staleIbm?: boolean;
  parts?: [name: string, parent: string | null][];
  /** A contract 2 refuge kit (replaces everything above): one top-level node per part, sockets under their parents. */
  kit?: Kit;
}

/** A refuge kit fixture: parts in their own local space (origin at the bottom centre), sockets as empties. */
export interface Kit {
  parts: { name: string; pieces: Piece[] }[];
  sockets: { parent: string; name: string; at: V3 }[];
  /** Side of both square images (base colour and normal map). */
  tex: number;
  /** Material name (default `rock`). */
  material?: string;
  /** Add a third image (a fault for the validator cases). */
  extraImage?: boolean;
}

/** A tiny PNG: solid grey (or `fill`), wooden planks, or incompressible noise (stored, not deflated) to make a big file. */
function png(w: number, h: number, noise = false, planks = false, fill?: V3): Uint8Array {
  const raw = Buffer.alloc((w * 3 + 1) * h, 0x80);
  if (fill) for (let i = 0; i < w * h; i++) raw.set(fill, Math.floor(i / w) * (w * 3 + 1) + 1 + (i % w) * 3);
  let s = 1;
  if (noise) for (let i = 0; i < raw.length; i++) raw[i] = (s = (s * 1103515245 + 12345) >>> 0) >>> 24;
  if (planks)
    for (let y = 0; y < h; y++) {
      const seam = y % Math.max(2, h >> 2) === 0;
      for (let x = 0; x < w; x++) raw.set(seam ? [0x4a, 0x30, 0x1c] : (x + (y >> 2)) % 7 === 0 ? [0x8a, 0x5e, 0x36] : [0xa8, 0x76, 0x46], y * (w * 3 + 1) + 1 + x * 3);
    }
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

/** Flat-shaded boxes, 4 vertices per face so each face has its own normal and a 0..1 UV square. */
function pieceBoxes(pieces: Piece[]): { pos: Float32Array<ArrayBuffer>; idx: Uint16Array<ArrayBuffer>; nrm: Float32Array<ArrayBuffer>; uv: Float32Array<ArrayBuffer>; rgb: Float32Array<ArrayBuffer> } {
  const pos: number[] = [];
  const nrm: number[] = [];
  const uv: number[] = [];
  const rgb: number[] = [];
  const idx: number[] = [];
  for (const { at, half, rgb: c = [1, 1, 1] } of pieces)
    for (let axis = 0; axis < 3; axis++)
      for (const sign of [1, -1]) {
        const u = (axis + 1) % 3;
        const v = (axis + 2) % 3;
        const base = pos.length / 3;
        for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
          const p: V3 = [0, 0, 0];
          p[axis] = sign;
          p[u] = a * sign;
          p[v] = b;
          pos.push(at[0] + p[0] * half[0], at[1] + p[1] * half[1], at[2] + p[2] * half[2]);
          const n: V3 = [0, 0, 0];
          n[axis] = sign;
          nrm.push(...n);
          uv.push((a + 1) / 2, (1 - b) / 2);
          rgb.push(...c);
        }
        idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
      }
  return { pos: new Float32Array(pos), idx: new Uint16Array(idx), nrm: new Float32Array(nrm), uv: new Float32Array(uv), rgb: new Float32Array(rgb) };
}

/** A primitive over `pos`/`idx`, with `nrm` and `rgb` (as NORMAL and COLOR_0) when given. */
function primitive(doc: Document, buf: ReturnType<Document['createBuffer']>, g: { pos: Float32Array<ArrayBuffer>; idx: Uint16Array<ArrayBuffer>; nrm?: Float32Array<ArrayBuffer>; rgb?: Float32Array<ArrayBuffer> }): ReturnType<Document['createPrimitive']> {
  const prim = doc
    .createPrimitive()
    .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(g.pos).setBuffer(buf))
    .setIndices(doc.createAccessor().setType('SCALAR').setArray(g.idx).setBuffer(buf));
  if (g.nrm) prim.setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(g.nrm).setBuffer(buf));
  if (g.rgb) prim.setAttribute('COLOR_0', doc.createAccessor().setType('VEC3').setArray(g.rgb).setBuffer(buf));
  return prim;
}

/** A contract 2 refuge kit: one material with a base colour and a flat normal map, each part its own node and mesh. */
function buildKit(k: Kit): Promise<Uint8Array> {
  const doc = new Document();
  const buf = doc.createBuffer();
  const scene = doc.createScene();
  const image = (fill?: V3): ReturnType<Document['createTexture']> => doc.createTexture().setImage(png(k.tex, k.tex, false, false, fill)).setMimeType('image/png');
  const material = doc
    .createMaterial(k.material ?? 'rock')
    .setRoughnessFactor(1)
    .setMetallicFactor(0)
    .setBaseColorTexture(image())
    .setNormalTexture(image([0x80, 0x80, 0xff]));
  if (k.extraImage) material.setOcclusionTexture(image([0xff, 0xff, 0xff]));
  const named = new Map<string, Node>();
  for (const part of k.parts) {
    const geo = pieceBoxes(part.pieces);
    const prim = primitive(doc, buf, geo)
      .setAttribute('TEXCOORD_0', doc.createAccessor().setType('VEC2').setArray(geo.uv).setBuffer(buf))
      .setMaterial(material);
    const n = doc.createNode(part.name).setMesh(doc.createMesh(part.name).addPrimitive(prim));
    named.set(part.name, n);
    scene.addChild(n);
  }
  for (const s of k.sockets) (named.get(s.parent) ?? scene).addChild(doc.createNode(s.name).setTranslation(s.at));
  return new WebIO().writeBinary(doc);
}

export async function buildModel(m: Model = {}): Promise<Uint8Array> {
  if (m.kit) return buildKit(m.kit);
  const doc = new Document();
  const buf = doc.createBuffer();
  const scene = doc.createScene();
  const materials = [...new Set((m.pieces ?? []).map((p) => p.material ?? 'body'))];
  const prims = materials.map((name) => {
    const pieces = pieceBoxes((m.pieces ?? []).filter((p) => (p.material ?? 'body') === name));
    return { pieces, prim: primitive(doc, buf, pieces).setMaterial(doc.createMaterial(name).setRoughnessFactor(1).setMetallicFactor(0)) };
  });
  const first = prims[0];
  const pieces = first?.pieces ?? null;
  const geo = pieces ?? boxes(m.boxes ?? 1, m);
  const { pos } = geo;
  const prim = first?.prim ?? primitive(doc, buf, geo);
  if (m.texture) {
    const [w, h, noise] = m.texture;
    const tex = doc.createTexture().setImage(png(w, h, noise, m.planks)).setMimeType('image/png');
    prim.setMaterial((prim.getMaterial() ?? doc.createMaterial()).setBaseColorTexture(tex));
    const uv = pieces?.uv ?? new Float32Array((pos.length / 3) * 2);
    prim.setAttribute('TEXCOORD_0', doc.createAccessor().setType('VEC2').setArray(uv).setBuffer(buf));
  }
  const mesh = doc.createMesh();
  for (const p of prims.length > 0 ? prims.map((q) => q.prim) : [prim]) mesh.addPrimitive(p);
  const meshNode = doc.createNode('mesh').setMesh(mesh);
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
    const ji = new Uint8Array(count * 4);
    let vi = 0;
    for (const p of m.pieces ?? []) {
      const j = Math.max(0, table.findIndex(([n]) => n === p.bone));
      for (let k = 0; k < 24; k++, vi++) ji[vi * 4] = j;
    }
    prim.setAttribute('JOINTS_0', doc.createAccessor().setType('VEC4').setArray(ji).setBuffer(buf));
    prim.setAttribute('WEIGHTS_0', doc.createAccessor().setType('VEC4').setArray(new Float32Array(count * 4).map((_, i) => (i % 4 === 0 ? 1 : 0))).setBuffer(buf));
    meshNode.setSkin(skin);
    const at: Record<string, string> = { socket_mouth: 'head', socket_back: 'body', socket_head: 'head' };
    for (const s of m.sockets ?? (bird ? [] : ['socket_mouth', 'socket_back', 'socket_head'])) named.get(at[s] ?? 'body')?.addChild(doc.createNode(s).setTranslation(m.socketAt?.[s] ?? [0, 0, 0]));
  }
  return new WebIO().writeBinary(doc);
}

/** Rewrites the GLB's JSON chunk (for cases gltf-transform won't write). */
export function patch(bytes: Uint8Array, edit: (json: Record<string, unknown[]>) => void): Uint8Array {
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
