// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { type BufferAttribute, BufferGeometry, Float32BufferAttribute, Group, InstancedMesh, Matrix4, Mesh, type MeshLambertMaterial, Raycaster, Vector2, Vector3 } from 'three';
import { ImageUtils, WebIO } from '@gltf-transform/core';
import { readFileSync } from 'node:fs';
import { KIT_CORES } from '../../../content/contract';
import type { RefugeDefOf } from '../../../sim/terrain';
import { World } from '../../../sim/world';
import type { Species } from '../../../sim/species';
import { ROCK_KIT_3D, ROCK_OUTCROP_3D, ROCK_SHELTER_3D } from '../../../config/look/three/refuges';
import { RENDER3D } from '../../../config/look/camera';
import { crackFloor, planRockSlots, rockFormation, type RockFormation, type RockSlot } from '../../shared/rockShelter';
import { AUTHORED_IDS, authoredEntry, authoredKit } from '../content/authoredKit.fixture';
import { mirrorOf } from '../content/generators/kitRock';
import type { ModelContent, RockKitInstance, RockKitPlacer } from '../content/types';
import { assembleRock, type KitPlacement } from './rockKit';

/**
 * M9.982 WP-3: the shipped refuge rock kits (`assets/refuges/refuge-rock-{pile,knoll}`) assembled in node, checked as
 * the game draws them: sockets, mirrored lighting, the followers' sight lines, the veils and the pile's staircase.
 */

const O = ROCK_OUTCROP_3D;
const FORMATIONS: readonly RockFormation[] = ['pile', 'knoll'];
const TIERS = ['high', 'medium', 'low'] as const;
const BASES = [1, 1.25, 1.9, 2.2];
type Kit = ModelContent & { rockKit: RockKitPlacer };
const KITS = {} as Record<RockFormation, Record<(typeof TIERS)[number], Kit>>;
for (const f of FORMATIONS) {
  KITS[f] = {} as Record<(typeof TIERS)[number], Kit>;
  for (const t of TIERS) KITS[f][t] = await authoredKit(f, t);
}

function rock(x0: number, span: number, inset: number, height: number, depth: number, seed: number): RefugeDefOf<'rock'> {
  return { id: seed, kind: 'rock', x0, x1: x0 + span, bedY: 2, waterY: 2, shelter: { x0: x0 + inset, x1: x0 + inset + 4 }, mass: { height, depth, seed } };
}

/** Every shape the sim can plan (as `rockKit.test.ts`), the seed moved on until the rock draws as `f`. */
function defsOf(f: RockFormation): RefugeDefOf<'rock'>[] {
  const out: RefugeDefOf<'rock'>[] = [];
  for (const span of [20, 25, 30])
    for (const h of [4, 6, 8])
      for (const inset of [6, Math.floor((span - 4) / 2), span - 10]) {
        let seed = span * 13 + h * 7 + inset;
        while (rockFormation(rock(0, span, inset, h, 9, seed)) !== f) seed++;
        out.push(rock(600 + span * 7, span, inset, h, 6 + h * 0.75, seed));
      }
  return out;
}
const DEFS: Record<RockFormation, RefugeDefOf<'rock'>[]> = { pile: defsOf('pile'), knoll: defsOf('knoll') };
const flat = (d: RefugeDefOf<'rock'>) => (): number => d.waterY;

interface Placed {
  slot: Group;
  rock: InstancedMesh[];
  veil: Mesh;
  worn: Mesh;
  inst: RockKitInstance;
}
function place(f: RockFormation, tier: (typeof TIERS)[number], d: RefugeDefOf<'rock'>, base: number): Placed {
  const slot = new Group();
  const inst = KITS[f][tier].rockKit.place(slot, { def: d, detail: tier, actorBase: base, footAt: flat(d) });
  if (!inst) throw new Error(`${f} ${tier} rock ${d.id} ×${base}: not built`);
  slot.updateMatrixWorld(true);
  const rockMeshes = slot.children.filter((o): o is InstancedMesh => o instanceof InstancedMesh && o.name.startsWith('rock-'));
  const plain = slot.children.filter((o): o is Mesh => o instanceof Mesh && !(o instanceof InstancedMesh));
  return { slot, rock: rockMeshes, worn: plain[0] as Mesh, veil: plain[1] as Mesh, inst };
}

const rc = new Raycaster();
/** Does the rock block the ray from `o` along `dir` (unit) within `far`? */
function blocked(p: Placed, o: Vector3, dir: Vector3, far: number): boolean {
  rc.set(o, dir);
  rc.far = far;
  return rc.intersectObjects(p.rock, false).some((h) => h.distance > 1e-4);
}


describe('the shipped kits load as the game loads them (asset fix c)', () => {
  it('holds duplicate socket names under the two cores, as the asset lane builds it', async () => {
    for (const f of FORMATIONS) {
      const doc = await new WebIO().readBinary(new Uint8Array(readFileSync(new URL(`../../../../assets/refuges/${AUTHORED_IDS[f]}/high.glb`, import.meta.url))));
      expect(doc.getRoot().listNodes().filter((n) => n.getName() === 'socket_mouth_l')).toHaveLength(2);
    }
  });

  it('finds both cores’ own sockets in every tier: 4 m apart along x at y 0, left at the lower x', () => {
    for (const f of FORMATIONS)
      for (const t of TIERS)
        for (const c of KIT_CORES) {
          const s = KITS[f][t].rockKit.shapes[c]?.sockets;
          expect(s, `${f} ${t} ${c}`).toBeDefined();
          if (!s) continue;
          expect(s.r[0] - s.l[0]).toBeCloseTo(4, 1);
          expect(Math.abs(s.l[1])).toBeLessThanOrEqual(0.05);
          expect(Math.abs(s.r[1])).toBeLessThanOrEqual(0.05);
        }
  });
});

