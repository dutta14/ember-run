import { ImageUtils, WebIO, type Document, type Node } from '@gltf-transform/core';
import { validateBytes } from 'gltf-validator';
import { Matrix4, Vector3 } from 'three';
import {
  BIRD_BONES,
  BIRD_OPTIONAL_BONES,
  BUDGETS,
  KIT,
  KIT_CORES,
  KIT_MATERIAL,
  KIT_SOCKETS,
  PART_NAME,
  QUADRUPED_BONES,
  QUADRUPED_MIN_TAIL,
  REST_EPS,
  SPACE,
  TREE_MATERIALS,
  type Tier,
} from '../../src/content/contract.ts';
import type { ContentEntry } from '../../src/content/schema.ts';

/** One authored tier file to check: its repo-relative path, bytes, entry and tier. */
export interface GlbInput {
  readonly path: string;
  readonly bytes: Uint8Array;
  readonly entry: ContentEntry;
  readonly tier: Tier;
}

const CAP: Record<Tier, string> = { high: 'High', medium: 'Medium', low: 'Low' };
const num = (n: number): string => n.toLocaleString('en-US');
const m2 = (n: number): string => (Math.abs(n) < 0.005 ? 0 : n).toFixed(2);

/** The GLB's JSON chunk, or null when the header or chunk is unreadable (gltf-validator then reports why). */
function glbJson(bytes: Uint8Array): Record<string, unknown> | null {
  if (bytes.byteLength < 20) return null;
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (dv.getUint32(0, true) !== 0x46546c67 || dv.getUint32(16, true) !== 0x4e4f534a) return null;
  const len = dv.getUint32(12, true);
  if (20 + len > bytes.byteLength) return null;
  try {
    return JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + len))) as Record<string, unknown>;
  } catch {
    return null;
  }
}

/** Every problem with one tier file: embedding, spec validity (gltf-validator), then the contract. */
export async function checkGlb(g: GlbInput): Promise<string[]> {
  const out: string[] = [];
  const say = (m: string): number => out.push(`${g.path}: ${m}`);
  const json = glbJson(g.bytes);
  for (const kind of ['buffer', 'image'] as const) {
    const list = json?.[`${kind}s`];
    if (!Array.isArray(list)) continue;
    list.forEach((b: { uri?: unknown }, i) => {
      if (typeof b.uri === 'string' && !b.uri.startsWith('data:')) say(`${kind} ${i} has an external uri; every buffer and image must be embedded`);
    });
  }
  if (out.length > 0) return out;
  // gltf-validator rejects (rather than reports) an empty or headerless file, and accepts glTF JSON bytes that the
  // GLB reader then throws on: both must be a problem line, never a crash (criterion 26).
  if (g.bytes.byteLength < 12) {
    say('not valid glTF: 1 errors, first: GLB_UNEXPECTED_END_OF_HEADER Unexpected end of header. at byte 0');
    return out;
  }
  const magic = new DataView(g.bytes.buffer, g.bytes.byteOffset, 4).getUint32(0, true);
  if (magic !== 0x46546c67) {
    say(`not valid glTF: 1 errors, first: GLB_INVALID_MAGIC Invalid GLB magic value (0x${magic.toString(16).padStart(8, '0')}). at byte 0`);
    return out;
  }
  const report = await validateBytes(g.bytes, { maxIssues: 50 });
  if (report.issues.numErrors > 0) {
    const first = report.issues.messages.find((m) => m.severity === 0);
    const at = first?.pointer ?? (first?.offset !== undefined ? `byte ${first.offset}` : '');
    say(`not valid glTF: ${num(report.issues.numErrors)} errors, first: ${first?.code ?? '?'} ${first?.message ?? ''}${at ? ` at ${at}` : ''}`);
    return out;
  }
  const used = json?.extensionsUsed;
  if (Array.isArray(used)) for (const x of used) say(`uses glTF extension "${String(x)}"; contract v1 allows none`);
  const doc = await new WebIO().readBinary(g.bytes);
  if (g.entry.parts) {
    checkBudget(doc, g, say);
    checkKit(doc, g, say);
    return out;
  }
  checkSpace(doc, g, say);
  checkBudget(doc, g, say);
  if (g.entry.motion === 'skinned') checkSkeleton(doc, g.entry.skeleton === 'bird' ? 'bird' : 'quadruped', say);
  if (g.entry.motion === 'parts') checkParts(doc, say);
  if (g.entry.type === 'trees') {
    for (const m of doc.getRoot().listMaterials()) if (!(TREE_MATERIALS as readonly string[]).includes(m.getName())) say(`tree material "${m.getName()}" is not "trunk" or "foliage"`);
  }
  if (g.entry.motion === 'clips') {
    const clips = new Set(doc.getRoot().listAnimations().map((a) => a.getName()));
    for (const c of g.entry.clips ?? []) if (!clips.has(c)) say(`missing clip "${c}"`);
  }
  checkSockets(doc, g.entry, say);
  return out;
}

