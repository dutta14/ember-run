// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { Box3, Color, Group, type EventDispatcher, InstancedMesh, Matrix4, Mesh, type Object3D, Vector4 } from 'three';
import { WebIO } from '@gltf-transform/core';
import { FIXTURES } from '../../../scripts/assets/make-fixtures';
import { buildModel, type Kit } from '../../../scripts/assets/models';
import { QUALITY } from '../../config/look/quality';
import { ROCK_KIT_3D } from '../../config/look/three/refuges';
import type { Tier } from '../../content/contract';
import type { ContentRegistry } from '../../content/registry';
import type { ContentEntry } from '../../content/schema';
import { World } from '../../sim/world';
import type { RefugeDefOf } from '../../sim/terrain';
import { rockFormation, type RockFormation } from '../shared/rockShelter';
import { contentFacts, type ContentStage } from './content/debugPlace';
import { parseRockKit } from './content/gltf';
import { ContentLoader } from './content/loader';
import type { ContentModel } from './content/types';
import type { Frame } from './frame';
import { createFogUniforms } from './materials';
import { RefugeGround } from './refugeGround';
import { ROCK_KIT_IDS } from './rockKits';

const ctx = { fog: createFogUniforms(), ember: { uEmber: { value: new Vector4() }, uEmberCol: { value: new Color() } } };
const FIXTURE: Record<RockFormation, string> = { pile: 'test-rock-kit', knoll: 'test-rock-kit-knoll' };

/** The fixture kit's entry under `id`. */
const entryOf = (formation: RockFormation, id = ROCK_KIT_IDS[formation]): ContentEntry => ({ ...(FIXTURES[FIXTURE[formation]]?.entry as unknown as ContentEntry), id });

/** The fixture kit's file, its textures dropped (node has no image decoder; the assembler never reads them). */
async function bytesOf(formation: RockFormation, tier: Tier): Promise<ArrayBuffer> {
  const io = new WebIO();
  const doc = await io.readBinary(await buildModel({ kit: FIXTURES[FIXTURE[formation]]?.tiers[tier].kit as Kit }));
  for (const t of doc.getRoot().listTextures()) t.dispose();
  const b = await io.writeBinary(doc);
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
}

const kitOf = async (formation: RockFormation, tier: Tier = 'high'): Promise<ContentModel> => parseRockKit(await bytesOf(formation, tier), entryOf(formation), ctx);

/** A registry holding `entries` only (the loader reads `get`, `url` and `errors`). */
const registryOf = (...entries: ContentEntry[]): ContentRegistry =>
  ({ errors: [], get: (id: string) => entries.find((e) => e.id === id), ids: () => [], url: () => 'x.glb' }) as unknown as ContentRegistry;

const settle = async (): Promise<void> => {
  for (let i = 0; i < 20; i++) await Promise.resolve();
};

const world = new World({ seed: 7 });
world.terrain.ensure(6000);
const rocks = world.terrain.refuges.filter((d): d is RefugeDefOf<'rock'> => d.kind === 'rock');
const of = (formation: RockFormation): RefugeDefOf<'rock'> => {
  const d = rocks.find((r) => rockFormation(r) === formation);
  if (!d) throw new Error(`seed 7 has no ${formation}`);
  return d;
};
type Caps = (typeof QUALITY)[keyof typeof QUALITY];
const frame = (caps: Caps = QUALITY.high): Frame => ({ world, caps, n: 0, title: false, weather: { smoke: 0 }, dt: 1 / 60 }) as unknown as Frame;

function groundWith(loader?: ContentLoader): { g: RefugeGround } {
  return { g: new RefugeGround(createFogUniforms(), loader) };
}

/** Loaded content that is not a rock kit (a scenery kit with no pieces). */
const notAKit = async (): Promise<ContentModel> => ({ form: 'kit', kind: 'procedural', stats: { triangles: 0, bones: 0, bytes: 0 }, pieces: [], dispose: () => undefined });

/** `d`'s fact while it draws the stand-in: its sockets on the shelter. */
const standIn = (d: RefugeDefOf<'rock'>): object => ({ id: d.id, formation: rockFormation(d), look: 'stand-in', sockets: [expect.closeTo(d.shelter.x0, 1), expect.closeTo(d.shelter.x1, 1)] });

/** Show rock `d` (placing it), or with `away` scroll everything off. */
const show = (g: RefugeGround, d: RefugeDefOf<'rock'>, caps: Caps = QUALITY.high, base?: number): void => g.update(frame(caps), [d], d.x0 - 10, d.x1 + 10, base);
const away = (g: RefugeGround, caps: Caps = QUALITY.high): void => g.update(frame(caps), rocks, 1e6, 1e6);