/** Per triangle of `g` (non-indexed walk of its index): the face normal and the UV-derivative tangent and bitangent. */
function frames(g: BufferGeometry): { n: Vector3; t: Vector3; b: Vector3 }[] {
  const p = g.getAttribute('position');
  const uv = g.getAttribute('uv');
  const idx = g.index;
  const count = idx ? idx.count : p.count;
  const out: { n: Vector3; t: Vector3; b: Vector3 }[] = [];
  const v = [new Vector3(), new Vector3(), new Vector3()];
  const w = [new Vector2(), new Vector2(), new Vector2()];
  for (let i = 0; i + 2 < count; i += 3) {
    for (let k = 0; k < 3; k++) {
      const j = idx ? idx.getX(i + k) : i + k;
      (v[k] as Vector3).fromBufferAttribute(p, j);
      (w[k] as Vector2).set(uv.getX(j), uv.getY(j));
    }
    const [a, b, c] = v as [Vector3, Vector3, Vector3];
    const [ua, ub, uc] = w as [Vector2, Vector2, Vector2];
    const e1 = b.clone().sub(a);
    const e2 = c.clone().sub(a);
    const d1 = ub.clone().sub(ua);
    const d2 = uc.clone().sub(ua);
    const r = d1.x * d2.y - d2.x * d1.y;
    if (Math.abs(r) < 1e-10 || e1.clone().cross(e2).length() < 1e-10) {
      out.push({ n: new Vector3(), t: new Vector3(), b: new Vector3() });
      continue;
    }
    out.push({
      n: e1.clone().cross(e2).normalize(),
      t: e1.clone().multiplyScalar(d2.y).sub(e2.clone().multiplyScalar(d1.y)).divideScalar(r).normalize(),
      b: e2.clone().multiplyScalar(d1.x).sub(e1.clone().multiplyScalar(d2.x)).divideScalar(r).normalize(),
    });
  }
  return out;
}
const reflect = (v: Vector3): Vector3 => new Vector3(-v.x, v.y, v.z);

const FRAG = 'void main() {\n#include <map_fragment>\n#include <emissivemap_fragment>\nvec3 outgoingLight = vec3(0.0);\n#include <fog_fragment>\n}';

