import { describe, expect, it } from 'vitest';
import { Group, InstancedMesh, Mesh, type BufferAttribute, type EventDispatcher, type Object3D } from 'three';
import { World } from '../../sim/world';
import type { RefugeDefOf } from '../../sim/terrain';
import { QUALITY } from '../../config/look/quality';
import { createFogUniforms } from './materials';
import { rockModel } from './content/generators/rock';
import type { HandleOf } from './content/kit';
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

function positions(w: World, def: RefugeDefOf<'rock'>): Float32Array {
  const handle = rockModel({ fog: createFogUniforms() } as never) as unknown as HandleOf<'model'>;
  const g = new RefugeGround(createFogUniforms(), handle);
  g.update({ world: w, caps: QUALITY.low } as unknown as Frame, [def], def.x0 - 10, def.x1 + 10);
  let out: Float32Array | null = null;
  g.group.traverse((o) => {
    if (o instanceof Mesh && !(o instanceof Group)) out = (o.geometry.getAttribute('position') as BufferAttribute).array as Float32Array;
  });
  if (!out) throw new Error('no outcrop placed');
  return out;
}

describe('RefugeGround (M9.98 review: an outcrop is built once, maybe before its terrain is generated)', () => {
  it('seats the outcrop on the base height, the same whether or not its columns are generated yet', () => {
    const { early, late, def } = rockBeyondEdge();
    const a = positions(early, def);
    const b = positions(late, def);
    expect(a.length).toBe(b.length);
    let worst = 0;
    for (let i = 0; i < a.length; i++) worst = Math.max(worst, Math.abs((a[i] ?? 0) - (b[i] ?? 0)));
    expect(worst).toBeLessThan(1e-6);
    // The lowest vertex sits at or under the base height across the span (the foot is buried, never floating).
    let lo = Infinity;
    for (let i = 1; i < a.length; i += 3) lo = Math.min(lo, a[i] ?? 0);
    expect(lo).toBeLessThanOrEqual(Math.min(...[def.x0, (def.x0 + def.x1) / 2, def.x1].map((x) => early.terrain.baseHeight(x))));
  });
});

/** A planned rock of `formation` whose columns aren't generated yet, and the same world generated past it. */
function formationBeyondEdge(formation: RockFormation): { early: World; late: World; def: RefugeDefOf<'rock'> } {
  for (let seed = 1; seed <= 200; seed++) {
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

function rig(): { g: RefugeGround; handle: HandleOf<'model'> } {
  const handle = rockModel({ fog: createFogUniforms() } as never) as unknown as HandleOf<'model'>;
  return { g: new RefugeGround(createFogUniforms(), handle), handle };
}

function outcrop(g: RefugeGround): Mesh {
  const m = g.group.children.find((o): o is Mesh => o instanceof Mesh);
  if (!m) throw new Error('no outcrop placed');
  return m;
}

function top(m: Mesh): number {
  m.geometry.computeBoundingBox();
  return m.geometry.boundingBox?.max.y ?? 0;
}

describe('RefugeGround with both formations (M9.98 QA, formation rework 2026-12-30)', () => {
  const world = new World({ seed: 7 });
  world.terrain.ensure(4000);
  const rocks = world.terrain.refuges.filter((d): d is RefugeDefOf<'rock'> => d.kind === 'rock');
  const frame = (caps: (typeof QUALITY)[keyof typeof QUALITY] = QUALITY.high) => ({ world, caps }) as unknown as Frame;

  it.each(['pile', 'knoll'] as const)('seats a %s on the base height, the same before and after its columns are generated', (formation) => {
    const { early, late, def } = formationBeyondEdge(formation);
    const a = positions(early, def);
    const b = positions(late, def);
    expect(a.length).toBe(b.length);
    let worst = 0;
    for (let i = 0; i < a.length; i++) worst = Math.max(worst, Math.abs((a[i] ?? 0) - (b[i] ?? 0)));
    expect(worst).toBeLessThan(1e-6);
    let lo = Infinity;
    for (let i = 1; i < a.length; i += 3) lo = Math.min(lo, a[i] ?? 0);
    expect(lo).toBeLessThanOrEqual(Math.min(...[def.x0, (def.x0 + def.x1) / 2, def.x1].map((x) => early.terrain.baseHeight(x))));
  });

  it('frees each rock’s geometry, veils and instanced plants when it scrolls away, so many rocks leave nothing behind', () => {
    expect(new Set(rocks.map(rockFormation)).size).toBe(2);
    const { g, handle } = rig();
    const t = new Tracker();
    let shared = -1;
    for (let lap = 0; lap < 6; lap++)
      for (const d of rocks) {
        const caps = lap % 2 ? QUALITY.low : QUALITY.high;
        g.update(frame(caps), [d], d.x0 - 10, d.x1 + 10);
        t.scan(g.group);
        g.update(frame(caps), [], 1e6, 1e6);
        expect(g.group.children).toHaveLength(0);
        // Only the shared kit stays: the rock materials, the tuft and shrub geometry and the plant, worn and veil materials.
        if (shared < 0) shared = t.live.size;
        expect(t.live.size, `lap ${lap} rock ${d.id}`).toBeLessThanOrEqual(shared + 1);
      }
    expect(t.live.size).toBeLessThanOrEqual(7);
    g.dispose();
    handle.dispose?.();
    expect(t.live.size).toBe(0);
  });

  it('rebuilds a placed rock once when the actor scale changes (a resize), never on frames at the same scale', () => {
    const { g } = rig();
    const d = rocks[0] as RefugeDefOf<'rock'>;
    g.update(frame(), [d], d.x0 - 10, d.x1 + 10, 1.9);
    const first = outcrop(g);
    const geo = first.geometry;
    let freed = false;
    geo.addEventListener('dispose', () => (freed = true));
    for (let i = 0; i < 30; i++) g.update(frame(), [d], d.x0 - 10, d.x1 + 10, 1.9);
    // The title screen passes no scale: the last one holds.
    g.update(frame(), [d], d.x0 - 10, d.x1 + 10);
    expect(outcrop(g)).toBe(first);
    expect(outcrop(g).geometry).toBe(geo);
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

  it('rebuilds once on a tier change, onto the plain material on Low and back to the shader-patched one', () => {
    const { g } = rig();
    const d = rocks[0] as RefugeDefOf<'rock'>;
    g.update(frame(QUALITY.high), [d], d.x0 - 10, d.x1 + 10, 1.9);
    const hi = outcrop(g);
    g.update(frame(QUALITY.low), [d], d.x0 - 10, d.x1 + 10, 1.9);
    const lo = outcrop(g);
    expect(lo).not.toBe(hi);
    expect(lo.material).not.toBe(hi.material);
    g.update(frame(QUALITY.low), [d], d.x0 - 10, d.x1 + 10, 1.9);
    expect(outcrop(g)).toBe(lo);
    g.update(frame(QUALITY.high), [d], d.x0 - 10, d.x1 + 10, 1.9);
    expect(outcrop(g).material).toBe(hi.material);
    g.dispose();
  });
});
