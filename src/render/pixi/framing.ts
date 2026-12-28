import { FRAMING } from '../../config/look/framing';
import { RENDER } from '../../config/look/camera';
import type { Terrain } from '../../sim/terrain';
import type { World } from '../../sim/world';
import { smoothDamp, targetFraming, type Framing, type FramingInput, type Spring } from '../shared/framing';
import { Camera } from './camera';
import type { FoxPose } from './foxPose';
import type { ViewFlags } from './terrainView';

/** Drives the camera: eased zoom and anchor, story-beat holds, and the shakes the fox's own state sets off. */
export class CameraFraming {
  private readonly zoomS: Spring = { value: FRAMING.ZOOM_CALM, vel: 0 };
  private readonly anchorS: Spring = { value: RENDER.FOX_ANCHOR, vel: 0 };
  private readonly wideS: Spring = { value: 0, vel: 0 };
  private readonly framing: Framing = { zoom: 1, anchor: 0, wide: 0 };
  private readonly framingIn: FramingInput = { viewW: 1, basePpm: 1, foxX: 0, calmAnchor: 0, calmZoom: 1, frontX: null, spotX: null, focusX: null };
  private spotX = 0;
  private spotUntil = -1;
  private focusX = 0;
  private focusUntil = -1;
  private lastHeat = 0;
  private wasDashing = false;

  constructor(private readonly cam: Camera) {}

  reset(): void {
    this.spotUntil = this.focusUntil = -1;
    this.lastHeat = 0;
    this.wasDashing = false;
  }

  /** Cut to calm framing on the fox (a new run). */
  snap(world: World): void {
    const cam = this.cam;
    this.zoomS.value = cam.calmZoom;
    this.anchorS.value = cam.calmAnchor;
    this.wideS.value = 0;
    this.zoomS.vel = this.anchorS.vel = this.wideS.vel = 0;
    cam.setFraming(cam.calmZoom, cam.calmAnchor, 0);
    cam.snap(world.fox.x, Camera.targetY(world.terrain, world.fox.x));
  }

  /** Keep a spot fire's landing in view until view time `until`. */
  holdSpot(x: number, until: number): void {
    this.spotX = x;
    this.spotUntil = until;
  }

  /** Keep a story beat (a refuge, a stopped fire) in view until view time `until`. */
  holdFocus(x: number, until: number): void {
    this.focusX = x;
    this.focusUntil = until;
  }

  /** The title's still camera, looking at the fox at `foxX`. */
  frameTitle(terrain: Terrain, foxX: number): void {
    const cam = this.cam;
    cam.setFraming(cam.calmZoom, cam.calmAnchor, 0);
    // Wide screens: the fox sits right of the title column; narrow: at the normal anchor.
    const foxScreen = cam.w >= 768 ? cam.w * 0.68 : cam.anchorPx;
    cam.x = foxX - (foxScreen - cam.anchorPx) / cam.ppm;
    cam.y = Camera.targetY(terrain, foxX);
    cam.trauma = 0;
  }

  /** A run's camera: it follows the fox until the run is over, then holds. */
  frameRun(world: World, pose: FoxPose, time: number, dt: number, flags: ViewFlags): void {
    const cam = this.cam;
    if (!world.over) {
      if (dt > 0) {
        this.update(world, pose.x, time, dt, flags);
        cam.follow(pose.x, pose.y, pose.vx, world.terrain, dt);
      }
      if (world.fox.heat >= 0.85 && this.lastHeat < 0.85) cam.addTrauma(0.35);
      if (pose.dashing && !this.wasDashing) cam.addTrauma(0.1);
    }
    this.lastHeat = world.fox.heat;
    this.wasDashing = pose.dashing;
  }

  /** Eased zoom/anchor: calm running is close; the fire front, spot fires and refuge moments pull back. */
  private update(world: World, foxX: number, time: number, dt: number, flags: ViewFlags): void {
    const cam = this.cam;
    const i = this.framingIn;
    i.viewW = cam.w;
    i.basePpm = cam.basePpm;
    i.foxX = foxX;
    i.calmAnchor = cam.calmAnchor;
    i.calmZoom = cam.calmZoom;
    i.frontX = world.fire.burningCount > 0 ? world.fire.frontX + 1 : null;
    i.spotX = time < this.spotUntil ? this.spotX : null;
    i.focusX = time < this.focusUntil ? this.focusX : null;
    const f = targetFraming(i, this.framing);
    const st = flags.reducedMotion ? FRAMING.SMOOTH_S_REDUCED : FRAMING.SMOOTH_S;
    smoothDamp(this.zoomS, f.zoom, st, dt);
    smoothDamp(this.anchorS, f.anchor, st, dt);
    smoothDamp(this.wideS, f.wide, st, dt);
    cam.setFraming(this.zoomS.value, this.anchorS.value, this.wideS.value);
  }
}