describe('the kit draws in the scenery’s look, as the procedural rock (decision 49)', () => {
  it('takes the scenery’s full depth fog and none of the actor rim or lift', () => {
    for (const f of FORMATIONS) {
      const slot = new Group();
      const d = DEFS[f][0] as RefugeDefOf<'rock'>;
      const inst = KITS[f].high.rockKit.place(slot, { def: d, detail: 'high', actorBase: 1.9, footAt: flat(d) });
      const m = slot.children.find((o): o is InstancedMesh => o instanceof InstancedMesh)?.material as MeshLambertMaterial;
      const shader = { uniforms: {}, vertexShader: '#include <project_vertex>', fragmentShader: FRAG };
      m.onBeforeCompile(shader as never, undefined as never);
      expect(shader.fragmentShader).not.toMatch(/erRim|uLift\b/);
      expect(shader.fragmentShader).toMatch(/float erF = min\(/);
      inst?.dispose();
    }
  });

  it('pulls only the knoll’s turf toward the meadow and fills its shade (decision 51), leaving the pile’s stone and moss as authored', () => {
    for (const f of FORMATIONS) {
      const slot = new Group();
      const d = DEFS[f][0] as RefugeDefOf<'rock'>;
      const inst = KITS[f].high.rockKit.place(slot, { def: d, detail: 'high', actorBase: 1.9, footAt: flat(d) });
      const m = slot.children.find((o): o is InstancedMesh => o instanceof InstancedMesh)?.material as MeshLambertMaterial;
      const shader = { uniforms: {} as Record<string, unknown>, vertexShader: '#include <project_vertex>', fragmentShader: FRAG };
      m.onBeforeCompile(shader as never, undefined as never);
      const turf = f === 'knoll';
      expect('uMeadow' in shader.uniforms).toBe(turf);
      expect(/mix\(c, uMeadow/.test(shader.fragmentShader)).toBe(turf);
      expect(/indirectDiffuse \*= 1\.0 \+ \(uTurfFill/.test(shader.fragmentShader)).toBe(turf);
      expect(m.customProgramCacheKey()).toBe(turf ? 'er-rock-kit-turf' : 'er-rock-kit');
      inst?.dispose();
    }
  });
});

describe('mirrored wings light like the unmirrored ones (asset fix d, decision 36)', () => {
  it('draws a mirrored part whose surface frame is the reflection of the part’s: face normal, tangent, bitangent', () => {
    const g = partGeo('pile', 'trail_l');
    const a = frames(g);
    const m = frames(mirrorOf(g));
    let checked = 0;
    a.forEach((f, i) => {
      const h = m[i];
      if (!h || f.n.lengthSq() === 0) return;
      checked++;
      // The face (winding) normal, and the frame three.js derives from position and UV derivatives, reflect with x.
      expect(h.n.distanceTo(reflect(f.n))).toBeLessThan(1e-3);
      expect(h.t.distanceTo(reflect(f.t))).toBeLessThan(1e-3);
      expect(h.b.distanceTo(reflect(f.b))).toBeLessThan(1e-3);
    });
    expect(checked).toBeGreaterThan(100);
  });

  it('keeps each mirrored vertex normal on the outside of its face (winding reversed with the flip)', () => {
    const geos = new Group();
    KITS.knoll.medium.instantiate(geos);
    for (const mesh of geos.children) {
      const g = mirrorOf((mesh as Mesh).geometry as BufferGeometry);
      const n = g.getAttribute('normal');
      const idx = g.index;
      const f = frames(g);
      let agree = 0;
      let total = 0;
      f.forEach((fr, i) => {
        if (fr.n.lengthSq() === 0 || !idx) return;
        const vn = new Vector3().fromBufferAttribute(n, idx.getX(i * 3));
        total++;
        if (vn.dot(fr.n) > 0) agree++;
      });
      expect(agree / total).toBeGreaterThan(0.95);
    }
  });

  it('flips a vertex tangent’s handedness with the mirror, so the normal map’s bitangent reflects too', () => {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute([0, 0, 0, 1, 0, 0.2, 0, 1, 0.1, 1, 1, 0.4], 3));
    g.setAttribute('normal', new Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
    g.setAttribute('uv', new Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2));
    g.setIndex([0, 1, 2, 2, 1, 3]);
    g.computeTangents();
    const m = mirrorOf(g);
    const T = g.getAttribute('tangent');
    const Tm = m.getAttribute('tangent');
    const N = g.getAttribute('normal');
    const Nm = m.getAttribute('normal');
    for (let i = 0; i < T.count; i++) {
      const t = new Vector3().fromBufferAttribute(T, i);
      const n = new Vector3().fromBufferAttribute(N, i);
      const tm = new Vector3().fromBufferAttribute(Tm, i);
      const nm = new Vector3().fromBufferAttribute(Nm, i);
      const b = n.clone().cross(t).multiplyScalar(T.getW(i));
      const bm = nm.clone().cross(tm).multiplyScalar(Tm.getW(i));
      expect(tm.distanceTo(reflect(t))).toBeLessThan(1e-6);
      expect(bm.distanceTo(reflect(b))).toBeLessThan(1e-6);
    }
  });
});

const LEVEL = new Vector3(0, 0, 1);
const VIEW = new Vector3(0, ROCK_SHELTER_3D.VIEW_RISE, 1).normalize();
const from = new Vector3();
const toward = new Vector3();
/** Looking in along −`look` through (`x`, `y`) on the face line: does the sight line reach `reach` m into the crack unblocked? */
function seesIn(p: Placed, x: number, y: number, look = LEVEL, reach = 0.8): boolean {
  from.set(x, y, O.FACE_Z).addScaledVector(look, 3);
  rc.set(from, toward.copy(look).negate());
  rc.far = 3 + reach / look.z;
  return !rc.intersectObjects(p.rock, false).length;
}
/** The opening's span at height `y` on the face line seen along `look`, out from the mouth's middle `m`; null where closed. */
function gapAt(p: Placed, y: number, m: number, look = LEVEL, reach = 0.8): [number, number] | null {
  const step = 0.05;
  let c = Number.NaN;
  for (let dx = 0; dx <= 2.5 && Number.isNaN(c); dx += step)
    for (const x of [m - dx, m + dx]) if (Number.isNaN(c) && seesIn(p, x, y, look, reach)) c = x;
  if (Number.isNaN(c)) return null;
  let l = c;
  let r = c;
  while (seesIn(p, l - step, y, look, reach) && l > m - 6) l -= step;
  while (seesIn(p, r + step, y, look, reach) && r < m + 6) r += step;
  return [l, r];
}
/** The opening's apex face-on: the highest height over the floor the mouth's middle metre still sees in. */
function gapApex(p: Placed, floor: number, m: number): number {
  let y = floor + 0.1;
  while (y < floor + O.TOP_M && [-0.5, -0.25, 0, 0.25, 0.5].some((dx) => seesIn(p, m + dx, y + 0.05))) y += 0.05;
  return y - floor;
}

describe('the followers fit the authored opening (pm 10)', () => {
  const out = new Vector3(0, ROCK_SHELTER_3D.VIEW_RISE, 1).normalize();
  const LINES: Species[][] = [
    ['rabbit'],
    ['rabbit', 'deer', 'rabbit', 'owlet'],
    ['rabbit', 'rabbit', 'rabbit', 'rabbit', 'deer', 'deer', 'deer', 'owlet', 'owlet', 'rabbit', 'rabbit', 'deer'],
  ];
  for (const f of FORMATIONS)
    it(`lets the camera see every sheltered head in the ${f}: lines of 1, 4 and 12, every tier and actor scale`, () => {
      const hidden: string[] = [];
      const slots: RockSlot[] = [];
      for (const t of TIERS)
        for (const base of BASES)
          for (const d of DEFS[f]) {
            const p = place(f, t, d, base);
            const scale = base / RENDER3D.ACTOR_SCALE;
            const floor = crackFloor(d, flat(d));
            for (const kinds of LINES) {
              planRockSlots(d, kinds, slots, scale, base);
              kinds.forEach((k, i) => {
                const s = slots[i] as RockSlot;
                const eye = new Vector3(s.x, floor + s.rise + ROCK_SHELTER_3D.HEAD[k] * scale, s.z);
                if (blocked(p, eye, out, 12)) hidden.push(`${t} ×${base} rock ${d.id} line ${kinds.length} ${k} row ${s.row}`);
              });
            }
            p.inst.dispose();
          }
      expect(hidden).toEqual([]);
    }, 300_000);

  it('opens the pile’s gap at least PILE_GAP_FOX drawn fox heights at every actor scale', () => {
    const low: string[] = [];
    for (const t of TIERS)
      for (const base of BASES)
        for (const d of DEFS.pile) {
          const p = place('pile', t, d, base);
          const floor = crackFloor(d, flat(d));
          const m = (d.shelter.x0 + d.shelter.x1) / 2;
          const apex = gapApex(p, floor, m);
          if (apex < O.PILE_GAP_FOX * O.FOX_M * base) low.push(`${t} ×${base} rock ${d.id}: ${apex.toFixed(2)} m`);
          p.inst.dispose();
        }
    expect(low).toEqual([]);
  }, 120_000);
});

describe('the dressing fits the authored interior (pm 18)', () => {
  it('darkens the knoll’s mouth to a pointed arch inside its walls, fading out to them (decision 50)', () => {
    const bad: string[] = [];
    let rings = 0;
    for (const t of ['high', 'low'] as const)
      for (const base of [1, 2.2])
        for (const d of DEFS.knoll) {
          const p = place('knoll', t, d, base);
          const g = p.veil.geometry;
          const pos = g.getAttribute('position');
          const col = g.getAttribute('color');
          const cores = (g.userData.cores ?? []) as [number, number][];
          // No measured crack (a Low tier's coarse shell): M9.98's veil, already pointed, with no floor quads.
          const fallback = !cores.length && g.userData.flatFrom === pos.count;
          if (!fallback && (!cores.length || !col)) bad.push(`${t} ×${base} rock ${d.id}: no dark core`);
          for (const [a, b] of cores) {
            rings++;
            const n = b - a;
            const where = `${t} ×${base} rock ${d.id} z ${pos.getZ(a).toFixed(2)}`;
            const ys = [...Array(n).keys()].map((i) => pos.getY(a + i));
            const lo = Math.min(...ys);
            const hi = Math.max(...ys);
            let coreW = 0;
            let ringW = 0;
            for (let i = 0; i < n; i++) {
              const [cx, cy, rx, ry] = [pos.getX(a + i), pos.getY(a + i), pos.getX(b + i), pos.getY(b + i)];
              if (col && (col.getW(a + i) !== 1 || col.getW(b + i) !== 0)) bad.push(`${where}: point ${i} doesn't fade dark → clear`);
              if (Math.abs(cy - ry) > 1e-6) bad.push(`${where}: point ${i} off its wall's height`);
              // Left half (before the apex) stays right of its wall, the right half left of it.
              const left = i < (n - 1) / 2;
              if (i !== (n - 1) / 2 && (left ? cx < rx - 1e-6 : cx > rx + 1e-6)) bad.push(`${where}: point ${i} past its wall`);
              // Its width at this height: to the right wall's point at the same height (the ring is symmetric in index).
              if (left && cy > lo + (2 / 3) * (hi - lo)) {
                coreW += pos.getX(a + n - 1 - i) - cx;
                ringW += pos.getX(b + n - 1 - i) - rx;
              }
            }
            // The front ring draws the mouth's shape; deeper ones narrow with the tunnel anyway.
            const front = Math.max(...cores.map(([c]) => pos.getZ(c)));
            if (pos.getZ(a) === front && !(coreW < 0.8 * ringW)) bad.push(`${where}: upper third ${coreW.toFixed(2)} m not pointed inside ${ringW.toFixed(2)} m`);
          }
          p.inst.dispose();
        }
    expect(rings).toBeGreaterThan(0);
    expect(bad.slice(0, 12)).toEqual([]);
  }, 120_000);

  const view = VIEW;
  const back = new Vector3(0, 0, -1);
  const DOWN = new Vector3(0, -1, 0);
  const ahead = VIEW.clone().negate();
  const GROUND_BEHIND = 3;
  // The floor veil's corners sit in the walls' feet; within this of the trail they lie on the ground.
  const FLOOR_NEAR = 0.25;
  for (const f of FORMATIONS)
    it(`hangs the ${f}’s veils inside its opening as the camera sees it, in front of rock (High and Low, ×1 and ×2.2)`, () => {
      const outside: string[] = [];
      let veils = 0;
      for (const t of ['high', 'low'] as const)
        for (const base of [1, 2.2])
          for (const d of DEFS[f]) {
            const p = place(f, t, d, base);
            const floor = crackFloor(d, flat(d));
            const pos = p.veil.geometry.getAttribute('position');
            const v = new Vector3();
            const at = new Vector3();
            const gaps = new Map<string, [number, number] | null>();
            // The opening as the camera sees it to the vertex's depth: the face-line points it looks in through that deep,
            // joined to the mouth's middle (a crevice elsewhere, or past the rock's end, isn't the opening).
            const gap = (y: number, depth: number): [number, number] | null => {
              const k = `${Math.round(y * 50)} ${Math.round(depth * 10)}`;
              if (!gaps.has(k)) gaps.set(k, gapAt(p, Math.round(y * 50) / 50, (d.shelter.x0 + d.shelter.x1) / 2, VIEW, Math.round(depth * 10) / 10 - 0.1));
              return gaps.get(k) ?? null;
            };
            const cores = (p.veil.geometry.userData.cores ?? []) as [number, number][];
            for (let i = 0; i < pos.count; i++) {
              // A dark core lies inside its ring's outline (tested with `pointedRing`): the outline bounds the veil.
              if (cores.some(([a, b]) => i >= a && i < b)) continue;
              v.fromBufferAttribute(pos, i);
              // Under the trail the ground hides it.
              if (v.y < floor) continue;
              veils++;
              const where = `${t} ×${base} rock ${d.id} (${v.x.toFixed(2)}, ${v.y.toFixed(2)}, ${v.z.toFixed(2)})`;
              // The floor veil lies on the crack's floor: the floor (rock or ground) is behind it, below.
              const flat = i >= (p.veil.geometry.userData.flatFrom ?? pos.count);
              // Behind a standing veil: rock straight back, or along the camera's sight line rock or the crack's own ground
              // within `GROUND_BEHIND` m (a low tunnel at the back shows the ground, never the sky).
              const ground = view.y > 0 && (v.y - floor) / view.y <= GROUND_BEHIND;
              const backed = flat ? blocked(p, v, DOWN, 25) || v.y - floor <= FLOOR_NEAR : blocked(p, v, back, 25) || blocked(p, v, ahead, 25) || ground;
              if (!backed) outside.push(`${where}: nothing behind it${flat ? ' (floor veil)' : ''}`);
              if (blocked(p, v, view, 25)) continue;
              // Seen: its sight line must leave through the mouth's own opening (not a crevice, nor past the rock's end).
              at.copy(v).addScaledVector(view, (O.FACE_Z - v.z) / view.z);
              const depth = O.FACE_Z - v.z;
              const pad = ROCK_KIT_3D.VEIL_INTO + 0.05;
              const within = (y: number): boolean => {
                const g = gap(y, depth);
                return !!g && at.x >= g[0] - pad && at.x <= g[1] + pad;
              };
              // Joined to the mouth's row there, or through open sight lines (a pocket in a lumpy roof) to a point that is:
              // a flood over a 5 cm grid of the face line, bounded.
              let joined = within(at.y);
              const reach = Math.round(depth * 10) / 10 - 0.1;
              const seen = new Set<string>();
              const queue: [number, number][] = [[0, 0]];
              while (!joined && queue.length && seen.size < 400) {
                const [i, j] = queue.shift() ?? [0, 0];
                const key = `${i} ${j}`;
                if (seen.has(key)) continue;
                seen.add(key);
                const x = at.x + i * 0.05;
                const y = at.y + j * 0.05;
                if (!seesIn(p, x, y, VIEW, reach)) continue;
                const g = gap(y, depth);
                if (g && x >= g[0] && x <= g[1]) joined = true;
                queue.push([i - 1, j], [i + 1, j], [i, j - 1], [i, j + 1]);
              }
              const g = gap(at.y, depth);
              if (!joined) outside.push(`${where}: seen at x ${at.x.toFixed(2)}, y ${at.y.toFixed(2)} outside the opening ${g?.map((x) => x.toFixed(2)) ?? 'none'}`);
            }
            p.inst.dispose();
          }
      expect(veils).toBeGreaterThan(0);
      expect(outside.length, outside.slice(0, 12).join('\n')).toBe(0);
    }, 300_000);

  it('hangs a veil in front of every deeper row (B, C), so the dark interior holds in both formations', () => {
    const out = new Vector3(0, ROCK_SHELTER_3D.VIEW_RISE, 1).normalize();
    const kinds: Species[] = ['rabbit', 'rabbit', 'rabbit', 'rabbit', 'deer', 'deer', 'deer', 'deer', 'rabbit', 'rabbit', 'rabbit'];
    const slots: RockSlot[] = [];
    const misses: string[] = [];
    for (const f of FORMATIONS)
      for (const base of BASES)
        for (const d of DEFS[f]) {
          const p = place(f, 'medium', d, base);
          const floor = crackFloor(d, flat(d));
          planRockSlots(d, kinds, slots, base / RENDER3D.ACTOR_SCALE, base);
          for (const s of slots.slice(0, kinds.length).filter((s) => s.row === 1 || s.row === 2)) {
            rc.set(new Vector3(s.x, floor + s.rise + 0.25, s.z), out);
            rc.far = 10;
            if (!rc.intersectObject(p.veil, false).length) misses.push(`${f} ×${base} rock ${d.id} row ${s.row} dx ${(s.x - d.shelter.x0).toFixed(2)}`);
          }
          p.inst.dispose();
        }
    expect(misses).toEqual([]);
  }, 120_000);

  it('spreads the worn patch over the whole mouth', () => {
    for (const f of FORMATIONS)
      for (const d of DEFS[f]) {
        const p = place(f, 'low', d, 1.9);
        p.worn.geometry.computeBoundingBox();
        const box = p.worn.geometry.boundingBox;
        expect(box?.min.x).toBeLessThanOrEqual(d.shelter.x0);
        expect(box?.max.x).toBeGreaterThanOrEqual(d.shelter.x1);
        p.inst.dispose();
      }
  });
});

const parts = new Map<string, BufferGeometry>();
/** The shipped part's geometry (High), as the kit's debug copy draws it: one mesh per declared part, in order. */
function partGeo(f: RockFormation, part: string): BufferGeometry {
  const key = `${f}:${part}`;
  let g = parts.get(key);
  if (!g) {
    const all = new Group();
    KITS[f].high.instantiate(all);
    const i = (authoredEntry(f).parts ?? []).indexOf(part as never);
    g = (all.children[i] as Mesh).geometry as BufferGeometry;
    parts.set(key, g);
  }
  return g;
}

/** The placed piece's drawn top over world x in [a, b]: the highest of its vertices there. */
function topIn(f: RockFormation, pl: KitPlacement, a: number, b: number): number {
  const p = partGeo(f, pl.part).getAttribute('position');
  const m = new Matrix4().fromArray(pl.matrix);
  const v = new Vector3();
  let top = -Infinity;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).applyMatrix4(m);
    if (v.x >= a && v.x <= b) top = Math.max(top, v.y);
  }
  return top;
}

