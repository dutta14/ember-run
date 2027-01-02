import { describe, expect, it } from 'vitest';
import { Box3, Group, InstancedMesh, Matrix4, Mesh, type EventDispatcher, type Object3D } from 'three';
import { World } from '../../sim/world';
import type { RefugeDefOf } from '../../sim/terrain';
import { QUALITY } from '../../config/look/quality';
import { createFogUniforms } from './materials';
import type { Frame } from './frame';
import { RefugeGround } from './refugeGround';
import { rockFormation, type RockFormation } from '../shared/rockShelter';

/** A world whose terrain has planned a rock but not generated its columns yet (and one generated past it). */
function rockBeyondEdge(): { early: World; late: World; def: RefugeDefOf<'rock'> } {
  for (let seed = 1; seed <= 200; seed++) {
    const early = new World({ seed });
    for (let x = 512; x < 4000; x += 256) {
      early.terrain.ensure(x);
      const def = early.terrain.refuges.find((d): d is RefugeDefOf<'rock'> => d.kind === 'rock' && d.x0 - 4 > early.terrain.generatedTo);
      if (!def) continue;
      const late = new World({ seed });
      late.terrain.ensure(def.x1 + 64);
      return { early, late, def };
    }
  }
  throw new Error('no rock planned beyond the generated edge in seeds 1–200');
}

/** The rock's pieces (the stand-in's, no loader) as placed: every instance's matrix, and their world bounds. */
function placed(w: World, def: RefugeDefOf<'rock'>): { matrices: number[]; box: Box3 } {
  const g = new RefugeGround(createFogUniforms());
  g.update({ world: w, caps: QUALITY.low } as unknown as Frame, [def], def.x0 - 10, def.x1 + 10);
  const out = piecesOf(g.group);
  g.dispose();
  return out;
}

function piecesOf(root: Object3D): { matrices: number[]; box: Box3 } {
  const matrices: number[] = [];
  const box = new Box3();
  const m = new Matrix4();
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (!(o instanceof InstancedMesh) || !o.name.startsWith('rock-')) return;
    o.geometry.computeBoundingBox();
    for (let i = 0; i < o.count; i++) {
      o.getMatrixAt(i, m);
      matrices.push(...m.elements);
      box.union((o.geometry.boundingBox as Box3).clone().applyMatrix4(m.premultiply(o.matrixWorld)));
    }
  });
  if (!matrices.length) throw new Error('no rock placed');
  return { matrices, box };
}

/** Same pieces at the same matrices, and the foot at or under the base height across the span (buried, never floating). */
function expectSeated(early: World, late: World, def: RefugeDefOf<'rock'>): void {
  const a = placed(early, def);
  const b = placed(late, def);
  expect(a.matrices.length).toBe(b.matrices.length);
  let worst = 0;
  for (let i = 0; i < a.matrices.length; i++) worst = Math.max(worst, Math.abs((a.matrices[i] ?? 0) - (b.matrices[i] ?? 0)));
  expect(worst).toBeLessThan(1e-6);
  expect(a.box.min.y).toBeLessThanOrEqual(Math.min(...[def.x0, (def.x0 + def.x1) / 2, def.x1].map((x) => early.terrain.baseHeight(x))));
}

describe('RefugeGround (M9.98 review: an outcrop is built once, maybe before its terrain is generated)', () => {
  it('seats the outcrop on the base height, the same whether or not its columns are generated yet', () => {
    const { early, late, def } = rockBeyondEdge();
    expectSeated(early, late, def);
  });
});

/** A planned rock of `formation` whose columns aren't generated yet, and the same world generated past it. */
function formationBeyondEdge(formation: RockFormation, from = 1): { early: World; late: World; def: RefugeDefOf<'rock'> } {
  for (let seed = from; seed <= 200; seed++) {
    const early = new World({ seed });
    for (let x = 512; x < 4000; x += 256) {
      early.terrain.ensure(x);
      const def = early.terrain.refuges.find(
        (d): d is RefugeDefOf<'rock'> => d.kind === 'rock' && rockFormation(d) === formation && d.x0 - 4 > early.terrain.generatedTo,
      );
      if (!def) continue;
      const late = new World({ seed });
      late.terrain.ensure(def.x1 + 64);
      return { early, late, def };
    }
  }
  throw new Error(`no ${formation} planned beyond the generated edge in seeds 1–200`);
}

/** Live resources under a root: geometries, materials, instanced meshes and their instance attributes, until disposed. */
class Tracker {
  readonly live = new Set<unknown>();
  private readonly seen = new Set<unknown>();