/** Live resources under a root until disposed: geometries, materials, instanced meshes. */
class Tracker {
  readonly live = new Set<unknown>();
  private readonly seen = new Set<unknown>();
  scan(root: Object3D): void {
    root.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      for (const it of [o.geometry, ...[o.material].flat(), ...(o instanceof InstancedMesh ? [o] : [])]) {
        if (this.seen.has(it)) continue;
        this.seen.add(it);
        this.live.add(it);
        (it as EventDispatcher<{ dispose: object }>).addEventListener('dispose', () => this.live.delete(it));
      }
    });
  }
}

const pieces = (root: Object3D): InstancedMesh[] => {
  const out: InstancedMesh[] = [];
  root.traverse((o) => {
    if (o instanceof InstancedMesh && o.name.startsWith('rock-')) out.push(o);
  });
  return out;
};

describe('parseRockKit + rockKitPlacer (M9.982 WP-0: a refuge kit file builds a rock)', () => {
  it.each(['pile', 'knoll'] as const)('lands the %s kit’s mouth sockets on the shelter at actor scales 1, 1.25, 1.9 and 2.2, on every tier', async (formation) => {
    for (const tier of ['high', 'medium', 'low'] as const) {
      const kit = await kitOf(formation, tier);
      for (const d of rocks.filter((r) => rockFormation(r) === formation))
        for (const actorBase of [1, 1.25, 1.9, 2.2]) {
          const inst = kit.form === 'model' ? kit.rockKit?.place(new Group(), { def: d, detail: tier, actorBase, footAt: () => d.waterY }) : null;
          expect(inst, `${tier} rock ${d.id} ×${actorBase}`).toBeTruthy();
          expect(Math.abs((inst?.mouth[0] ?? 0) - d.shelter.x0)).toBeLessThan(0.05);
          expect(Math.abs((inst?.mouth[1] ?? 0) - d.shelter.x1)).toBeLessThan(0.05);
          inst?.dispose();
        }
      kit.dispose();
    }
  });

  it('draws one instanced mesh per piece kind, every instance unmirrored on a mirrored copy, covering the rock’s span', async () => {
    const kit = await kitOf('pile');
    const d = of('pile');
    const root = new Group();
    const inst = kit.form === 'model' ? kit.rockKit?.place(root, { def: d, detail: 'high', actorBase: 1.9, footAt: () => d.waterY }) : null;
    expect(inst).toBeTruthy();
    const meshes = pieces(root);
    expect(new Set(meshes.map((m) => `${m.name}/${m.geometry.uuid}`)).size).toBe(meshes.length);
    const span = new Box3();
    const m = new Matrix4();
    for (const mesh of meshes) {
      mesh.geometry.computeBoundingBox();
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, m);
        // A mirrored piece is the kit's mirrored copy under a positive matrix, so its faces keep their winding.
        expect(m.determinant()).toBeGreaterThan(0);
        span.union((mesh.geometry.boundingBox as Box3).clone().applyMatrix4(m));
      }
    }
    expect(span.min.x).toBeLessThanOrEqual(d.x0 + 1e-6);
    expect(span.max.x).toBeGreaterThanOrEqual(d.x1 - 1e-6);
    inst?.dispose();
    kit.dispose();
  });

  it('shares the kit’s geometry and material across rocks, and frees only each rock’s own resources when it goes', async () => {
    const kit = await kitOf('knoll');
    const [a, b] = rocks.filter((r) => rockFormation(r) === 'knoll');
    if (!a || !b || kit.form !== 'model' || !kit.rockKit) throw new Error('two knolls and a kit');
    const ra = new Group();
    const rb = new Group();
    const ia = kit.rockKit.place(ra, { def: a, detail: 'high', actorBase: 1.9, footAt: () => a.waterY });
    const ib = kit.rockKit.place(rb, { def: b, detail: 'high', actorBase: 1.9, footAt: () => b.waterY });
    const geos = (r: Object3D): Set<unknown> => new Set(pieces(r).map((m) => m.geometry));
    const shared = [...geos(ra)].filter((g) => geos(rb).has(g));
    expect(shared.length).toBeGreaterThan(0);
    expect(new Set([...pieces(ra), ...pieces(rb)].map((m) => m.material)).size).toBe(1);
    const t = new Tracker();
    t.scan(ra);
    t.scan(rb);
    const before = t.live.size;
    ia?.dispose();
    expect(ra.children).toHaveLength(0);
    // Rock a's instanced meshes, worn patch and veils go; the kit's pieces and the shared plant kit stay for rock b.
    expect(t.live.size).toBeLessThan(before);
    for (const g of shared) expect(t.live.has(g)).toBe(true);
    ib?.dispose();
    kit.dispose();
    expect(t.live.size).toBe(0);
  });

  it('is deterministic: the same rock places the same pieces at the same matrices', async () => {
    const kit = await kitOf('pile');
    const d = of('pile');
    const read = (): number[] => {
      const r = new Group();
      const inst = kit.form === 'model' ? kit.rockKit?.place(r, { def: d, detail: 'medium', actorBase: 1.25, footAt: () => d.waterY }) : null;
      const out = pieces(r).flatMap((m) => [...m.instanceMatrix.array]);
      inst?.dispose();
      return out;
    };
    expect(read()).toEqual(read());
    kit.dispose();
  });
});

