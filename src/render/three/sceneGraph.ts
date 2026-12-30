import { InstancedMesh, Mesh, MeshLambertMaterial, Scene, type WebGLRenderer } from 'three';
import { ActorsView } from './actors/view';
import { Backdrop } from './backdrop';
import { FireView } from './fire';
import { Forest } from './forest';
import { InsetView } from './inset';
import { JuiceView } from './juice';
import { SceneLighting, sunDir } from './lighting';
import type { HandleOf } from './content/kit';
import { onScreen } from './content/onScreen';
import type { ContentPrelude } from './content/prelude';
import { ContentTiers } from './content/tiers';
import type { FogUniforms } from './materials';
import { Overlay } from './overlay';
import { Post } from './post';
import { PropsView } from './props';
import type { PropHandle, PropId } from './propPack';
import { RefugeLayer } from './refuge';
import { Ridges } from './ridges';
import { CameraRig } from './rig';
import { SunShadow, TreeBlobs } from './shadows';
import { SkyQuads } from './sky';
import { Scenery } from './scenery';
import { SkyAnchor } from './skyAnchor';
import { SmokeView } from './smoke';
import { TerrainView } from './terrain';
import { TreesView } from './trees';
import type { Species } from './treeSpecies';

/** Every drawable and its scene, built once. The owners that wrap them take over their disposal. */
export interface SceneViews {
  scene: Scene;
  rig: CameraRig;
  fog: FogUniforms;
  time: { value: number };
  scenery: Scenery;
  lighting: SceneLighting;
  treeBlobs: TreeBlobs;
  insetView: InsetView;
  fire: FireView;
  smoke: SmokeView;
  actors: ActorsView;
  refuge: RefugeLayer;
  juice: JuiceView;
  overlay: Overlay;
  post: Post;
  sunShadow: SunShadow;
}

/**
 * Builds the scene in the M5 order, once the critical content is loaded (the actors draw its handles). The order is
 * the draw order (`scene.add`), and Object3D / material ids follow construction, so keep both exactly;
 * `renderParity.test.ts` pins them.
 */
