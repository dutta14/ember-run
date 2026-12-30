import type { WebGLRenderer, Camera, Scene } from 'three';
import { RENDER3D } from '../../config/look/camera';
import type { Rabbit } from '../../sim/followers';
import type { RefugeLookup } from '../../sim/refugeRegistry';
import type { World } from '../../sim/world';
import type { DebugAsset, RenderMode } from '../types';
import type { FoxPose } from '../shared/view3d';
import type { ActorInput } from './actors/parts';
import type { ActorsView } from './actors/view';
import type { ContentLoader } from './content/loader';
import type { ContentTiers } from './content/tiers';
import type { LookContext } from './content/types';
import type { Display } from './display';
import type { DebugPlace } from './content/debugPlace';
import type { Frame } from './frame';
import { ContrastSensor, type SenseBox } from './look';
import { probeActors } from './look/probe';
import type { RefugeLayer } from './refuge';
import type { CameraRig } from './rig';
import { ACTOR_STAGE_3D } from '../../config/look/actors/stage';

const NO_REFUGES: RefugeLookup = { get: () => undefined };

/**
 * The actor stage: fox, rabbits and refuges (or the title cast), the M4.5 contrast sensor and debug perimeter
 * probe, and the screen boxes they measure. All projections go through `display.project`.
 */
export class ActorStage {
  /** M4.5 A1 fix: async contrast sensor (real ground L behind each actor), made on the first drawn frame. */
  sensor: ContrastSensor | null = null;
  /** Fox height in CSS px on the last frame. */
  foxPx = 0;
  /** `?debug=1&asset=<id>`: the placed entry, made on the first frame after the diagnostics chunk loads. */
  place: DebugPlace | null = null;
  private readonly input: ActorInput;
  private readonly titleRabbit: Rabbit[] = [
    { id: 9999, kind: 'rabbit', x: ACTOR_STAGE_3D.TITLE_RABBIT_X, y: 0, prevX: ACTOR_STAGE_3D.TITLE_RABBIT_X, prevY: 0, vx: 0, state: 'idle', delaySteps: 0, refugeId: -1, scareT: 0, lineFullNotified: false, stateT: 0 } as Rabbit,
  ];
  // ── M4.5 A1: debug perimeter probe (scripts/m45-actor-shots.mjs via window.__ember.probeActors) ──
  private probeReq: ((r: ReturnType<typeof probeActors>) => void) | null = null;

  constructor(
    readonly actors: ActorsView,
    readonly refuge: RefugeLayer,
    private readonly display: Display,
    pose: FoxPose,
    /** M8: content entries (manifest → handles), preloaded before the scene was built (`contentPrelude`). */
    readonly content: ContentLoader,
    /** The scene's fog and ember, for a placed kit's look (`?asset=`). */
    private readonly look: LookContext,
    private readonly asset?: DebugAsset,
  ) {
    this.input = { pose, foxVisible: true, carried: -1, scale: RENDER3D.ACTOR_SCALE, base: RENDER3D.ACTOR_SCALE };
  }

  reset(): void {
    this.actors.reset();
    this.refuge.reset();
    this.place?.reset();
  }

  update(f: Frame, world: World, pose: FoxPose, rig: CameraRig, diag: typeof import('./diagnostics') | null): void {
    const title = f.title;
    const input = this.input;
    input.pose = pose;
    input.foxVisible = pose.leaveT < 1;
    input.carried = !title && world.embers.carried ? world.embers.carried.life : -1;
    input.scale = rig.actorScale;
    input.base = rig.small ? RENDER3D.ACTOR_SCALE_SMALL : RENDER3D.ACTOR_SCALE;
    if (title) {
      const r = this.titleRabbit[0];
      if (r) r.y = r.prevY = world.terrain.heightAt(ACTOR_STAGE_3D.TITLE_RABBIT_X);
      this.actors.update(f, input, this.titleRabbit, NO_REFUGES, []);
      this.refuge.update(f, [], rig.left, rig.right);
    } else {
      this.actors.update(f, input, world.followers.rabbits, world.refuges, world.embers.drifts);
      this.refuge.update(f, world.refuges.all(), rig.left, rig.right, input.base);
    }
    this.actors.tiers.request(this.display.tier);
    if (this.asset && diag && !this.place) this.place = new diag.DebugPlace(this.content, this.asset, this.actors.group, this.look);
    this.place?.update(f, pose.x, pose.vx, this.actors.foxRoot.position.z, rig.actorScale, world.terrain, this.display.tier);
  }

