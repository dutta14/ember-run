import { Color, SkinnedMesh, Vector4, type Object3D } from 'three';
import type { Tier } from '../../../content/contract';
import { parseManifest } from '../../../content/manifest';
import { ContentRegistry } from '../../../content/registry';
import { FOX } from '../../../config/rules/fox';
import { SIM } from '../../../config/rules/engine';
import { TERRAIN } from '../../../config/rules/world';
import { RENDER3D } from '../../../config/look/camera';
import type { Rabbit, RabbitState } from '../../../sim/followers';
import type { Species } from '../../../sim/species';
import type { World } from '../../../sim/world';
import { CELL_BURNT } from '../../../sim/fire';
import { createRefuge, type Refuge } from '../../../sim/refuges';
import { createFoxPose, type FoxPose } from '../../shared/view3d';
import { createContentLoader, type ContentLoader } from '../content/loader';
import { createFrame, type Frame } from '../frame';
import { createFogUniforms } from '../materials';
import { ActorsView } from './view';

/**
 * The whole actor view built from the shipped species manifest, as the game builds it (the studio stage's harness
 * without the stage), on a flat world with an optional stream at [−HALF, HALF) and no fire (M9.985 R2; shared with
 * M9.99's leaver tests). Call `disposeRigs` after each test.
 */

export const REFUGE = 7;
export const HALF = 3;
function speciesManifest(): ContentRegistry {
  const files = import.meta.glob<unknown>('../../../../content/species/*.json', { eager: true, import: 'default' });
  const keyed: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(files)) keyed[k.replace(/^(\.\.\/)+/, '/')] = v;
  return new ContentRegistry(parseManifest(keyed, {}, null));
}

export interface Rig {
  view: ActorsView;
  loader: ContentLoader;
  f: Frame;
  world: { time: number; terrain: { heightAt(x: number): number; isWater(c: number): boolean }; fire: { isBurning(c: number): boolean; cellState(c: number, layer: number): number }; fox: { x: number }; followers: { carried: number[] } };
  pose: FoxPose;
  refuges: { get(id: number): Refuge | undefined };
  /** Water under [−HALF, HALF) when on. */
  stream: { on: boolean };
}

export const built: Pick<Rig, 'view' | 'loader'>[] = [];

/** The view, its loader and a frame over the whole play window (any world; set `f.world`). */
export async function buildView(tier: Tier = 'high', reducedMotion = false): Promise<Pick<Rig, 'view' | 'loader' | 'f'>> {
  const fog = createFogUniforms();
  const ember = { uEmber: { value: new Vector4() }, uEmberCol: { value: new Color() } };
  const loader = createContentLoader(speciesManifest(), { fog, ember });
  await loader.preload(tier);
  const view = new ActorsView(fog, { value: 0 }, false, loader, ember);
  const f = createFrame(tier, { reducedMotion, reducedFlash: false });
  f.title = false;
  f.alpha = 1;
  f.c0 = -60;
  f.c1 = 60;
  f.viewL = -60;
  f.viewR = 60;
  built.push({ view, loader });
  return { view, loader, f };
}

export async function rig(tier: Tier = 'high', reducedMotion = false): Promise<Rig> {
  const { view, loader, f } = await buildView(tier, reducedMotion);
  const stream = { on: false };
  const inStream = (c: number): boolean => stream.on && c >= -HALF && c < HALF;
  const world = {
    time: 0,
    terrain: { heightAt: (x: number) => (inStream(Math.floor(x)) ? -TERRAIN.WATER_DEPTH : 0), isWater: inStream },
    // No fire; every dry column burnt, so a leaver walks off (M9.99).
    fire: { isBurning: () => false, cellState: () => CELL_BURNT },
    fox: { x: 0 },
    followers: { carried: [] as number[] },
  };
  const refuge = createRefuge({ kind: 'stream', id: REFUGE, x0: -HALF, x1: HALF, bedY: -TERRAIN.WATER_DEPTH, waterY: 0 });
  f.world = world as unknown as World;
  return { view, loader, f, world, pose: createFoxPose(), refuges: { get: (id) => (id === REFUGE ? refuge : undefined) }, stream };
}

export function animal(id: number, kind: Species, state: RabbitState, x = 0, vx = 0): Rabbit {
  const refuge = state === 'sheltered' || state === 'banked' || state === 'escaping';
  return { id, kind, x, y: refuge ? -TERRAIN.WATER_DEPTH : 0, prevX: x - vx * SIM.DT, prevY: refuge ? -TERRAIN.WATER_DEPTH : 0, vx, state, delaySteps: 0, refugeId: refuge ? REFUGE : -1, scareT: 0, lineFullNotified: false, stateT: 0 };
}

/**
 * One fixed sim step at step index `i`: the fox runs at `vx` (facing its sign), the animals move by their own vx.
 * `paused`: the game's paused frame (no clock, no dt, nothing moves).
 */
export function step(r: Rig, i: number, animals: readonly Rabbit[], vx: number = FOX.RUN_SPEED, foxVisible = true, paused = false): void {
  const t = i * SIM.DT;
  r.world.time = t;
  r.world.followers.carried = animals.filter((a) => a.state === 'carried').map((a) => a.id);
  r.f.time = t;
  r.f.dt = paused ? 0 : SIM.DT;
  const p = r.pose;
  p.vx = vx;
  p.facing = vx < 0 ? -1 : 1;
  p.grounded = true;
  p.y = 0;
  p.vy = 0;
  for (const a of animals) {
    a.prevX = a.x;
    a.x += a.vx * r.f.dt;
  }
  // The sim escapes only a banked animal and a leaver starts from where it was drawn (M9.99): step 0 draws it banked.
  const held = i === 0 ? animals.filter((a) => a.state === 'escaping') : [];
  for (const a of held) a.state = 'banked';
  r.view.update(r.f, { pose: p, foxVisible, carried: -1, scale: RENDER3D.ACTOR_SCALE, base: RENDER3D.ACTOR_SCALE }, animals, r.refuges, []);
  for (const a of held) a.state = 'escaping';
  r.view.group.updateMatrixWorld(true);
}

/** Every visible skinned copy root of content id `id`. */
export function copies(r: Rig, id: string): Object3D[] {
  const roots = new Set<Object3D>();
  for (const m of r.view.drawMeshes(id)) if (m.parent?.visible) roots.add(m.parent);
  return [...roots];
}

/** Every bone's world matrix and every copy root's matrix of every species draw, flattened (bit-level comparison). */
export function snapshot(r: Rig): number[] {
  const out: number[] = [];
  for (const id of ['rabbit', 'deer', 'owlet']) {
    for (const m of r.view.drawMeshes(id)) {
      const root = m.parent;
      if (!root) continue;
      out.push(root.visible ? 1 : 0, ...root.matrixWorld.elements);
      if (m instanceof SkinnedMesh) for (const b of m.skeleton.bones) out.push(...b.matrixWorld.elements);
    }
  }
  out.push(...r.view.fox.root.matrixWorld.elements);
  return out;
}

/** Dispose every rig built since the last call. */
export function disposeRigs(): void {
  for (const r of built.splice(0)) {
    r.view.dispose();
    r.loader.destroy();
  }
}
