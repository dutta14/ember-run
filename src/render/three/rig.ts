import { PerspectiveCamera, Vector3 } from 'three';
import type { ScreenPoint } from '../../game/debugHook';
import { FRAMING } from '../../config/look/framing';
import { RENDER, RENDER3D } from '../../config/look/camera';
import { valueNoise1D } from '../../sim/noise';
import type { Terrain } from '../../sim/terrain';
import { smoothDamp, targetFraming, type Framing, type FramingInput, type Spring } from '../shared/framing';
import { basePpmFor, dollyDistance, groundTrend, visibleWidth2d, zoomRange3d, type ZoomRange } from '../shared/view3d';

const DEG = Math.PI / 180;
/** M4.5 M2: a handheld drift in calm framing only (fidelity audit M2). */
export const DRIFT = { DEG: 0.04, HZ: 0.15, FADE_S: 1.2 } as const;

/** Inputs for one framing update (play mode). */
interface RigTargets {
  frontX: number | null;
  spotX: number | null;
  focusX: number | null;
  /** Small viewports with a live inset ease the calm anchor to INSET_ANCHOR_SMALL. */
  insetLive: boolean;
}

/**
 * Side-on 3D camera rig (design spec §1). The 2D framing springs run unchanged on `zoom`,
 * `anchor` and `wide`; the dolly distance is derived so the same metres are visible across
 * the gameplay plane as in 2D. Shake is rotational.
 */
export class CameraRig {
  readonly camera = new PerspectiveCamera(RENDER3D.FOV, 1, RENDER3D.NEAR, RENDER3D.FAR);
  w = 1;
  h = 1;
  aspect = 1;
  uiScale = 1;
  basePpm: number = RENDER.BASE_PX_PER_M;
  small = false;
  calmAnchor: number = RENDER.FOX_ANCHOR;
  readonly zr: ZoomRange = { calm: FRAMING.ZOOM_CALM, min: FRAMING.ZOOM_MIN };
  /** Look-ahead point (m) and smoothed ground trend (m). */
  camX = 0;
  camY = 0;
  /** Current derived dolly distance and target. */
  dist = 30;
  tx = 0;
  ty = 0;
  pitch: number = RENDER3D.PITCH;
  trauma = 0;
  /** M3: landing dip (m, decays fast) and FOV widening (deg) from dash/speed. */
  private kickY = 0;
  private fovKick = 0;
  private fovSpeed = 0;
  private fovNow: number = RENDER3D.FOV;
  /** Visible half-range on z = 0 (m). */
  left = 0;
  right = 0;
  /** Actor scale (fox), including the wide-framing boost. */
  actorScale: number = RENDER3D.ACTOR_SCALE;
  readonly zoomS: Spring = { value: FRAMING.ZOOM_CALM, vel: 0 };
  readonly anchorS: Spring = { value: RENDER.FOX_ANCHOR, vel: 0 };
  readonly wideS: Spring = { value: 0, vel: 0 };
  private readonly framing: Framing = { zoom: 1, anchor: 0, wide: 0 };
  private readonly fin: FramingInput = { viewW: 1, basePpm: 1, foxX: 0, calmAnchor: 0, calmZoom: 1, frontX: null, spotX: null, focusX: null };
  private time = 0;
  private overT = -1;
  private yaw = 0;
  /** M2 calm drift amplitude 0..1 (eases in and out so the camera never pops). */
  drift = 0;

  private readonly pv = new Vector3();

  /** M5 debug hook: world points → CSS px and NDC depth through the current camera (depth > 1 = behind it). */
  projectToScreen(points: readonly (readonly [number, number, number])[]): ScreenPoint[] {
    this.camera.updateMatrixWorld();
    return points.map(([x, y, z]) => {
      const v = this.pv.set(x, y, z).project(this.camera);
      return { x: (v.x * 0.5 + 0.5) * this.w, y: (0.5 - v.y * 0.5) * this.h, depth: v.z };
    });
  }

  resize(w: number, h: number): void {
    this.w = Math.max(1, w);
    this.h = Math.max(1, h);
    this.aspect = this.w / this.h;
    this.uiScale = Math.min(RENDER.SCALE_MAX, Math.max(RENDER.SCALE_MIN, this.h / RENDER.BASE_VIEW_H));
    this.basePpm = basePpmFor(this.h);
    this.small = this.h < RENDER.SMALL_VIEW_H;
    zoomRange3d(this.w, this.h, this.small ? FRAMING.ZOOM_CALM_SMALL : FRAMING.ZOOM_CALM, FRAMING.ZOOM_MIN, this.zr);
    if (this.aspect < 1) {
      this.zr.calm *= FRAMING.ZOOM_PORTRAIT;
      this.zr.min *= FRAMING.ZOOM_PORTRAIT;
    }
    this.calmAnchor = this.small || this.aspect < RENDER.NARROW_ASPECT ? RENDER.FOX_ANCHOR_NARROW : RENDER.FOX_ANCHOR;
    this.camera.aspect = this.aspect;
    this.camera.updateProjectionMatrix();
  }