describe('the pile’s staircase (design-spec §2.1, decision 25 deferred to the real kit)', () => {
  it('descends outward on the drawn silhouette: each wing’s inner end at most 10 % over its neighbour’s outer end', () => {
    const rises: string[] = [];
    for (const base of BASES)
      for (const d of DEFS.pile) {
        const a = assembleRock(d, 'high', base, KITS.pile.high.rockKit.shapes, flat(d));
        if (!a) throw new Error(`rock ${d.id}`);
        for (const side of [-1, 1] as const) {
          const chain = [a.placements[0] as KitPlacement, ...a.placements.filter((p) => p.side === side)];
          for (let i = 1; i < chain.length; i++) {
            const inner = chain[i - 1] as KitPlacement;
            const w = chain[i] as KitPlacement;
            // The join: the wing's first metre past it, and its neighbour's last metre before it.
            const join = side < 0 ? w.x1 : w.x0;
            const wingIn = side < 0 ? topIn('pile', w, join - 1.5, join) : topIn('pile', w, join, join + 1.5);
            const nbOut = side < 0 ? topIn('pile', inner, inner.x0, inner.x0 + 1.5) : topIn('pile', inner, inner.x1 - 1.5, inner.x1);
            const base0 = d.waterY;
            const over = wingIn - base0 - (ROCK_KIT_3D.STAIR_RISE * (nbOut - base0) + 0.05);
            // Strict since asset round 3 (decision 67): no joint rises over `STAIR_RISE`.
            if (over > 0) {
              rises.push(`×${base} rock ${d.id} side ${side} ${w.part}: ${(wingIn - base0).toFixed(2)} over ${inner.part} ${(nbOut - base0).toFixed(2)}`);
            }
            if (w.top > inner.top + 0.05) rises.push(`×${base} rock ${d.id} side ${side} ${w.part} stands over ${inner.part}`);
          }
        }
      }
    expect(rises).toEqual([]);
  }, 120_000);
});

