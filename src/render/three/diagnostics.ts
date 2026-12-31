import type { BufferGeometry, Camera, InstancedMesh, Material, Mesh, Object3D } from 'three';
import type { Species } from '../../sim/model';
import { SPECIES_ORDER } from '../../sim/species';
import type { ActorFamily, ActorLayers, ActorProbeResult, DiagnosticsOptions, ForestMeshStat, LayerStat, LeaverFact, ShadowMode, ShelterFact, ThreeDiagnostics, TreeSpecies } from '../diagnostics';
import type { QualityTier, RenderMode } from '../types';
import type { ActorLook } from './look/types';
import type { probeActors } from './look/probe';
import type { Species as KitSpecies } from './treeSpecies';

/**
 * M5 typed test diagnostics, 3D producer (architecture §3): a pure mapper from the renderer's parts to the plain
 * `ThreeDiagnostics` snapshot (`debugInfo` is in debugInfo.ts). With debugInfo.ts, the only code that knows the
 * renderer's private layout; renaming a field breaks it (and the renderer's `diagSource`) at compile time, never an
 * E2E spec. It reads and never writes, and runs on demand only. Debug-only: `ThreeRenderer.create` loads this module
 * only with `?debug=1` (RendererOptions.debug), so players never download it.
 */

import { contentFacts, type ContentStage, type SceneryDrawn } from './content/debugPlace';

export { DebugPlace } from './content/debugPlace';

type U<T> = { value: T };
type LutImage = { image: { width: number; height: number; depth: number } };

/** The narrow view of `ThreeRenderer` the producer reads (built by `ThreeRenderer.diagSource`). */
export interface ThreeDiagSource {
  tier: QualityTier;
  mode: RenderMode;
  /** Smoothed fire nearness. */
  n: number;
  /** Render (animation) clock, and the clock when the Firebreak label triggered (-1 = not yet). */
  clock: number;
  fbT0: number;
  /** Inset refuge shown (-1 = none). */
  insetId: number;
  insetFramed: boolean | null;
  drawCalls: number;
  triangles: number;
  foxPx: number;
  frameMs: number;
  gl: { info: { memory: { geometries: number; textures: number } } };
  rig: { zoomS: U<number>; camera: Camera };
  post: {
    enabled: boolean;
    composer: { passes: readonly unknown[] };
    grade: { renderToScreen: boolean; uniforms: { uLutOn: U<number>; uLutA: U<LutImage>; uLutB: U<LutImage>; uG: U<number>; uVigA: U<number>; uRaysOn: U<number> } };
    rays: { enabled: boolean; weight: number; src: { x: number; y: number } };
  };
  sky: {
    anchorU: { uHorizonY: U<number>; uCloudOct: U<number> };
    sun: { x: number; y: number; z: number; w: number };
    overlayU: { uVignetteA: U<number> };
    cloudDrift: number;
  };
  skyAnchor: { insetSky: { horizonY: number; sunAlpha: number; drawn: boolean } };
  sun: { castShadow: boolean; shadow: { mapSize: { x: number } } };
  art: { shadows: string };
  terrain: { ground: Mesh<BufferGeometry, Material>; water: Mesh; shrubs: InstancedMesh; tufts: InstancedMesh; waterCount: number };
  props: { mesh: InstancedMesh };
  treeBlobs: { mesh: InstancedMesh };
  smoke: { fx: { uFrozen: U<number> }; batch: { count: number } };
  forest: { meshes: readonly InstancedMesh[]; shared: { uA2C: U<number>; uFlutter: U<number>; uGust: U<number>; uSwayZ: U<number> } };
  ridges: { meshes: readonly { visible: boolean; material: { uniforms: Record<string, U<unknown> | undefined> } }[] };
  actors: {
    group: Object3D;
    foxRoot: Object3D;
    foxLook: { lit: Material; contour: Material | null } & Pick<ActorLook, 'backlit' | 'smokeK'>;
    looks: Readonly<Record<Species, { lit: Material; contour: Material | null }>>;
    halo: { fox: Material; animal: Material } | null;
    species: Readonly<Record<Species, { meshes: readonly Mesh[]; count: number }>>;
    rabbitKinds: readonly Species[];
    shelters(): ShelterFact[];
    leavers(): LeaverFact[];
  };
  fire: { particles: number; activeLights: number; front: { leadX: number | null } };
  backdrop: { fgMinInnerNdc(c: Camera): number; fgFloating(c: Camera): number };
  foxBox(): [number, number, number];
  rabbitBoxes(): number[];
  /** The content loader, debug placement and drawn counts behind the `content` block (`contentFacts`). */
  stage: ContentStage;
  /** Scenery's content (trees, props, rock, understorey, trunks) behind `content.drawn`. */
  tiers: SceneryDrawn;
}