/**
 * Contract 2 refuge kit across its tier files (pm-spec 7): the same design, lighter. Each core's mouth sockets sit within
 * ± `KIT.tierSocket` of High's, and triangles fall High ≥ Medium > Low. Lines name the lighter tier's file.
 */
export async function checkKitTiers(files: readonly GlbInput[]): Promise<string[]> {
  const out: string[] = [];
  const read = await Promise.all(
    files.map(async (g) => {
      try {
        return { g, doc: await new WebIO().readBinary(g.bytes) };
      } catch {
        return null; // checkGlb already named it
      }
    }),
  );
  const tiers = read.filter((r): r is { g: GlbInput; doc: Document } => r !== null);
  const sockets = (doc: Document): Map<string, readonly number[]> => {
    const at = new Map<string, readonly number[]>();
    for (const core of KIT_CORES) {
      const c = byName(doc, core);
      for (const s of KIT_SOCKETS) {
        const t = c?.listChildren().find((k) => k.getName() === s)?.getTranslation();
        if (t) at.set(`${s}" under "${core}`, t);
      }
    }
    return at;
  };
  const [first, ...rest] = tiers;
  if (!first) return out;
  const ref = sockets(first.doc);
  for (const { g, doc } of rest) {
    for (const [key, t] of sockets(doc)) {
      const r = ref.get(key);
      if (!r) continue;
      const d = Math.max(...t.map((v, i) => Math.abs(v - (r[i] ?? 0))));
      if (d > KIT.tierSocket) out.push(`${g.path}: "${key}" is ${m2(d)} m from ${CAP[first.g.tier]}'s; tiers keep the sockets within ± ${m2(KIT.tierSocket)} m`);
    }
  }
  for (let i = 1; i < tiers.length; i++) {
    const a = tiers[i - 1] as { g: GlbInput; doc: Document };
    const b = tiers[i] as { g: GlbInput; doc: Document };
    const ta = triangles(a.doc);
    const tb = triangles(b.doc);
    // High may equal Medium; Low must be lighter than Medium.
    const ok = b.g.tier === 'low' ? tb < ta : tb <= ta;
    if (!ok) out.push(`${b.g.path}: ${num(tb)} triangles at ${CAP[b.g.tier]}, ${b.g.tier === 'low' ? 'not under' : 'over'} ${CAP[a.g.tier]}'s ${num(ta)}; a kit's tiers run High ≥ Medium > Low`);
  }
  return out;
}

type Say = (m: string) => number;
const nodes = (doc: Document): Node[] => doc.getRoot().listNodes();
const byName = (doc: Document, name: string): Node | undefined => nodes(doc).find((n) => n.getName() === name);

/** Bounding box of every drawn vertex in glTF scene space (skinned positions are already in bind pose). */
function bounds(doc: Document): { min: Vector3; max: Vector3 } {
  const min = new Vector3(Infinity, Infinity, Infinity);
  const max = new Vector3(-Infinity, -Infinity, -Infinity);
  const v = new Vector3();
  const m = new Matrix4();
  for (const n of nodes(doc)) {
    const mesh = n.getMesh();
    if (!mesh) continue;
    if (n.getSkin()) m.identity();
    else m.fromArray(n.getWorldMatrix());
    for (const p of mesh.listPrimitives()) {
      const pos = p.getAttribute('POSITION');
      for (let i = 0; pos && i < pos.getCount(); i++) {
        const [x = 0, y = 0, z = 0] = pos.getElement(i, []);
        v.set(x, y, z).applyMatrix4(m);
        min.min(v);
        max.max(v);
      }
    }
  }
  return { min, max };
}