describe('the knoll’s shoulders meet its core’s end (decision 43, asset request g)', () => {
  it('sinks a shoulder about a quarter on core_low, within WING_BURY, its inner end no higher than the core’s end', () => {
    const sinks: Record<string, number[]> = { core_low: [], core_tall: [] };
    const bad: string[] = [];
    const shapes = KITS.knoll.high.rockKit.shapes;
    for (const base of BASES)
      for (const d of DEFS.knoll) {
        const a = assembleRock(d, 'high', base, shapes, flat(d));
        if (!a) throw new Error(`rock ${d.id}`);
        const core = a.placements[0] as KitPlacement;
        const cs = shapes[core.part];
        for (const w of a.placements.filter((p) => p.part.startsWith('shoulder'))) {
          const p = shapes[w.part];
          if (!p?.ends || !cs?.ends) throw new Error('no ends');
          const h = w.sy * (p.max[1] - p.min[1]);
          const sink = (d.waterY - ROCK_KIT_3D.SINK - w.y) / h;
          sinks[core.part]?.push(sink);
          if (sink > ROCK_KIT_3D.WING_BURY + 1e-6) bad.push(`×${base} rock ${d.id} ${w.part} sunk ${sink.toFixed(2)}`);
          const innerAtMax = w.side < 0 === !w.mirrored;
          const inTop = w.y + w.sy * ((innerAtMax ? p.ends[1] : p.ends[0]) - p.min[1]);
          const coreEnd = core.matrix[13]! + core.sy * (w.side < 0 ? cs.ends[0] : cs.ends[1]);
          if (inTop > coreEnd + 0.05) bad.push(`×${base} rock ${d.id} ${w.part} inner ${inTop.toFixed(2)} over core end ${coreEnd.toFixed(2)}`);
        }
      }
    expect(bad).toEqual([]);
    const mean = (a: number[]): number => a.reduce((s, v) => s + v, 0) / a.length;
    expect(sinks.core_low?.length).toBeGreaterThan(0);
    expect(mean(sinks.core_low as number[])).toBeGreaterThan(0.18);
    expect(mean(sinks.core_low as number[])).toBeLessThanOrEqual(ROCK_KIT_3D.WING_BURY);
    if (sinks.core_tall?.length) expect(mean(sinks.core_tall)).toBeLessThan(0.1);
  }, 120_000);
});