  /**
   * On the finished frame: count each actor and `scenery` id's drawn copies (play only, M9 decision 52), answer a pending
   * debug probe, then tick the contrast sensor (not on the title).
   */
  sense(gl: WebGLRenderer, scene: Scene, camera: Camera, mode: RenderMode, scenery: Pick<ContentTiers, 'sense'>): void {
    const title = mode === 'title';
    if (mode === 'play') {
      this.actors.tiers.sense();
      scenery.sense();
    }
    if (this.probeReq) {
      const done = this.probeReq;
      this.probeReq = null;
      const t = this.actors.probeTargets();
      done(probeActors(gl, scene, camera, { ...t, boxes: this.rabbitBoxes(), names: this.actors.rabbitKinds }));
    }
    if (!this.sensor) {
      const ctx = gl.getContext();
      this.sensor = new ContrastSensor(typeof WebGL2RenderingContext !== 'undefined' && ctx instanceof WebGL2RenderingContext ? ctx : null);
      this.actors.sensedBgL = this.sensor.bgL;
    }
    const d = this.display;
    if (!title) this.sensor.tick(() => this.senseBoxes(), d.w, d.h, gl.domElement.width / Math.max(1, d.w));
    this.place?.sense(gl, d);
  }

  /** The contrast sensor's PBOs, the placed entry, then every content handle. */
  dispose(): void {
    this.sensor?.dispose();
    this.place?.dispose();
    this.content.destroy();
  }

  /** Record the fox's on-screen height (feet to top). */
  measureFox(): void {
    const { display: d, actors: a } = this;
    d.project(a.foxFeet.x, a.foxFeet.y, a.foxFeet.z);
    const fy = d.v.y;
    d.project(a.foxTop.x, a.foxTop.y, a.foxTop.z);
    this.foxPx = Math.abs(fy - d.v.y);
  }

  foxBox(): [number, number, number] {
    const { display: d, actors: a } = this;
    d.project(a.foxFeet.x, a.foxFeet.y, a.foxFeet.z);
    const x = d.v.x;
    const feet = d.v.y;
    d.project(a.foxTop.x, a.foxTop.y, a.foxTop.z);
    return [x, d.v.y, feet];
  }

  rabbitBoxes(): number[] {
    const d = this.display;
    const p = this.actors.rabbitPts;
    const out: number[] = [];
    for (let i = 0; i + 3 < p.length; i += 4) {
      d.project(p[i] ?? 0, p[i + 1] ?? 0, p[i + 2] ?? 0);
      const x = d.v.x;
      const feet = d.v.y;
      d.project(p[i] ?? 0, p[i + 3] ?? 0, p[i + 2] ?? 0);
      out.push(x, d.v.y, feet);
    }
    return out;
  }

  /** Measure every drawn actor's perimeter contrast on the next drawn frame (spec §2.5). Debug only. */
  probe(): ReturnType<typeof probeActors> {
    return new Promise((res) => {
      this.probeReq = (r) => void r.then(res);
    });
  }

  private senseBoxes(): SenseBox[] {
    const out: SenseBox[] = [];
    const A = this.actors;
    if (A.foxRoot.visible) {
      const [cx, top, feet] = this.foxBox();
      out.push({ key: A.foxLook.key, cx, top, feet, wk: A.foxLook.spec.senseW ?? ACTOR_STAGE_3D.SENSE_W });
    }
    const b = this.rabbitBoxes();
    const kinds = A.rabbitKinds;
    for (let i = 0; i + 2 < b.length; i += 3) {
      const key = kinds[i / 3];
      if (key === undefined) continue;
      out.push({ key, cx: b[i] ?? 0, top: b[i + 1] ?? 0, feet: b[i + 2] ?? 0, wk: A.looks[key].spec.senseW ?? ACTOR_STAGE_3D.SENSE_W });
    }
    return out;
  }
}