  snap(foxX: number, terrain: Terrain): void {
    this.camX = foxX;
    this.camY = groundTrend(terrain, foxX);
    this.zoomS.value = this.zr.calm;
    this.anchorS.value = this.calmAnchor;
    this.wideS.value = 0;
    this.zoomS.vel = this.anchorS.vel = this.wideS.vel = 0;
    this.trauma = 0;
    this.kickY = this.fovKick = this.fovSpeed = 0;
    this.overT = -1;
  }

  /** Landing dip (m); M3 feel. */
  kick(m: number): void {
    this.kickY = Math.max(this.kickY, m);
  }

  /** Dash FOV pulse (deg) and the sustained speed widening (deg). */
  widen(pulseDeg: number, speedDeg: number): void {
    if (pulseDeg > 0) this.fovKick = Math.max(this.fovKick, pulseDeg);
    this.fovSpeed = speedDeg;
  }

  addTrauma(v: number): void {
    this.trauma = Math.min(1, this.trauma + v);
  }

  /** Play-mode framing + follow (skipped while paused or over). */
  follow(terrain: Terrain, foxX: number, foxY: number, foxVx: number, tg: RigTargets, dt: number, reducedMotion: boolean): void {
    const i = this.fin;
    i.viewW = this.w;
    i.basePpm = this.basePpm;
    i.foxX = foxX;
    i.calmAnchor = this.small && tg.insetLive ? RENDER3D.INSET_ANCHOR_SMALL : this.calmAnchor;
    i.calmZoom = this.zr.calm;
    i.frontX = tg.frontX;
    i.spotX = tg.spotX;
    i.focusX = tg.focusX;
    const f = targetFraming(i, this.framing);
    const st = reducedMotion ? FRAMING.SMOOTH_S_REDUCED : FRAMING.SMOOTH_S;
    smoothDamp(this.zoomS, Math.max(this.zr.min, f.zoom), st, dt);
    smoothDamp(this.anchorS, f.anchor, st, dt);
    smoothDamp(this.wideS, f.wide, st, dt);
    const targetX = foxX + Math.min(4, Math.max(-2, 0.35 * foxVx));
    this.camX += (targetX - this.camX) * (1 - Math.exp(-dt / 0.18));
    this.camY += (groundTrend(terrain, foxX) - this.camY) * (1 - Math.exp(-dt / 0.35));
    this.place(this.zoomS.value, this.anchorS.value, this.wideS.value);
    // Top push: keep the fox's head below 20% from the top.
    const hv = this.dist * Math.tan((RENDER3D.FOV * DEG) / 2) * 2;
    const head = foxY + 1.2;
    const topY = this.ty + hv * (0.5 - 0.2);
    if (head > topY) {
      this.camY += head - topY;
      this.place(this.zoomS.value, this.anchorS.value, this.wideS.value);
    }
  }

  /** Derive dolly distance + target from the smoothed framing. */
  place(zoom: number, anchor: number, wide: number): void {
    const W = visibleWidth2d(this.w, this.basePpm, zoom);
    this.dist = dollyDistance(W, this.aspect);
    const H = W / this.aspect;
    const gl = this.small ? RENDER3D.GROUND_LINE_SMALL : RENDER3D.GROUND_LINE;
    const g0 = gl[0] ?? 0.7;
    const g1 = gl[1] ?? 0.76;
    const ground = g0 + (g1 - g0) * wide;
    this.tx = this.camX + (0.5 - anchor) * W;
    this.ty = this.camY + (ground - 0.5) * H;
    this.left = this.tx - W / 2;
    this.right = this.tx + W / 2;
    const base = this.small ? RENDER3D.ACTOR_SCALE_SMALL : RENDER3D.ACTOR_SCALE;
    this.actorScale = base * (1 + 0.25 * wide);
  }

