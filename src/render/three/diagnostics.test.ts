import { BoxGeometry, BufferAttribute, BufferGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, PerspectiveCamera, Scene, type Material } from 'three';
import { describe, expect, it } from 'vitest';
import type { Species } from '../../sim/model';
import { SPECIES_ORDER } from '../../sim/species';
import type { ContentFacts, LeaverFact, ThreeDiagnostics } from '../diagnostics';
import type { ContentHandle } from './content/types';
import { parseTreeMesh, readThreeDiagnostics, triangleCount, type ThreeDiagSource } from './diagnostics';

const u = <T>(value: T): { value: T } => ({ value });
const lut = (n: number) => ({ image: { width: n, height: n, depth: n } });

function inst(name: string, count: number, scene: Scene | null, mat: Material = new MeshBasicMaterial()): InstancedMesh {
  const m = new InstancedMesh(new BoxGeometry(), mat, Math.max(1, count));
  m.count = count;
  m.name = name;
  scene?.add(m);
  return m;
}

/** A fake renderer source with every effect on: real meshes in a real scene, plain uniforms elsewhere. */
function makeSource() {
  const scene = new Scene();
  const drawnHandles = new Map([
    ['fox', { form: 'model' as const, kind: 'procedural' as const, tier: 'high' as const }],
    ['rabbit', { form: 'batch' as const, kind: 'procedural' as const, tier: 'high' as const }],
    ['pine', { form: 'kit' as const, kind: 'authored' as const, tier: 'high' as const }],
  ]);
  const camera = new PerspectiveCamera();
  const grade = { renderToScreen: true, uniforms: { uLutOn: u(1), uLutA: u(lut(32)), uLutB: u(lut(32)), uG: u(0.4), uVigA: u(0.3), uRaysOn: u(1) } };
  const ground = new Mesh(new BufferGeometry(), new MeshBasicMaterial());
  ground.geometry.setAttribute('aSurf', new BufferAttribute(new Float32Array([1, 0, 0, 0, 1, 0, 0, 1, 1, 1, 0, 0]), 3));
  scene.add(ground);
  const water = new Mesh(new BoxGeometry(), new MeshBasicMaterial());
  scene.add(water);
  const shrubs = inst('shrubs', 2, scene);
  shrubs.setMatrixAt(0, new Matrix4().makeTranslation(3, 0, 0));
  shrubs.setMatrixAt(1, new Matrix4().makeTranslation(7, 0, 0));
  const props = inst('props', 1, scene);
  props.setMatrixAt(0, new Matrix4().makeTranslation(0, 0, -4));
  const a2c = new MeshBasicMaterial({ alphaToCoverage: true });
  const forestMeshes = (['pine', 'fir', 'aspen'] as const).flatMap((sp) => [0, 1, 2].map((lod) => inst(`tree-${sp}-${lod}`, 5 - lod, scene, a2c)));
  const actorGroup = new Group();
  scene.add(actorGroup);
  const foxLit = new MeshBasicMaterial();
  const foxContour = new MeshBasicMaterial();
  const foxRoot = new Group();
  foxRoot.add(new Mesh(new BoxGeometry(), foxLit), new Mesh(new BoxGeometry(), foxContour));
  actorGroup.add(foxRoot);
  const looks = {} as Record<Species, { lit: MeshBasicMaterial; contour: MeshBasicMaterial }>;
  const species = {} as Record<Species, { meshes: InstancedMesh[]; count: number }>;
  for (const sp of SPECIES_ORDER) {
    looks[sp] = { lit: new MeshBasicMaterial(), contour: new MeshBasicMaterial() };
    const body = inst(`${sp}-body`, sp === 'rabbit' ? 3 : 0, null, looks[sp].lit);
    const rim = inst(`${sp}-rim`, sp === 'rabbit' ? 3 : 0, null, looks[sp].contour);
    actorGroup.add(body, rim);
    species[sp] = { meshes: [body, rim], count: body.count };
  }
  const src = {
    tier: 'high' as const,
    mode: 'play' as const,
    n: 0.5,
    clock: 12,
    fbT0: -1,
    insetId: -1,
    insetFramed: null,
    drawCalls: 40,
    triangles: 1000,
    foxPx: 30,
    frameMs: 16,
    gl: { info: { memory: { geometries: 1, textures: 2 } } },
    rig: { zoomS: u(1), camera },
    post: { enabled: true, composer: { passes: [{}, grade] }, grade, rays: { enabled: true, weight: 0.6, src: { x: 0.7, y: 0.4 } } },
    sky: { anchorU: { uHorizonY: u(0.55), uCloudOct: u(5) }, sun: { x: 0.7, y: 0.6, z: 0.05, w: 1 }, overlayU: { uVignetteA: u(0.25) }, cloudDrift: 3.5 },
    skyAnchor: { insetSky: { horizonY: 0, sunAlpha: 0, drawn: false } },
    sun: { castShadow: true, shadow: { mapSize: { x: 2048 } } },
    art: { shadows: 'map' },
    terrain: { ground, water, shrubs, tufts: inst('tufts', 4, scene), waterCount: 2 },
    props: { mesh: props },
    treeBlobs: { mesh: inst('blobs', 6, null) },
    smoke: { fx: { uFrozen: u(0) }, batch: { count: 0 } },
    forest: { meshes: forestMeshes, shared: { uA2C: u(1), uFlutter: u(1), uGust: u(0.5), uSwayZ: u(1) } },
    ridges: {
      meshes: [
        { visible: true, material: { uniforms: { uN: u(0.2) } } },
        { visible: false, material: { uniforms: { uN: u(0.9) } } },
      ],
    },
    actors: {
      group: actorGroup,
      foxRoot,
      foxLook: { lit: foxLit, contour: foxContour, backlit: 0.3, smokeK: 0.8 },
      looks,
      halo: null as { fox: Material; animal: Material } | null,
      species,
      rabbitKinds: ['rabbit'] as Species[],
      shelters: () => [{ id: 4, sheltered: 3, drawnInShelter: 2 }],
      leavers: (): LeaverFact[] => [],
    },
    fire: { particles: 0, activeLights: 0, front: { leadX: null } },
    backdrop: { fgMinInnerNdc: () => 0, fgFloating: () => 0 },
    foxBox: () => [0, 0, 0] as [number, number, number],
    rabbitBoxes: () => [],
    stage: {
      content: { preloaded: ['fox', 'rabbit'], gltfLoaded: false, errors: [] as string[], drawnHandles: () => drawnHandles as unknown as ReadonlyMap<string, ContentHandle> },
      place: null as { facts(): ContentFacts } | null,
      actors: { drawnOf: (id: string) => ({ instances: id === 'fox' ? 1 : id === 'rabbit' ? 3 : 0, missingFrames: id === 'rabbit' ? 2 : 0 }) },
    },
    tiers: { drawnOf: (id: string) => (id === 'pine' ? { instances: 7, missingFrames: 1, tier: 'low' as const } : undefined) },
  };
  return src satisfies ThreeDiagSource as typeof src & ThreeDiagSource;
}