export function buildScene(gl: WebGLRenderer, host: HTMLElement, content: ContentPrelude): SceneViews {
  const scene = new Scene();
  const rig = new CameraRig();
  const { fog } = content;
  const time = { value: 0 };
  const sky = new SkyQuads();
  const ridges = new Ridges();
  const skyAnchor = new SkyAnchor();
  const treeBlobs = new TreeBlobs(sunDir());
  const insetView = new InsetView();
  const lighting = new SceneLighting(gl, fog);
  const { hemi, sun, lights } = lighting;
  scene.add(hemi, sun, sun.target);
  for (const l of lights) scene.add(l);
  // M9 WP-3: scenery draws content kits; an authored tree or prop moves to a new tier's handle through `tiers`.
  const tiers = new ContentTiers(content.loader);
  const tree = (sp: Species): HandleOf<'kit'> => tiers.claim(sp, ['kit'], { rebuild: (h) => forest.redraw(sp, h), count: () => forest.drawnOf(sp), wanted: () => forest.pushedOf(sp) });
  // Trunks, shrubs and tufts line every play frame, so they need no `wanted`.
  const shown = (m: InstancedMesh): number => (onScreen(m) ? m.count : 0);
  const forest = new Forest(fog, { pine: tree('pine'), fir: tree('fir'), aspen: tree('aspen') });
  const backdrop = new Backdrop(fog, forest, tiers.claim('trunk', ['kit'], { count: (): number => shown(backdrop.fg) }));
  const terrain = new TerrainView(fog, { shrub: tiers.claim('shrub', ['kit'], { count: (): number => shown(terrain.shrubs) }), tuft: tiers.claim('tuft', ['kit'], { count: (): number => shown(terrain.tufts) }) });
  const trees = new TreesView(forest);
  const fire = new FireView(fog, time, lights);
  const smoke = new SmokeView(fog, time);
  smoke.preheat = fire.preheat;
  smoke.front = fire.front;
  // ── M3.7 B: world detail ──
  const prop = (id: PropId): PropHandle => tiers.claim(id, ['kit', 'model'], { rebuild: (h) => props.redraw(id, h), count: () => (onScreen(props.mesh) ? props.drawnOf(id) : 0), wanted: () => props.drawnOf(id) });
  const props = new PropsView(fog, { boulder: prop('boulder'), log: prop('log'), stump: prop('stump') });
  // ── M4.5 A1: the legacy halo is off by default (art review §3); `?halo=1` brings it back for comparison ──
  const haloOn = typeof location !== 'undefined' && new URLSearchParams(location.search).get('halo') === '1';
  const actors = new ActorsView(fog, time, haloOn, content.loader, content.ember);
  const refuge = new RefugeLayer(fog, time, tiers.claim('refuge-rock', ['model'], { rebuild: (h) => refuge.redraw(h), count: (): number => refuge.rocksShown, wanted: (): number => refuge.rocks }), content.loader);
  const juice = new JuiceView(fog, time);
  scene.add(sky.sky, sky.overlay);
  for (const r of ridges.meshes) scene.add(r);
  for (const m of forest.meshes) scene.add(m);
  scene.add(forest.contact);
  scene.add(backdrop.fg);
  scene.add(terrain.ground, terrain.water, terrain.shrubs, terrain.tufts);
  scene.add(fire.flames.mesh, fire.glows.mesh, fire.sparks.mesh);
  scene.add(smoke.batch.mesh);
  scene.add(props.mesh);
  scene.add(juice.puffs.mesh, juice.glows.mesh, juice.rings.mesh);
  scene.add(actors.group);
  scene.add(refuge.group);
  const overlay = new Overlay(host);
  const post = new Post(gl, scene, rig.camera);
  // ── M3.7 A: light and grade ──
  const sunShadow = new SunShadow(sun, sunDir());
  scene.add(treeBlobs.mesh);
  terrain.ground.receiveShadow = true;
  for (const m of forest.meshes) m.receiveShadow = m.name.endsWith('-0');
  // Casters (draw budget): the fox torso and the rabbit bodies, one shadow draw each (the first lit mesh of
  // each kind; not outlines, halos or sprite batches). Trees via Forest.setShadows; props: B sets castShadow.
  let foxCast = false;
  let rabbitCast = false;
  actors.group.traverse((o) => {
    if (!(o instanceof Mesh) || !(o.material instanceof MeshLambertMaterial)) return;
    const inst = o instanceof InstancedMesh;
    if (inst && !rabbitCast) rabbitCast = o.castShadow = true;
    else if (!inst && !foxCast) foxCast = o.castShadow = true;
  });
  const scenery = new Scenery({ sky, ridges, skyAnchor, forest, backdrop, terrain, trees, props, tiers });
  return { scene, rig, fog, time, scenery, lighting, treeBlobs, insetView, fire, smoke, actors, refuge, juice, overlay, post, sunShadow };
}

/** Releases every view in the M5 order (backdrop first, the actor stage's sensor PBOs and content next, lights last); the GL context goes after. */
export function disposeScene(v: SceneViews, stage: { dispose(): void }): void {
  const s = v.scenery;
  s.backdrop.dispose();
  s.tiers.dispose();
  stage.dispose(); // ── M4.5 A1: the sensor; M8: content handles ──
  s.ridges.dispose();
  s.forest.dispose();
  s.terrain.dispose();
  s.trees.dispose();
  v.fire.flames.dispose();
  v.fire.glows.dispose();
  v.fire.sparks.dispose();
  v.smoke.dispose();
  s.props.dispose();
  v.juice.dispose();
  v.actors.dispose();
  v.refuge.dispose();
  s.sky.dispose();
  v.insetView.dispose();
  v.post.dispose();
  v.treeBlobs.dispose();
  v.overlay.dispose();
  v.lighting.dispose();
}