function checkSpace(doc: Document, g: GlbInput, say: Say): void {
  const { min, max } = bounds(doc);
  if (!Number.isFinite(min.y)) return void say('has no mesh');
  const h = max.y - min.y;
  const want = g.entry.heightM ?? h;
  const lo = want * (1 - SPACE.heightFrac);
  const hi = want * (1 + SPACE.heightFrac);
  if (h < lo || h > hi) say(`${m2(h)} m tall, entry says heightM ${want} (allowed ${m2(lo)}–${m2(hi)} m)`);
  if (Math.abs(min.y) > SPACE.footY) say(`origin not at the feet: bounding-box bottom at y = ${m2(min.y)} m (allowed 0 ± ${m2(SPACE.footY)} m)`);
  const cx = (min.x + max.x) / 2;
  const cz = (min.z + max.z) / 2;
  const tol = SPACE.centreFrac * Math.max(max.x - min.x, max.z - min.z);
  if (Math.abs(cx) > tol || Math.abs(cz) > tol) say(`origin not centred: bounding-box centre at x = ${m2(cx)} m, z = ${m2(cz)} m (allowed ± ${m2(tol)} m)`);
}

function triangles(doc: Document): number {
  let t = 0;
  for (const n of nodes(doc)) {
    for (const p of n.getMesh()?.listPrimitives() ?? []) {
      const count = p.getIndices()?.getCount() ?? p.getAttribute('POSITION')?.getCount() ?? 0;
      const mode = p.getMode();
      t += mode === 4 ? Math.floor(count / 3) : mode === 5 || mode === 6 ? Math.max(0, count - 2) : 0;
    }
  }
  return t;
}

function checkBudget(doc: Document, g: GlbInput, say: Say): void {
  const size = g.entry.sizeClass;
  if (!size) return;
  const b = BUDGETS[size][g.tier];
  const over = (what: string, budget: string): number => say(`${what}, budget for "${size}" at ${CAP[g.tier]} is ${budget}`);
  const tris = triangles(doc);
  if (tris > b.triangles) over(`${num(tris)} triangles`, num(b.triangles));
  const bones = new Set(doc.getRoot().listSkins().flatMap((s) => s.listJoints())).size;
  if (bones > b.bones) over(`${num(bones)} bones`, num(b.bones));
  doc.getRoot().listTextures().forEach((t, i) => {
    const img = t.getImage();
    const [w, h] = (img && ImageUtils.getSize(img, t.getMimeType())) ?? [0, 0];
    const pow2 = (n: number): boolean => n > 0 && (n & (n - 1)) === 0;
    if (!pow2(w) || !pow2(h)) say(`texture ${i} is ${w}×${h}; sizes must be powers of two`);
    if (w > b.texture || h > b.texture) over(`texture ${w}×${h}`, `${b.texture}×${b.texture}`);
  });
  if (g.bytes.byteLength > b.bytes) over(`${num(g.bytes.byteLength)} bytes`, num(b.bytes));
}

const deg = (q: readonly number[]): string => ((2 * Math.acos(Math.min(1, Math.abs(q[3] ?? 1))) * 180) / Math.PI).toFixed(1);