describe('RefugeGround + RockKits (M9.982 decision 10: the code-built stand-in until a kit is ready)', () => {
  /** A loader whose kit builds wait for `gate` (resolved by the test), counting builds per id. */
  function rigged(opts: { fail?: boolean; entries?: ContentEntry[] } = {}): { loader: ContentLoader; built: string[]; open: () => void } {
    let release = (): void => undefined;
    const gate = new Promise<void>((r) => (release = r));
    const built: string[] = [];
    const entries = opts.entries ?? [entryOf('pile'), entryOf('knoll')];
    const loader = new ContentLoader(registryOf(...entries), async (e, tier) => {
      built.push(`${e.id}/${tier}`);
      await gate;
      if (opts.fail) throw new Error('HTTP 404');
      return kitOf(e.id.endsWith('knoll') ? 'knoll' : 'pile', tier);
    });
    return { loader, built, open: release };
  }

  it('draws the stand-in and requests nothing while the manifest has no kit', async () => {
    const { loader, built } = rigged({ entries: [] });
    const { g } = groundWith(loader);
    show(g, of('pile'));
    await settle();
    expect(built).toEqual([]);
    expect(g.facts()).toEqual([standIn(of('pile'))]);
    g.dispose();
  });

  it('requests each formation’s kit once from the rocks ahead, keeps a rock placed while loading on the stand-in, and builds the next one from the kit', async () => {
    const { loader, built, open } = rigged();
    const { g } = groundWith(loader);
    const pile = of('pile');
    show(g, pile);
    for (let i = 0; i < 5; i++) g.update(frame(), rocks, pile.x0 - 10, pile.x1 + 10);
    await settle();
    expect(built.sort()).toEqual([`${ROCK_KIT_IDS.knoll}/high`, `${ROCK_KIT_IDS.pile}/high`]);
    expect(g.facts().find((f) => f.id === pile.id)?.look).toBe('stand-in');
    open();
    await settle();
    await new Promise((r) => setTimeout(r, 0));
    await settle();
    show(g, pile);
    // Decision 10: a rock keeps the look it was placed with until it leaves.
    expect(g.facts()).toEqual([expect.objectContaining({ id: pile.id, look: 'stand-in' })]);
    away(g);
    for (const formation of ['pile', 'knoll'] as const) {
      const d = of(formation);
      show(g, d);
      const fact = g.facts().find((f) => f.id === d.id);
      expect(fact).toMatchObject({ formation, look: 'kit', kit: { tier: 'high', uv: true } });
      expect(fact?.kit?.pieceDraws).toBeGreaterThan(0);
      expect(Math.abs((fact?.sockets?.[0] ?? 0) - d.shelter.x0)).toBeLessThan(0.05);
      expect(Math.abs((fact?.sockets?.[1] ?? 0) - d.shelter.x1)).toBeLessThan(0.05);
      away(g);
    }
    g.dispose();
  });

  it('gives a rock placed while its kit loaded the kit once it arrives, if the rock is still out of sight (decision 40)', async () => {
    const { loader, open } = rigged();
    const { g } = groundWith(loader);
    const pile = of('pile');
    // Placed ahead of the view (its x0 more than the wings' overhang past the right edge), before the kit is ready.
    const right = pile.x0 - ROCK_KIT_3D.OVERHANG_M - 1;
    g.update(frame(), [pile], right - 60, right);
    await settle();
    expect(g.facts().find((f) => f.id === pile.id)?.look).toBe('stand-in');
    open();
    await settle();
    await new Promise((r) => setTimeout(r, 0));
    await settle();
    g.update(frame(), [pile], right - 60, right);
    expect(g.facts().find((f) => f.id === pile.id)?.look).toBe('kit');
    g.dispose();
  });

  it('falls back to the stand-in for good when a kit fails, with one loader error per tier', async () => {
    const { loader, open } = rigged({ fail: true });
    const { g } = groundWith(loader);
    const d = of('knoll');
    show(g, d);
    open();
    await new Promise((r) => setTimeout(r, 0));
    await settle();
    away(g);
    show(g, d);
    expect(g.facts()).toEqual([standIn(d)]);
    expect(loader.errors.filter((e) => e.startsWith(ROCK_KIT_IDS.knoll))).toEqual([`${ROCK_KIT_IDS.knoll} High: HTTP 404`]);
    g.dispose();
  });

  it('moves kit rocks to a new tier only once it has loaded, then frees the old tier’s kit', async () => {
    const { loader, open } = rigged();
    const { g } = groundWith(loader);
    const d = of('pile');
    g.update(frame(), rocks, d.x0 - 10, d.x1 + 10);
    open();
    await new Promise((r) => setTimeout(r, 0));
    await settle();
    away(g);
    show(g, d);
    expect(g.facts()[0]?.look).toBe('kit');
    const t = new Tracker();
    t.scan(g.group);
    const highGeos = pieces(g.group).map((m) => m.geometry);
    show(g, d, QUALITY.low);
    // Low has not loaded yet: the tier change rebuilt the rock from the loaded (High) kit.
    expect(g.facts()[0]?.look).toBe('kit');
    await new Promise((r) => setTimeout(r, 0));
    await settle();
    show(g, d, QUALITY.low);
    expect(g.facts()[0]?.look).toBe('kit');
    for (const geo of highGeos) expect(t.live.has(geo)).toBe(false);
    g.dispose();
  });

  it('draws a debug swap’s fixture kit for a formation (`?swap=refuge-rock-pile:test-rock-kit`)', async () => {
    const fixture = entryOf('pile', 'test-rock-kit');
    const loader = new ContentLoader(registryOf(fixture), async (e, tier) => {
      expect(e.id).toBe('test-rock-kit');
      return kitOf('pile', tier);
    });
    await loader.preload('high', [{ id: ROCK_KIT_IDS.pile, fixture: 'test-rock-kit' }]);
    expect(loader.errors).toEqual([]);
    expect(loader.source(ROCK_KIT_IDS.pile)).toBe('test-rock-kit');
    const { g } = groundWith(loader);
    const d = of('pile');
    show(g, d);
    await new Promise((r) => setTimeout(r, 0));
    await settle();
    away(g);
    show(g, d);
    expect(g.facts()[0]).toMatchObject({ formation: 'pile', look: 'kit' });
    g.dispose();
  });

  it('records one error and draws the stand-in when a formation’s kit is not a rock kit', async () => {
    const loader = new ContentLoader(registryOf(entryOf('pile')), notAKit);
    const { g } = groundWith(loader);
    const d = of('pile');
    show(g, d);
    await new Promise((r) => setTimeout(r, 0));
    await settle();
    for (let i = 0; i < 3; i++) {
      away(g);
      show(g, d);
    }
    expect(g.facts()[0]?.look).toBe('stand-in');
    expect(loader.errors.filter((e) => e.includes('rock kit'))).toHaveLength(1);
    g.dispose();
  });

  it('frees every kit and rock resource on dispose', async () => {
    const { loader, open } = rigged();
    const { g } = groundWith(loader);
    const t = new Tracker();
    // Stand-ins first (both formations), then the kits.
    for (const formation of ['pile', 'knoll'] as const) {
      away(g);
      show(g, of(formation));
      t.scan(g.group);
    }
    open();
    await new Promise((r) => setTimeout(r, 0));
    await settle();
    for (const formation of ['pile', 'knoll'] as const) {
      away(g);
      show(g, of(formation));
      t.scan(g.group);
    }
    expect(t.live.size).toBeGreaterThan(0);
    g.dispose();
    expect(t.live.size).toBe(0);
  });
});

describe('content.rocks (M9.982 pm-spec 26)', () => {
  it('reports every placed rock’s formation, look and sockets with diagnostics({ content: true }) only', () => {
    const loader = new ContentLoader(registryOf(), notAKit);
    const { g } = groundWith(loader);
    show(g, of('knoll'));
    const stage = { content: loader, place: null, actors: { drawnOf: () => ({ instances: 0, missingFrames: 0 }) }, refuge: { rockFacts: () => g.facts() } } as ContentStage;
    const scenery = { drawnOf: () => undefined };
    expect(contentFacts(stage, false, scenery)).toBeUndefined();
    expect(contentFacts(stage, true, scenery)?.rocks).toEqual([standIn(of('knoll'))]);
    g.dispose();
  });
});