  /** Title composition: fixed dolly, ground at RENDER3D.TITLE_GROUND_LINE (M96-13 actor lane), fox at 0.62 of the width, slow sway. */
  title(terrain: Terrain, foxX: number, dt: number, reducedMotion: boolean): void {
    this.time += reducedMotion ? 0 : dt;
    const D = RENDER3D.TITLE_DIST;
    this.dist = D;
    const H = 2 * D * Math.tan((RENDER3D.FOV * DEG) / 2);
    const W = H * this.aspect;
    const foxFrac = this.w >= 768 ? RENDER3D.TITLE_FOX_FRAC : this.calmAnchor;
    const drift = reducedMotion ? 0 : 2.5 * Math.sin((2 * Math.PI * this.time) / 40);
    this.camX = foxX;
    this.camY = groundTrend(terrain, foxX);
    this.tx = foxX + (0.5 - foxFrac) * W + drift;
    const ground = this.h <= RENDER3D.TITLE_SHORT_MAX_H ? RENDER3D.TITLE_GROUND_LINE_SHORT : RENDER3D.TITLE_GROUND_LINE;
    this.ty = this.camY + (ground - 0.5) * H;
    this.left = this.tx - W / 2;
    this.right = this.tx + W / 2;
    this.pitch = RENDER3D.TITLE_PITCH;
    this.yaw = reducedMotion ? 0 : 2.5 * DEG * Math.sin((2 * Math.PI * this.time) / 24);
    this.actorScale = this.small ? RENDER3D.ACTOR_SCALE_SMALL : RENDER3D.ACTOR_SCALE;
    this.trauma = 0;
    this.kickY = this.fovKick = this.fovSpeed = 0;
    this.apply(false);
  }

  /** Per-frame camera transform (play / paused / over). */
  update(dt: number, mode: 'play' | 'paused' | 'over', shakeOn: boolean, reducedMotion: boolean): void {
    this.time += dt;
    this.yaw = 0;
    this.trauma = Math.max(0, this.trauma - 1.8 * dt);
    this.kickY *= Math.exp(-dt * 12);
    this.fovKick *= Math.exp(-dt * 5);
    if (reducedMotion || mode !== 'play') this.kickY = this.fovKick = this.fovSpeed = 0;
    if (mode === 'over') {
      if (this.overT < 0) this.overT = 0;
      this.overT += dt;
      const k = reducedMotion ? 0 : 1 - Math.pow(1 - Math.min(1, this.overT / 2.4), 3);
      this.place(this.zoomS.value, this.anchorS.value, this.wideS.value);
      this.dist *= 1 + 0.12 * k;
      this.pitch = RENDER3D.PITCH + (-5 - RENDER3D.PITCH) * k;
    } else {
      this.overT = -1;
      this.pitch = RENDER3D.PITCH;
    }
    // Calm = playing, the fire framing not pulled wide and no shake. Fades over FADE_S either way.
    const calm = mode === 'play' && !reducedMotion && this.trauma < 0.05 ? Math.max(0, 1 - 4 * this.wideS.value) : 0;
    this.drift += (calm - this.drift) * Math.min(1, dt / DRIFT.FADE_S);
    if (reducedMotion) this.drift = 0;
    this.apply(shakeOn && mode === 'play' && !reducedMotion);
  }

  private apply(shake: boolean): void {
    const p = this.pitch * DEG;
    const c = this.camera;
    const fov = RENDER3D.FOV + this.fovKick + this.fovSpeed;
    if (Math.abs(fov - this.fovNow) > 0.005) {
      this.fovNow = fov;
      c.fov = fov;
      c.updateProjectionMatrix();
    }
    const ty = this.ty - this.kickY;
    c.position.set(this.tx + Math.sin(this.yaw) * this.dist * Math.cos(p), ty - Math.sin(p) * this.dist, this.dist * Math.cos(p) * Math.cos(this.yaw));
    c.lookAt(this.tx, ty, 0);
    if (this.drift > 0.001) {
      const a = DRIFT.DEG * DEG * this.drift;
      const s = this.time * DRIFT.HZ;
      c.rotateX(a * valueNoise1D(s, 71));
      c.rotateY(a * valueNoise1D(s, 83));
    }
    if (shake && this.trauma > 0) {
      const a = this.trauma * this.trauma;
      c.rotateX(0.18 * DEG * a * valueNoise1D(this.time * 22, 11));
      c.rotateY(0.18 * DEG * a * valueNoise1D(this.time * 22, 29));
      c.rotateZ(0.35 * DEG * a * valueNoise1D(this.time * 22, 47));
    }
    c.updateMatrixWorld();
  }

  /** Pixels per metre on the gameplay plane. */
  get ppm(): number {
    return this.h / (2 * this.dist * Math.tan((RENDER3D.FOV * DEG) / 2));
  }
}