const read = (src: ThreeDiagSource, detail = false, content = false): ThreeDiagnostics => readThreeDiagnostics(src, { detail, content });

describe('readThreeDiagnostics', () => {
  it('reports every effect on for the fully-on source', () => {
    const d = read(makeSource());
    expect(d.effects.post).toBe(true);
    expect(d.effects.grade).toEqual({ final: true, lut: true, lutSize: 32, blend: 0.4 });
    expect(d.effects.vignette).toEqual({ source: 'grade', alpha: 0.3, overlayAlpha: 0.25 });
    expect(d.effects.godRays).toEqual({ on: true, composited: true, weight: 0.6, source: [0.7, 0.4] });
    expect(d.effects.shadows).toEqual({ mode: 'map', mapSize: 2048 });
    expect(d.forest.alphaToCoverage).toBe(true);
    expect(d.forest.motion).toEqual({ flutter: true, gusts: true, swayZ: true });
  });

  describe('turning one effect off changes exactly the fact that names it', () => {
    it('god rays', () => {
      const s = makeSource();
      s.post.rays.enabled = false;
      s.post.grade.uniforms.uRaysOn.value = 0;
      expect(read(s).effects.godRays).toMatchObject({ on: false, composited: false });
    });

    it('shadow map → blob shadows → none', () => {
      const s = makeSource();
      s.sun.castShadow = false;
      s.art.shadows = 'blob';
      expect(read(s).effects.shadows).toEqual({ mode: 'blobs', mapSize: 0 });
      s.art.shadows = 'none';
      expect(read(s).effects.shadows).toEqual({ mode: 'none', mapSize: 0 });
    });

    it('LUT grade, and a mismatched LUT pair', () => {
      const s = makeSource();
      s.post.grade.uniforms.uLutOn.value = 0;
      expect(read(s).effects.grade.lut).toBe(false);
      s.post.grade.uniforms.uLutB.value = lut(16);
      expect(read(s).effects.grade.lutSize).toBe(-1);
    });

    it('a matching pair of LUTs that are not cubes reports no LUT edge', () => {
      const s = makeSource();
      const flat = { image: { width: 32, height: 16, depth: 32 } };
      s.post.grade.uniforms.uLutA.value = flat;
      s.post.grade.uniforms.uLutB.value = { image: { ...flat.image } };
      expect(read(s).effects.grade.lutSize).toBe(-1);
    });

    it('post off moves the vignette to the overlay and the grade is no longer final', () => {
      const s = makeSource();
      s.post.enabled = false;
      const d = read(s);
      expect(d.effects.vignette).toEqual({ source: 'overlay', alpha: 0.25, overlayAlpha: 0.25 });
      expect(d.effects.grade.final).toBe(false);
    });

    it('a sky-overlay vignette stacked under the grade one shows in overlayAlpha, not the grade alpha', () => {
      const s = makeSource();
      s.sky.overlayU.uVignetteA.value = 0;
      expect(read(s).effects.vignette).toEqual({ source: 'grade', alpha: 0.3, overlayAlpha: 0 });
      s.sky.overlayU.uVignetteA.value = 0.4;
      expect(read(s).effects.vignette).toEqual({ source: 'grade', alpha: 0.3, overlayAlpha: 0.4 });
    });

    it('tree blobs detach', () => {
      const s = makeSource();
      expect(read(s).layers.treeBlobs.attached).toBe(false);
      s.terrain.ground.parent!.add(s.treeBlobs.mesh);
      expect(read(s).layers.treeBlobs).toEqual({ attached: true, visible: true, count: 6, castShadow: false });
    });

    it('smoke freeze', () => {
      const s = makeSource();
      expect(read(s).effects.smokeFrozen).toBe(false);
      s.smoke.fx.uFrozen.value = 1;
      expect(read(s).effects.smokeFrozen).toBe(true);
    });

    it('flutter (reduced motion)', () => {
      const s = makeSource();
      s.forest.shared.uFlutter.value = 0;
      s.forest.shared.uGust.value = 0;
      expect(read(s).forest.motion).toEqual({ flutter: false, gusts: false, swayZ: true });
    });

    it('alpha-to-coverage', () => {
      const s = makeSource();
      s.forest.shared.uA2C.value = 0;
      expect(read(s).forest.alphaToCoverage).toBe(false);
    });

    it('legacy halo shows up only when a halo material is drawn', () => {
      const s = makeSource();
      expect(read(s).actors.layers.fox.legacyHalo).toBe(false);
      const halo = { fox: new MeshBasicMaterial(), animal: new MeshBasicMaterial() };
      s.actors.halo = halo;
      s.actors.foxRoot.add(new Mesh(new BoxGeometry(), halo.fox));
      s.actors.group.add(inst('rabbit-halo', 3, null, halo.animal));
      s.actors.species.rabbit.meshes.push(s.actors.group.children.at(-1) as InstancedMesh);
      const d = read(s);
      expect(d.actors.layers.fox.legacyHalo).toBe(true);
      expect(d.actors.layers.rabbit.legacyHalo).toBe(true);
      expect(d.actors.layers.deer.legacyHalo).toBe(false);
    });

    it('fox smoke look', () => {
      const s = makeSource();
      expect(read(s).actors.foxLook.smoke).toBe(0.8);
      s.actors.foxLook.smokeK = 0;
      expect(read(s).actors.foxLook.smoke).toBe(0);
    });

    it('fox and rabbit lit/contour layers detach with their meshes', () => {
      const s = makeSource();
      let d = read(s);
      expect(d.actors.layers.fox).toEqual({ lit: true, contour: true, legacyHalo: false });
      expect(d.actors.drawn).toMatchObject({ fox: 1, rabbit: 3, deer: 0, owlet: 0 });
      s.actors.group.removeFromParent();
      d = read(s);
      expect(d.actors.layers.fox.lit).toBe(false);
      expect(d.actors.drawn).toMatchObject({ fox: 0, rabbit: 0 });
    });

    it('hidden water reports zero count', () => {
      const s = makeSource();
      expect(read(s).layers.water.count).toBe(2);
      s.terrain.water.visible = false;
      expect(read(s).layers.water).toMatchObject({ visible: false, count: 0 });
    });
  });

  it('labels.firebreakAgeS is null until the label triggers, then render-clock seconds since', () => {
    const s = makeSource();
    expect(read(s).labels.firebreakAgeS).toBeNull();
    s.fbT0 = 10;
    expect(read(s).labels.firebreakAgeS).toBe(2);
  });

  it('copies the inset sky once drawn (null before), and the visible ridge haze', () => {
    const s = makeSource();
    Object.assign(s.skyAnchor.insetSky, { horizonY: 0.3, sunAlpha: 0.5 });
    s.insetId = 2;
    expect(read(s).inset.sky).toBeNull();
    s.skyAnchor.insetSky.drawn = true;
    const d = read(s);
    expect(d.inset).toEqual({ id: 2, sky: { horizonY: 0.3, sunAlpha: 0.5 } });
    s.skyAnchor.insetSky.horizonY = 0.9;
    expect(d.inset.sky?.horizonY).toBe(0.3);
    expect(d.ridges).toEqual({ drawn: 1, haze: [0.2] });
  });

  it('reports all nine tree meshes with species, LOD, instance and triangle counts', () => {
    const d = read(makeSource());
    expect(d.forest.meshes).toHaveLength(9);
    expect(d.forest.meshes[0]).toEqual({ species: 'pine', lod: 0, visible: true, count: 5, triangles: 12, alphaToCoverage: true });
  });

  it('leaves detail out by default and adds shrub x, prop z and ground surface counts on request', () => {
    const s = makeSource();
    expect(read(s).detail).toBeUndefined();
    expect(read(s, true).detail).toEqual({ shrubX: [3, 7], propZ: [-4], groundSurface: { grass: 2, ash: 2, burning: 1 } });
  });

  it('adds the rock shelter block only on request (M9.98)', () => {
    const src = makeSource();
    expect('shelters' in readThreeDiagnostics(src)).toBe(false);
    expect(readThreeDiagnostics(src, { shelter: true }).shelters).toEqual([{ id: 4, sheltered: 3, drawnInShelter: 2 }]);
  });

  it('adds the leavers block only on request, leaving the plain snapshot unchanged (M9.99 criterion 66)', () => {
    const src = makeSource();
    const plain = JSON.stringify(readThreeDiagnostics(src));
    const fact: LeaverFact = { id: 9, species: 'rabbit', refuge: 'stream', phase: 'walkOff', phaseAge: 0.5, x: 1, y: 0, z: -2, ground: 0, inWater: false, onBurnt: true, fallback: false, soak: 0.2, alpha: 1 };
    src.actors.leavers = () => [fact];
    expect('leavers' in readThreeDiagnostics(src)).toBe(false);
    expect(JSON.stringify(readThreeDiagnostics(src))).toBe(plain);
    expect(readThreeDiagnostics(src, { leavers: true }).leavers).toEqual([fact]);
  });

  it('adds the content block only with ?asset= or on request, and what each view draws only on request (decision 21)', () => {
    const src = makeSource();
    expect('content' in read(src)).toBe(false);
    expect(read(src, false, true).content).toEqual({
      preloaded: ['fox', 'rabbit'],
      gltfLoaded: false,
      errors: [],
      placed: null,
      drawn: {
        fox: { form: 'model', kind: 'procedural', tier: 'high', instances: 1, missingFrames: 0 },
        rabbit: { form: 'batch', kind: 'procedural', tier: 'high', instances: 3, missingFrames: 2 },
        pine: { form: 'kit', kind: 'authored', tier: 'low', instances: 7, missingFrames: 1 },
      },
    });
    const facts: ContentFacts = { preloaded: ['fox'], gltfLoaded: false, errors: [], placed: null };
    src.stage.place = { facts: () => facts };
    expect(read(src).content).toEqual(facts);
    expect(read(src, false, true).content?.drawn?.rabbit?.instances).toBe(3);
  });

  it('is plain JSON data, with and without detail, and stable across two calls', () => {
    const s = makeSource();
    for (const detail of [false, true]) {
      const d = read(s, detail);
      expect(JSON.parse(JSON.stringify(d))).toEqual(d);
      expect(read(s, detail)).toEqual(d);
      expect(read(s, detail)).not.toBe(d);
    }
  });

  it('every string leaf is a member of its union', () => {
    const d = read(makeSource());
    expect(['high', 'medium', 'low']).toContain(d.tier);
    expect(['map', 'blobs', 'none']).toContain(d.effects.shadows.mode);
    expect(['grade', 'overlay']).toContain(d.effects.vignette.source);
    for (const m of d.forest.meshes) expect(['pine', 'fir', 'aspen']).toContain(m.species);
    for (const k of d.actors.drawnKinds) expect(SPECIES_ORDER).toContain(k);
  });
});

describe('parseTreeMesh', () => {
  it('parses all nine tree mesh names and rejects anything else', () => {
    for (const sp of ['pine', 'fir', 'aspen'] as const) for (const lod of [0, 1, 2] as const) expect(parseTreeMesh(`tree-${sp}-${lod}`)).toEqual({ species: sp, lod });
    expect(parseTreeMesh('tree-oak-0')).toBeNull();
    expect(parseTreeMesh('tree-pine-3')).toBeNull();
    expect(parseTreeMesh('shrubs')).toBeNull();
  });
});

describe('triangleCount', () => {
  it('counts indexed and non-indexed geometry', () => {
    expect(triangleCount(new BoxGeometry())).toBe(12);
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(9 * 3), 3));
    expect(triangleCount(g)).toBe(3);
  });
});