const place0 = (f: RockFormation, t: (typeof TIERS)[number], d: RefugeDefOf<'rock'>, base: number): KitPlacement | undefined =>
  assembleRock(d, t, base, KITS[f][t].rockKit.shapes, flat(d))?.placements[0];

describe('no background through the opening at 0 and ±35° yaw (design-spec §1.2 and checklist 3, asset request j)', () => {
  // The camera's rise, swung about y; a sight line in through the mouth must end on rock, never on what lies behind.
  const look = (deg: number): Vector3 => {
    const a = (deg * Math.PI) / 180;
    return new Vector3(Math.sin(a), ROCK_SHELTER_3D.VIEW_RISE, Math.cos(a)).normalize();
  };
  for (const f of FORMATIONS)
    it(`ends every sight line through the ${f}’s mouth on rock, every tier, ×1.9 and ×2.2`, () => {
      const through: string[] = [];
      let rays = 0;
      for (const t of TIERS)
        for (const base of [1.9, 2.2])
          for (const d of DEFS[f]) {
            const p = place(f, t, d, base);
            const [l, r] = p.inst.mouth ?? [d.shelter.x0, d.shelter.x1];
            const floor = crackFloor(d, flat(d));
            const core = KITS[f][t].rockKit.shapes[p.inst.mouth ? (place0(f, t, d, base) as KitPlacement).part : 'core_tall'];
            const c0 = place0(f, t, d, base) as KitPlacement;
            const back = O.FACE_Z - ((c0.matrix[14] ?? 0) + c0.sz * (core?.min[2] ?? 0));
            for (const deg of [-35, 0, 35]) {
              const v = look(deg);
              for (let x = l + 0.2; x <= r - 0.2; x += 0.4)
                for (let y = floor + 0.2; y <= floor + 3; y += 0.4) {
                  // Only where the face-on camera sees into the crack: the opening itself.
                  if (!seesIn(p, x, y)) continue;
                  rays++;
                  from.set(x, y, O.FACE_Z).addScaledVector(v, 20);
                  if (blocked(p, from, toward.copy(v).negate(), 60)) continue;
                  // Missing every piece, the line ends on the ground: under the rock (inside its back) that is the
                  // cave's floor, which a veil must hold dark; past the back it is the world behind.
                  const dg = ((y - d.waterY) / v.y) * v.z;
                  rc.set(from, toward);
                  rc.far = 60;
                  const veiled = rc.intersectObject(p.veil, false).length > 0;
                  if (dg > back || !veiled)
                    through.push(`${t} ×${base} rock ${d.id} ${deg}° (${x.toFixed(1)}, ${(y - floor).toFixed(1)}): ground ${dg.toFixed(1)} m in${veiled ? '' : ', unveiled'}`);
                }
            }
            p.inst.dispose();
          }
      expect(rays).toBeGreaterThan(100);
      expect(through.slice(0, 12)).toEqual([]);
    }, 300_000);
});

describe('the assembled refuge budget (decision 33, asset fix e)', () => {
  it('assembles every plannable rock of both kits within 4,000 / 2,400 / 1,200 triangles at every actor scale', () => {
    const budget = { high: 4000, medium: 2400, low: 1200 };
    for (const f of FORMATIONS)
      for (const t of TIERS)
        for (const base of BASES)
          for (const d of DEFS[f]) {
            const a = assembleRock(d, t, base, KITS[f][t].rockKit.shapes, flat(d));
            if (a) expect(a.triangles, `${f} ${t} ×${base} rock ${d.id}`).toBeLessThanOrEqual(budget[t]);
          }
  });
});