// Compile-time checks: the tree species union mirrors treeKit, and the probe's result is the hook's plain type.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const TREE_SPECIES_MATCH: Same<TreeSpecies, KitSpecies> = true;
const PROBE_MATCH: Awaited<ReturnType<typeof probeActors>> extends ActorProbeResult ? true : false = true;
void TREE_SPECIES_MATCH;
void PROBE_MATCH;

const TREE_NAME = /^tree-(pine|fir|aspen)-([012])$/;

/** `tree-${species}-${lod}` → its species and LOD (null for any other name). */
export function parseTreeMesh(name: string): { species: TreeSpecies; lod: 0 | 1 | 2 } | null {
  const m = TREE_NAME.exec(name);
  return m ? { species: m[1] as TreeSpecies, lod: Number(m[2]) as 0 | 1 | 2 } : null;
}

/** Triangles per instance: index count / 3, or position count / 3 for non-indexed geometry. */
export function triangleCount(g: BufferGeometry): number {
  return Math.floor((g.index ? g.index.count : (g.getAttribute('position')?.count ?? 0)) / 3);
}

function inScene(o: Object3D): boolean {
  let p: Object3D | null = o;
  while (p.parent) p = p.parent;
  return (p as Object3D & { isScene?: boolean }).isScene === true;
}

function layer(m: Mesh | InstancedMesh, count = 'count' in m ? (m as InstancedMesh).count : 1): LayerStat {
  return { attached: inScene(m), visible: m.visible, count, castShadow: m.castShadow };
}

/** LUT edge size when the calm and fire LUTs match (cubes), else -1. */
function lutSize(a: LutImage, b: LutImage): number {
  const x = a.image;
  const y = b.image;
  return x.width === y.width && x.height === y.height && x.depth === y.depth && x.width === x.height && x.width === x.depth ? x.width : -1;
}

function shadowMode(src: ThreeDiagSource): ShadowMode {
  if (src.sun.castShadow) return 'map';
  return src.art.shadows === 'blob' ? 'blobs' : 'none';
}

const uses = (meshes: readonly Mesh[], mat: Material | null | undefined): boolean => !!mat && meshes.some((m) => m.material === mat && inScene(m));

function actorFacts(a: ThreeDiagSource['actors']): ThreeDiagnostics['actors'] {
  const foxMeshes: Mesh[] = [];
  a.foxRoot.traverse((o) => void ((o as Mesh).isMesh && foxMeshes.push(o as Mesh)));
  const layers = {
    fox: { lit: uses(foxMeshes, a.foxLook.lit), contour: uses(foxMeshes, a.foxLook.contour), legacyHalo: uses(foxMeshes, a.halo?.fox) },
  } as Record<ActorFamily, ActorLayers>;
  const drawn = { fox: a.foxRoot.visible && inScene(a.foxRoot) ? 1 : 0 } as Record<ActorFamily, number>;
  for (const sp of SPECIES_ORDER) {
    const meshes = a.species[sp].meshes;
    const look = a.looks[sp];
    layers[sp] = { lit: uses(meshes, look.lit), contour: uses(meshes, look.contour), legacyHalo: uses(meshes, a.halo?.animal) };
    // The first mesh of a species is its body; the draw counts its animals.
    const body = meshes[0];
    drawn[sp] = body && body.visible && inScene(body) ? a.species[sp].count : 0;
  }
  return { layers, drawn, drawnKinds: [...a.rabbitKinds], foxLook: { smoke: a.foxLook.smokeK, backlit: a.foxLook.backlit } };
}

