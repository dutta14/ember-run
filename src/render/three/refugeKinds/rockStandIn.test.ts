// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { Box3, type EventDispatcher, Group, InstancedMesh, Matrix4, Mesh } from 'three';
import { ROCK_OUTCROP_3D } from '../../../config/look/three/refuges';
import type { RefugeDefOf } from '../../../sim/terrain';
import { rockFormation, type RockFormation } from '../../shared/rockShelter';
import { createFogUniforms } from '../materials';
import { assembleRock } from './rockKit';
import { blocksGeometry, rockStandIn } from './rockStandIn';

function rock(x0: number, span: number, inset: number, height: number, depth: number, seed: number): RefugeDefOf<'rock'> {
  return { id: seed, kind: 'rock', x0, x1: x0 + span, bedY: 2, waterY: 2, shelter: { x0: x0 + inset, x1: x0 + inset + 4 }, mass: { height, depth, seed } };
}

function as(formation: RockFormation, x0: number, span: number, inset: number, h: number, depth: number, seed: number): RefugeDefOf<'rock'> {
  for (let s = seed; ; s++) {
    const d = rock(x0, span, inset, h, depth, s);
    if (rockFormation(d) === formation) return d;
  }
}

/** Every shape the sim can plan (spans 20–30, the mouth at either end or the middle, masses 4–8 m by 6–12 m). */
const defsOf = (formation: RockFormation): RefugeDefOf<'rock'>[] => {
  const out: RefugeDefOf<'rock'>[] = [];
  for (const span of [20, 25, 30])
    for (const h of [4, 6, 8])
      for (const inset of [6, Math.floor((span - 4) / 2), span - 10])
        for (const depth of [6, 12]) out.push(as(formation, 600 + span * 7, span, inset, h, depth, span * 13 + h * 7 + inset + depth));
  return out;
};

describe('rockStandIn (M9.982 decision 10 after the swap: the code-built rock while a kit loads or failed)', () => {
  it.each(['pile', 'knoll'] as const)(
    'builds every plannable %s on every tier at actor scales 1, 1.25, 1.9 and 2.2: sockets on the shelter, the span covered, within heightM, dressed',
    (formation) => {
      const s = rockStandIn({ fog: createFogUniforms() }, formation);
      const m = new Matrix4();
      for (const d of defsOf(formation))
        for (const detail of ['high', 'medium', 'low'] as const)
          for (const actorBase of [1, 1.25, 1.9, 2.2]) {
            const slot = new Group();
            const at = `${detail} ${d.mass.height}×${d.mass.depth} span ${d.x1 - d.x0} ×${actorBase}`;
            const inst = s.place(slot, { def: d, detail, actorBase, footAt: () => d.waterY });
            expect(inst, at).toBeTruthy();
            expect(Math.abs((inst?.mouth[0] ?? 0) - d.shelter.x0), at).toBeLessThan(0.05);
            expect(Math.abs((inst?.mouth[1] ?? 0) - d.shelter.x1), at).toBeLessThan(0.05);
            const box = new Box3();
            for (const o of slot.children)
              if (o instanceof InstancedMesh) {
                o.geometry.computeBoundingBox();
                for (let i = 0; i < o.count; i++) box.union((o.geometry.boundingBox as Box3).clone().applyMatrix4(o.getMatrixAt(i, m)));
              }
            expect(box.min.x, at).toBeLessThanOrEqual(d.x0 + 1e-6);
            expect(box.max.x, at).toBeGreaterThanOrEqual(d.x1 - 1e-6);
            expect(box.max.y - d.waterY, at).toBeLessThanOrEqual(ROCK_OUTCROP_3D.TOP_M + 1e-9);
            // The dressing: the worn patch and the veils (plain meshes) and the plants (instanced, not pieces).
            expect(slot.children.filter((o) => o instanceof Mesh && !(o instanceof InstancedMesh)), at).toHaveLength(2);
            inst?.dispose();
          }
      s.dispose();
    },
  );

  it('draws one untextured, unmirrored box set with outward faces, and frees everything it made on dispose', () => {
    const g = blocksGeometry([[0, 2, 0, 1, -1, 0]]);
    const pos = g.getAttribute('position');
    const nrm = g.getAttribute('normal');
    const idx = g.index;
    expect(g.getAttribute('uv')).toBeUndefined();
    expect(idx?.count).toBe(36);
    // Each triangle's winding agrees with its face normal (counter-clockwise seen from outside).
    for (let t = 0; t < 36; t += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => idx?.getX(t + k) ?? 0) as [number, number, number];
      const e1 = [pos.getX(b) - pos.getX(a), pos.getY(b) - pos.getY(a), pos.getZ(b) - pos.getZ(a)];
      const e2 = [pos.getX(c) - pos.getX(a), pos.getY(c) - pos.getY(a), pos.getZ(c) - pos.getZ(a)];
      const n = [e1[1]! * e2[2]! - e1[2]! * e2[1]!, e1[2]! * e2[0]! - e1[0]! * e2[2]!, e1[0]! * e2[1]! - e1[1]! * e2[0]!];
      expect(n[0]! * nrm.getX(a) + n[1]! * nrm.getY(a) + n[2]! * nrm.getZ(a)).toBeGreaterThan(0);
    }

    const s = rockStandIn({ fog: createFogUniforms() }, 'knoll');
    const live = new Set<unknown>();
    const slot = new Group();
    const d = defsOf('knoll')[0] as RefugeDefOf<'rock'>;
    s.place(slot, { def: d, detail: 'high', actorBase: 1.9, footAt: () => d.waterY });
    slot.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      for (const it of [o.geometry, o.material, ...(o instanceof InstancedMesh ? [o] : [])]) {
        if (live.has(it)) continue;
        live.add(it);
        (it as EventDispatcher<{ dispose: object }>).addEventListener('dispose', () => live.delete(it));
      }
    });
    expect(live.size).toBeGreaterThan(0);
    s.dispose();
    // Disposing the stand-in frees its shared boxes and materials; the placed copy's own resources go with the copy.
    for (const o of slot.children) if (o instanceof InstancedMesh) o.dispose();
    for (const o of slot.children) if (o instanceof Mesh && !(o instanceof InstancedMesh)) o.geometry.dispose();
    expect(live.size).toBe(0);
  });
});