/** Every integer span and mouth inset the sim can plan, heights 4–8 and depths 6–12, the seed moved on until the rock draws as `f`. */
function gridOf(f: RockFormation): RefugeDefOf<'rock'>[] {
  const out: RefugeDefOf<'rock'>[] = [];
  for (let span = 20; span <= 30; span++)
    for (let inset = 6; inset <= span - 10; inset++)
      for (const h of [4, 5.5, 7, 8])
        for (const depth of [6, 9, 12]) {
          let seed = span * 131 + inset * 17 + h * 7 + depth;
          while (rockFormation(rock(0, span, inset, h, depth, seed)) !== f) seed++;
          out.push(rock(600, span, inset, h, depth, seed));
        }
  return out;
}

/** The rocks the sim actually plans over seeds 1–30 to 6 km (continuous heights and depths). */
const SIM_ROCKS: RefugeDefOf<'rock'>[] = Array.from({ length: 30 }, (_, i) => {
  const w = new World({ seed: i + 1 });
  w.terrain.ensure(6000);
  return w.terrain.refuges.filter((d): d is RefugeDefOf<'rock'> => d.kind === 'rock');
}).flat();

describe('M9.982 QA: the assembled budget over every plannable rock (pm 15)', () => {
  it.each(FORMATIONS)('builds every integer span × mouth inset × mass of the %s, and every rock seeds 1–30 plan, within 4,000 / 2,400 / 1,200 at every scale', (f) => {
    const budget = { high: 4000, medium: 2400, low: 1200 };
    const defs = [...gridOf(f), ...SIM_ROCKS.filter((d) => rockFormation(d) === f)];
    expect(defs.length).toBeGreaterThan(1000);
    const bad: string[] = [];
    for (const t of TIERS)
      for (const base of BASES)
        for (const d of defs) {
          const a = assembleRock(d, t, base, KITS[f][t].rockKit.shapes, flat(d));
          const at = `${t} ×${base} span ${d.x1 - d.x0} inset ${d.shelter.x0 - d.x0} ${d.mass.height}×${d.mass.depth} seed ${d.mass.seed}`;
          if (!a) bad.push(`${at}: not built`);
          else if (a.triangles > budget[t]) bad.push(`${at}: ${a.triangles}`);
        }
    expect(bad.slice(0, 12)).toEqual([]);
  }, 120_000);
});

describe('M9.982 QA: the shipped tiers are the same design, lighter (pm 7)', () => {
  it.each(FORMATIONS)('keeps the %s’s parts and mouth sockets within ±0.02 m across tiers, triangles High ≥ Medium > Low', (f) => {
    const shapes = TIERS.map((t) => KITS[f][t].rockKit.shapes);
    const names = Object.keys(shapes[0] ?? {}).sort();
    for (const s of shapes) expect(Object.keys(s).sort()).toEqual(names);
    for (const name of names) {
      const hi = shapes[0]?.[name as keyof (typeof shapes)[0]]?.sockets;
      for (const s of shapes.slice(1)) {
        const lo = s[name as keyof typeof s]?.sockets;
        expect(!!lo, `${f} ${name}`).toBe(!!hi);
        if (!hi || !lo) continue;
        for (const k of ['l', 'r'] as const) for (let i = 0; i < 3; i++) expect(Math.abs((lo[k][i] ?? 0) - (hi[k][i] ?? 0)), `${f} ${name} ${k}[${i}]`).toBeLessThanOrEqual(0.02);
      }
    }
    const tris = TIERS.map((t) => KITS[f][t].stats.triangles);
    expect(tris[0]).toBeGreaterThanOrEqual(tris[1] ?? 0);
    expect(tris[1]).toBeGreaterThan(tris[2] ?? 0);
  });
});

describe('M9.982 QA: texture memory and texel density (pm 42, 35)', () => {
  it('keeps each formation’s two maps within 11.2 / 2.8 / 0.7 MB (side² × 4 B × 4/3 for mips) at High / Medium / Low', async () => {
    const cap = { high: 11.2e6, medium: 2.8e6, low: 0.7e6 };
    for (const f of FORMATIONS)
      for (const t of TIERS) {
        const doc = await new WebIO().readBinary(new Uint8Array(readFileSync(new URL(`../../../../assets/refuges/${AUTHORED_IDS[f]}/${t}.glb`, import.meta.url))));
        const sizes = doc
          .getRoot()
          .listTextures()
          .map((x): [number, number] => {
            const wh = ImageUtils.getSize(x.getImage() as Uint8Array, x.getMimeType());
            return wh ? [wh[0], wh[1]] : [0, 0];
          });
        expect(sizes, `${f} ${t}`).toHaveLength(2);
        const bytes = sizes.reduce((a, [w, h]) => a + ((w * h * 4 * 4) / 3), 0);
        expect(bytes, `${f} ${t}`).toBeLessThanOrEqual(cap[t]);
      }
  });

  /** √(uv area ÷ world area) over an instance's triangles: texels per metre, up to the texture side. */
  function density(mesh: InstancedMesh, i: number): number {
    const g = mesh.geometry;
    const pos = g.getAttribute('position') as BufferAttribute;
    const uv = g.getAttribute('uv') as BufferAttribute;
    const idx = g.index;
    const m = new Matrix4();
    mesh.getMatrixAt(i, m);
    const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()];
    const [ua, ub, uc] = [new Vector2(), new Vector2(), new Vector2()];
    let world = 0;
    let tex = 0;
    const n = idx ? idx.count : pos.count;
    for (let k = 0; k < n; k += 3) {
      const [i0, i1, i2] = [0, 1, 2].map((o) => (idx ? idx.getX(k + o) : k + o)) as [number, number, number];
      a.fromBufferAttribute(pos, i0).applyMatrix4(m);
      b.fromBufferAttribute(pos, i1).applyMatrix4(m);
      c.fromBufferAttribute(pos, i2).applyMatrix4(m);
      world += b.clone().sub(a).cross(c.clone().sub(a)).length() / 2;
      ua.fromBufferAttribute(uv, i0);
      ub.fromBufferAttribute(uv, i1);
      uc.fromBufferAttribute(uv, i2);
      tex += Math.abs((ub.x - ua.x) * (uc.y - ua.y) - (uc.x - ua.x) * (ub.y - ua.y)) / 2;
    }
    return Math.sqrt(tex / world);
  }

  it.each(FORMATIONS)('keeps every placed piece of the %s within ±25 % of its core’s texel density (High, ×1.9)', (f) => {
    const off: string[] = [];
    for (const d of DEFS[f]) {
      const p = place(f, 'high', d, 1.9);
      const all = p.rock.flatMap((mesh) => Array.from({ length: mesh.count }, (_, i) => ({ name: mesh.name, at: density(mesh, i) })));
      const core = all.find((x) => /core/.test(x.name));
      expect(core, `${f} rock ${d.id}: a core`).toBeDefined();
      for (const x of all) {
        const r = x.at / (core?.at ?? 1);
        if (r < 0.75 || r > 1.25) off.push(`rock ${d.id} ${x.name}: ${r.toFixed(2)}× the core`);
      }
      p.inst.dispose();
    }
    expect(off.slice(0, 12)).toEqual([]);
  });
});