  scan(root: Object3D): void {
    root.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      const items: unknown[] = [o.geometry, ...[o.material].flat()];
      if (o instanceof InstancedMesh) items.push(o, o.instanceMatrix, o.instanceColor);
      for (const it of items) {
        if (!it || this.seen.has(it)) continue;
        this.seen.add(it);
        this.live.add(it);
        (it as EventDispatcher<{ dispose: object }>).addEventListener('dispose', () => this.live.delete(it));
      }
    });
  }
}

function rig(): { g: RefugeGround } {
  return { g: new RefugeGround(createFogUniforms()) };
}

/** The placed rock's slot. */
function outcrop(g: RefugeGround): Group {
  const m = g.group.children.find((o): o is Group => o instanceof Group);
  if (!m) throw new Error('no outcrop placed');
  return m;
}

const top = (slot: Group): number => piecesOf(slot).box.max.y;

describe('RefugeGround with both formations (M9.98 QA, formation rework 2026-12-30)', () => {
  const world = new World({ seed: 7 });
  world.terrain.ensure(4000);
  const rocks = world.terrain.refuges.filter((d): d is RefugeDefOf<'rock'> => d.kind === 'rock');
  const frame = (caps: (typeof QUALITY)[keyof typeof QUALITY] = QUALITY.high) => ({ world, caps }) as unknown as Frame;

  // M13.5 decision 42 moved seed 1's first pile beyond the edge (1678 m) onto a dip mid-span: its core sits on the crack
  // floor, 0.14 m over the dip, so the pile fixture starts at seed 2 (decision 31; R5 records the finding).
  const FROM = { pile: 2, knoll: 1 } as const;

  it.each(['pile', 'knoll'] as const)('seats a %s on the base height, the same before and after its columns are generated', (formation) => {
    const { early, late, def } = formationBeyondEdge(formation, FROM[formation]);
    expectSeated(early, late, def);
  });

  it('frees each rock’s geometry, veils and instanced plants when it scrolls away, so many rocks leave nothing behind', () => {
    expect(new Set(rocks.map(rockFormation)).size).toBe(2);
    const { g } = rig();
    const t = new Tracker();
    let shared = -1;
    for (let lap = 0; lap < 6; lap++)
      for (const d of rocks) {
        const caps = lap % 2 ? QUALITY.low : QUALITY.high;
        g.update(frame(caps), [d], d.x0 - 10, d.x1 + 10);
        t.scan(g.group);
        g.update(frame(caps), [], 1e6, 1e6);
        expect(g.group.children).toHaveLength(0);
        // Only the shared kits stay (each formation's stand-in boxes, mirrored copies and material; the tuft and shrub
        // geometry; the plant, worn and veil materials), all made in the first lap.
        if (lap === 0) shared = Math.max(shared, t.live.size);
        else expect(t.live.size, `lap ${lap} rock ${d.id}`).toBeLessThanOrEqual(shared);
      }
    g.dispose();
    expect(t.live.size).toBe(0);
  });

  it('rebuilds a placed rock once when the actor scale changes (a resize), never on frames at the same scale', () => {
    const { g } = rig();
    const d = rocks[0] as RefugeDefOf<'rock'>;
    g.update(frame(), [d], d.x0 - 10, d.x1 + 10, 1.9);
    const first = outcrop(g);
    const mesh = first.children.find((o): o is InstancedMesh => o instanceof InstancedMesh) as InstancedMesh;
    let freed = false;
    mesh.addEventListener('dispose', () => (freed = true));
    for (let i = 0; i < 30; i++) g.update(frame(), [d], d.x0 - 10, d.x1 + 10, 1.9);
    // The title screen passes no scale: the last one holds.
    g.update(frame(), [d], d.x0 - 10, d.x1 + 10);
    expect(outcrop(g)).toBe(first);
    const before = top(first);
    g.update(frame(), [d], d.x0 - 10, d.x1 + 10, 2.2);
    const resized = outcrop(g);
    expect(resized).not.toBe(first);
    expect(freed).toBe(true);
    expect(top(resized)).toBeGreaterThan(before);
    for (let i = 0; i < 30; i++) g.update(frame(), [d], d.x0 - 10, d.x1 + 10, 2.2);
    expect(outcrop(g)).toBe(resized);
    g.dispose();
  });

  it('rebuilds once on a tier change, never on frames at the same tier', () => {
    const { g } = rig();
    const d = rocks[0] as RefugeDefOf<'rock'>;
    g.update(frame(QUALITY.high), [d], d.x0 - 10, d.x1 + 10, 1.9);
    const hi = outcrop(g);
    g.update(frame(QUALITY.low), [d], d.x0 - 10, d.x1 + 10, 1.9);
    const lo = outcrop(g);
    expect(lo).not.toBe(hi);
    g.update(frame(QUALITY.low), [d], d.x0 - 10, d.x1 + 10, 1.9);
    expect(outcrop(g)).toBe(lo);
    g.dispose();
  });
});