/** Names, parent table, sides, facing, identity rest and inverse bind matrices (contract §5, §6). */
function checkSkeleton(doc: Document, kind: 'quadruped' | 'bird', say: Say): void {
  const joints = doc.getRoot().listSkins().flatMap((s) => s.listJoints());
  const joint = new Map(joints.map((j) => [j.getName(), j]));
  const table: (readonly [string, string | null])[] = [...(kind === 'quadruped' ? QUADRUPED_BONES : BIRD_BONES)];
  if (kind === 'quadruped') {
    for (let k = 1; k < QUADRUPED_MIN_TAIL || joint.has(`tail_${k}`); k++) table.push([`tail_${k}`, `tail_${k - 1}`]);
  } else table.push(...BIRD_OPTIONAL_BONES.filter(([n]) => joint.has(n)));
  for (const [name, parent] of table) {
    const j = joint.get(name);
    if (!j) {
      say(`${kind} skeleton is missing bone "${name}"`);
      continue;
    }
    const got = j.getParentNode()?.getName() ?? null;
    if (parent !== null && got !== parent) say(`bone "${name}" has parent "${got ?? '(none)'}", expected "${parent}"`);
  }
  for (const j of joints) {
    const q = j.getRotation();
    if (Math.max(Math.abs(q[0]), Math.abs(q[1]), Math.abs(q[2]), 1 - Math.abs(q[3])) > REST_EPS) {
      say(`bone "${j.getName()}" rest rotation is ${deg(q)}° from identity; contract v1 does not retarget`);
    }
  }
  const tail = kind === 'quadruped' ? 'tail_0' : 'tail';
  const head = joint.get('head')?.getWorldTranslation();
  const back = joint.get(tail)?.getWorldTranslation();
  if (head && back && head[2] <= back[2]) say(`faces −Z: head is behind ${tail} along +Z (models face +Z)`);
  const left = table.map(([n]) => n).find((n) => n.endsWith('_l') && (joint.get(n)?.getWorldTranslation()[0] ?? 1) <= 0);
  if (left) say(`bone "${left}" is at x = ${m2(joint.get(left)?.getWorldTranslation()[0] ?? 0)} m; _l bones are on the animal's left (+X)`);
  const w = new Matrix4();
  const ibm = new Matrix4();
  for (const skin of doc.getRoot().listSkins()) {
    // glTF: a skin without `inverseBindMatrices` binds every joint with the identity, so it is checked as identity.
    const acc = skin.getInverseBindMatrices();
    const what = acc ? 'inverse bind matrix' : 'inverse bind matrix (identity: the skin has none)';
    skin.listJoints().forEach((j, i) => {
      if (acc) ibm.fromArray(acc.getElement(i, []));
      else ibm.identity();
      ibm.multiply(w.fromArray(j.getWorldMatrix()));
      if (ibm.elements.some((e, k) => Math.abs(e - (k % 5 === 0 ? 1 : 0)) > 1e-3)) say(`bone "${j.getName()}" ${what} does not match its rest pose`);
    });
  }
}

/** `parts` naming (decision 2): a `body`, limbs by name, each `_lower` under its upper. */
function checkParts(doc: Document, say: Say): void {
  const parts = nodes(doc).filter((n) => n.getMesh());
  if (!parts.some((n) => n.getName() === 'body')) say('parts model has no node "body"');
  for (const n of parts) {
    const name = n.getName();
    if (!PART_NAME.test(name)) say(`node "${name}" is not a part name (body, limb_<group>_<i>, limb_<group>_<i>_lower)`);
    else if (name.endsWith('_lower')) {
      const want = name.slice(0, -'_lower'.length);
      const got = n.getParentNode()?.getName() ?? '(none)';
      if (got !== want) say(`part "${name}" has parent "${got}", expected "${want}"`);
    }
  }
}

function checkSockets(doc: Document, entry: ContentEntry, say: Say): void {
  const bones = new Set(doc.getRoot().listSkins().flatMap((s) => s.listJoints()));
  for (const s of entry.sockets ?? []) {
    const n = byName(doc, s);
    if (!n) say(`missing socket "${s}"`);
    else if (entry.motion === 'skinned' && !bones.has(n.getParentNode() as Node)) say(`socket "${s}" must be a child of the bone it rides on`);
  }
}

/** Bounding box of one node's own mesh in its local space, or null when it has no vertex. */
function localBounds(n: Node): { min: Vector3; max: Vector3 } | null {
  const min = new Vector3(Infinity, Infinity, Infinity);
  const max = new Vector3(-Infinity, -Infinity, -Infinity);
  for (const p of n.getMesh()?.listPrimitives() ?? []) {
    const pos = p.getAttribute('POSITION');
    for (let i = 0; pos && i < pos.getCount(); i++) {
      const [x = 0, y = 0, z = 0] = pos.getElement(i, []);
      min.min(new Vector3(x, y, z));
      max.max(new Vector3(x, y, z));
    }
  }
  return Number.isFinite(min.y) ? { min, max } : null;
}

const isIdentity = (n: Node): boolean => {
  const q = n.getRotation();
  const s = n.getScale();
  return Math.max(Math.abs(q[0]), Math.abs(q[1]), Math.abs(q[2]), 1 - Math.abs(q[3])) <= REST_EPS && s.every((v) => Math.abs(v - 1) <= REST_EPS);
};

/**
 * Contract 2 refuge kit (§3, §7, §8, §10): every declared part is a top-level mesh node with no rotation or scale, its
 * origin at its bottom centre and no taller than `heightM`; no other mesh; the mouth sockets are empties under each
 * core, at trail level, 4 m apart along x; one material `rock` with a base colour and a normal map at the tier's cap.
 */