describe('M9.982 decision 64: core_low at the game’s actor scales', () => {
  /** The rocks the sim plans over seeds 1–50 to 6 km, as the architect's target counts them. */
  const PLAN50: RefugeDefOf<'rock'>[] = Array.from({ length: 50 }, (_, i) => {
    const w = new World({ seed: i + 1 });
    w.terrain.ensure(6000);
    return w.terrain.refuges.filter((d): d is RefugeDefOf<'rock'> => d.kind === 'rock');
  }).flat();
  const coreOf = (d: RefugeDefOf<'rock'>, t: (typeof TIERS)[number], base: number): string | undefined => {
    const f = rockFormation(d);
    return assembleRock(d, t, base, KITS[f][t].rockKit.shapes, flat(d))?.placements.find((p) => p.part.startsWith('core_'))?.part;
  };
  const share = (defs: RefugeDefOf<'rock'>[], base: number): number => defs.filter((d) => coreOf(d, 'high', base) === 'core_low').length / defs.length;

  it('gives core_low to 30–60 % of the rocks seeds 1–50 plan to 6 km at desktop scale (×1.9), and to a fifth or more of each formation', () => {
    expect(share(PLAN50, 1.9)).toBeGreaterThanOrEqual(0.3);
    expect(share(PLAN50, 1.9)).toBeLessThanOrEqual(0.6);
    for (const f of FORMATIONS) expect(share(PLAN50.filter((d) => rockFormation(d) === f), 1.9), f).toBeGreaterThanOrEqual(0.2);
  }, 60_000);

  it('picks each rock’s core the same on every tier, at every actor scale', () => {
    const differ: string[] = [];
    for (const base of BASES)
      for (const d of [...PLAN50, ...DEFS.pile, ...DEFS.knoll]) {
        const cores = TIERS.map((t) => coreOf(d, t, base));
        if (new Set(cores).size > 1) differ.push(`×${base} ${rockFormation(d)} ${d.mass.height.toFixed(2)} m seed ${d.mass.seed}: ${cores.join('/')}`);
      }
    expect(differ.slice(0, 8)).toEqual([]);
  }, 60_000);

  // M9.985 QA: the rule reads the tier's own core_low shape (sockets and height differ by centimetres), so a rock
  // right at the reach or mass threshold could flip core between tiers, and a tier change would swap its silhouette.
  it('picks the same core on every tier for rocks swept finely across the mass and reach thresholds, at every actor scale', () => {
    const differ: string[] = [];
    for (const f of FORMATIONS)
      for (const d0 of DEFS[f].slice(0, 4))
        for (let h = 2; h <= ROCK_KIT_3D.LOW_MASS_M + 0.5; h += 0.025)
          for (const wide of [0.9, 1, 1.1]) {
            const mid = (d0.shelter.x0 + d0.shelter.x1) / 2;
            const half = ((d0.shelter.x1 - d0.shelter.x0) / 2) * wide;
            const d: RefugeDefOf<'rock'> = { ...d0, mass: { ...d0.mass, height: h }, shelter: { ...d0.shelter, x0: mid - half, x1: mid + half } };
            for (const base of BASES) {
              const cores = TIERS.map((t) => coreOf(d, t, base));
              if (new Set(cores).size > 1) differ.push(`×${base} ${f} h ${h.toFixed(3)} w ${wide}: ${cores.join('/')}`);
            }
          }
    expect(differ.slice(0, 8)).toEqual([]);
  }, 120_000);

  it('assembles each rock identically however the tiers are visited (no state carried between assemblies)', () => {
    const run = (order: readonly (typeof TIERS)[number][]): string[] =>
      PLAN50.slice(0, 60).flatMap((d) => {
        const f = rockFormation(d);
        return order.map((t) => `${t}:${JSON.stringify(assembleRock(d, t, 1.9, KITS[f][t].rockKit.shapes, flat(d))?.placements)}`).sort();
      });
    expect(run([...TIERS].reverse())).toEqual(run(TIERS));
  }, 60_000);

  it('gives core_low only to a rock the planner made low (mass at most LOW_MASS_M)', () => {
    for (const d of PLAN50) {
      const f = rockFormation(d);
      const a = assembleRock(d, 'high', 1.9, KITS[f].high.rockKit.shapes, flat(d));
      if (a?.placements.find((p) => p.part.startsWith('core_'))?.part !== 'core_low') continue;
      expect(d.mass.height).toBeLessThanOrEqual(ROCK_KIT_3D.LOW_MASS_M);
    }
  }, 60_000);

  it('has core_low rocks of both formations at ×1.9 among the shelter grid, so the pm 10 rays, the veils and the ±35° see-through cover them', () => {
    for (const f of FORMATIONS) expect(DEFS[f].some((d) => coreOf(d, 'high', 1.9) === 'core_low'), f).toBe(true);
  });
});