function detailFacts(src: ThreeDiagSource): NonNullable<ThreeDiagnostics['detail']> {
  const column = (m: InstancedMesh, k: 12 | 14): number[] => {
    const a = m.instanceMatrix.array;
    const out: number[] = [];
    for (let i = 0; i < m.count; i++) out.push(a[i * 16 + k] ?? 0);
    return out;
  };
  const surf = src.terrain.ground.geometry.getAttribute('aSurf');
  const groundSurface = { grass: 0, ash: 0, burning: 0 };
  if (surf) {
    for (let i = 0; i < surf.count; i++) {
      if (surf.getX(i) > 0.5) groundSurface.grass++;
      if (surf.getY(i) > 0.5) groundSurface.ash++;
      if (surf.getZ(i) > 0.5) groundSurface.burning++;
    }
  }
  return { shrubX: column(src.terrain.shrubs, 12), propZ: column(src.props.mesh, 14), groundSurface };
}

/** The typed snapshot of the last drawn frame. A fresh plain object per call; `detail` only when asked for. */
export function readThreeDiagnostics(src: ThreeDiagSource, opts: DiagnosticsOptions = {}): ThreeDiagnostics {
  const { post, sky, forest } = src;
  const g = post.grade;
  const gu = g.uniforms;
  const passes = post.composer.passes;
  const t = src.terrain;
  const forestMeshes: ForestMeshStat[] = [];
  for (const m of forest.meshes) {
    const id = parseTreeMesh(m.name);
    if (!id) continue;
    const mat = m.material as Material;
    forestMeshes.push({ ...id, visible: m.visible, count: m.count, triangles: triangleCount(m.geometry), alphaToCoverage: mat.alphaToCoverage });
  }
  const ridges = src.ridges.meshes.filter((r) => r.visible);
  const d: ThreeDiagnostics = {
    kind: '3d',
    tier: src.tier,
    mode: src.mode,
    nearness: src.n,
    effects: {
      post: post.enabled,
      grade: { final: post.enabled && passes[passes.length - 1] === g && g.renderToScreen, lut: gu.uLutOn.value === 1, lutSize: lutSize(gu.uLutA.value, gu.uLutB.value), blend: gu.uG.value },
      vignette: { source: post.enabled ? 'grade' : 'overlay', alpha: post.enabled ? gu.uVigA.value : sky.overlayU.uVignetteA.value, overlayAlpha: sky.overlayU.uVignetteA.value },
      godRays: { on: post.rays.enabled, composited: gu.uRaysOn.value === 1, weight: post.rays.weight, source: [post.rays.src.x, post.rays.src.y] },
      shadows: { mode: shadowMode(src), mapSize: src.sun.castShadow ? src.sun.shadow.mapSize.x : 0 },
      smokeFrozen: src.smoke.fx.uFrozen.value > 0.5,
    },
    layers: {
      ground: layer(t.ground),
      water: layer(t.water, t.water.visible ? t.waterCount : 0),
      shrubs: layer(t.shrubs),
      tufts: layer(t.tufts),
      props: layer(src.props.mesh),
      treeBlobs: layer(src.treeBlobs.mesh),
    },
    forest: {
      meshes: forestMeshes,
      alphaToCoverage: forest.shared.uA2C.value === 1,
      motion: { flutter: forest.shared.uFlutter.value > 0, gusts: forest.shared.uGust.value > 0, swayZ: forest.shared.uSwayZ.value > 0 },
    },
    sky: {
      horizonY: sky.anchorU.uHorizonY.value,
      cloudOctaves: sky.anchorU.uCloudOct.value,
      cloudDrift: sky.cloudDrift,
      sun: { x: sky.sun.x, y: sky.sun.y, r: sky.sun.z, alpha: sky.sun.w },
    },
    ridges: { drawn: ridges.length, haze: ridges.map((r) => Number(r.material.uniforms.uN?.value ?? 0)) },
    inset: { id: src.insetId, sky: src.skyAnchor.insetSky.drawn ? { horizonY: src.skyAnchor.insetSky.horizonY, sunAlpha: src.skyAnchor.insetSky.sunAlpha } : null },
    actors: actorFacts(src.actors),
    labels: { firebreakAgeS: src.fbT0 < 0 ? null : src.clock - src.fbT0 },
  };
  if (opts.detail) d.detail = detailFacts(src);
  const content = contentFacts(src.stage, opts.content === true, src.tiers);
  if (content) d.content = content;
  if (opts.shelter) d.shelters = src.actors.shelters();
  if (opts.leavers) d.leavers = src.actors.leavers();
  return d;
}