function checkKit(doc: Document, g: GlbInput, say: Say): void {
  const declared = new Set<string>(g.entry.parts);
  const scene = doc.getRoot().getDefaultScene() ?? doc.getRoot().listScenes()[0];
  const top = new Set(scene?.listChildren() ?? []);
  for (const name of declared) {
    const n = byName(doc, name);
    if (!n?.getMesh()) {
      say(`missing part "${name}"`);
      continue;
    }
    if (!top.has(n)) say(`part "${name}" must be a top-level node`);
    if (!isIdentity(n)) say(`part "${name}" has a rotation or scale; apply transforms before export`);
    const b = localBounds(n);
    if (!b) continue;
    const h = b.max.y - b.min.y;
    if (Math.abs(b.min.y) > KIT.footY) say(`part "${name}" origin not at its foot: bottom at y = ${m2(b.min.y)} m (allowed 0 ± ${m2(KIT.footY)} m)`);
    const cx = (b.min.x + b.max.x) / 2;
    const cz = (b.min.z + b.max.z) / 2;
    const tol = KIT.centreFrac * Math.max(b.max.x - b.min.x, b.max.z - b.min.z);
    if (Math.abs(cx) > tol || Math.abs(cz) > tol) say(`part "${name}" origin not centred: centre at x = ${m2(cx)} m, z = ${m2(cz)} m (allowed ± ${m2(tol)} m)`);
    if (g.entry.heightM !== undefined && h > g.entry.heightM) say(`part "${name}" is ${m2(h)} m tall, over heightM ${g.entry.heightM}`);
  }
  for (const n of nodes(doc)) if (n.getMesh() && !declared.has(n.getName())) say(`node "${n.getName()}" is not a declared part`);
  for (const core of KIT_CORES) {
    const c = byName(doc, core);
    if (!c?.getMesh()) continue;
    const at = KIT_SOCKETS.map((s) => {
      const n = c.listChildren().find((k) => k.getName() === s);
      if (!n) say(`missing socket "${s}" under "${core}"`);
      else if (n.getMesh()) say(`socket "${s}" under "${core}" must be an empty node`);
      return n?.getTranslation();
    });
    for (const [i, t] of at.entries()) if (t && Math.abs(t[1]) > KIT.socketY) say(`${KIT_SOCKETS[i]} under "${core}" at y = ${m2(t[1])} m; contract 2 needs 0 ± ${m2(KIT.socketY)} m`);
    const [l, r] = at;
    if (!l || !r) continue;
    const dx = r[0] - l[0];
    if (Math.abs(dx - KIT.mouthW) > KIT.mouthTol) say(`socket_mouth_r is ${m2(dx)} m from socket_mouth_l along x under "${core}"; contract 2 needs ${KIT.mouthW.toFixed(1)} ± ${KIT.mouthTol} m`);
    if (Math.abs(r[2] - l[2]) > KIT.socketZ) say(`the mouth sockets under "${core}" differ by ${m2(Math.abs(r[2] - l[2]))} m in z (allowed ${m2(KIT.socketZ)} m)`);
  }
  const mats = doc.getRoot().listMaterials();
  if (mats.length !== 1 || mats[0]?.getName() !== KIT_MATERIAL) say(`a kit has one material "${KIT_MATERIAL}" (found ${mats.map((m) => `"${m.getName()}"`).join(', ') || 'none'})`);
  const m = mats[0];
  if (m && (!m.getBaseColorTexture() || !m.getNormalTexture())) say(`material "${m.getName()}" needs a base colour texture and a normal map`);
  const cap = BUDGETS.refuge[g.tier].texture;
  const images = doc.getRoot().listTextures();
  if (images.length !== KIT.images) say(`${images.length} images; a kit has ${KIT.images} (base colour and normal map)`);
  images.forEach((t, i) => {
    const [w, h] = (t.getImage() && ImageUtils.getSize(t.getImage() as Uint8Array, t.getMimeType())) ?? [0, 0];
    if ((w !== cap || h !== cap) && w <= cap && h <= cap) say(`texture ${i} is ${w}×${h}; a kit's textures are ${cap}×${cap} at ${CAP[g.tier]}`);
  });
}