describe('M9.982 QA: the stand-in’s budget and determinism (pm 23, 16)', () => {
  it.each(['pile', 'knoll'] as const)('assembles every integer span × mouth inset × mass of the %s within the Low budget (1,200 triangles) on every tier and scale', (formation) => {
    const s = rockStandIn({ fog: createFogUniforms() }, formation);
    const bad: string[] = [];
    let n = 0;
    for (let span = 20; span <= 30; span++)
      for (let inset = 6; inset <= span - 10; inset++)
        for (const h of [4, 6, 8])
          for (const depth of [6, 12]) {
            const d = as(formation, 600, span, inset, h, depth, span * 131 + inset * 17 + h + depth);
            for (const detail of ['high', 'medium', 'low'] as const)
              for (const actorBase of [1, 1.25, 1.9, 2.2]) {
                n++;
                const a = assembleRock(d, detail, actorBase, s.shapes, () => d.waterY);
                if (!a || a.triangles > 1200) bad.push(`${detail} ×${actorBase} span ${span} inset ${inset} ${h}×${depth}: ${a ? a.triangles : 'not built'}`);
              }
          }
    expect(n).toBeGreaterThan(5000);
    expect(bad.slice(0, 12)).toEqual([]);
    s.dispose();
  });

  it('places the same stand-in rock at the same matrices every time, whatever was placed before it', () => {
    const s = rockStandIn({ fog: createFogUniforms() }, 'pile');
    const [d, other] = defsOf('pile') as [RefugeDefOf<'rock'>, RefugeDefOf<'rock'>];
    const read = (): number[] => {
      const slot = new Group();
      const inst = s.place(slot, { def: d, detail: 'medium', actorBase: 1.9, footAt: () => d.waterY });
      const out = slot.children.flatMap((o) => (o instanceof InstancedMesh ? [...o.instanceMatrix.array] : []));
      inst?.dispose();
      return out;
    };
    const first = read();
    s.place(new Group(), { def: other, detail: 'high', actorBase: 1, footAt: () => other.waterY })?.dispose();
    expect(read()).toEqual(first);
    s.dispose();
  });
});
