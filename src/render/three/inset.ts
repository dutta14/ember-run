import { HalfFloatType, Mesh, OrthographicCamera, PerspectiveCamera, PlaneGeometry, Scene, ShaderMaterial, Vector2, WebGLRenderTarget, type WebGLRenderer } from 'three';
import { INSET } from '../../config/look/framing';
import type { Refuge } from '../../sim/refuges';
import type { World } from '../../sim/world';
import { contentWindow, insetCandidates, insetFramed, insetRect, pickInsetRefuge, type ContentWindow, type InsetCandidate, type InsetRect } from '../shared/framing';
import { viewOf } from './refugeKinds';
import { nearness3d, type FoxPose } from '../shared/view3d';
import type { Display } from './display';
import { halfWidthAt, type Frame } from './frame';
import type { SceneLighting } from './lighting';
import type { CameraRig } from './rig';
import type { Scenery } from './scenery';
import { GRID_COLS } from './terrain';

const DEG = Math.PI / 180;

const COMP_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy * 2.0, 0.0, 1.0); }
`;
const COMP_FRAG = /* glsl */ `
uniform sampler2D tInset;
uniform vec2 uSize;
uniform float uRadius;
uniform float uAlpha;
varying vec2 vUv;
void main() {
  vec2 p = (vUv - 0.5) * uSize;
  vec2 q = abs(p) - (uSize * 0.5 - vec2(uRadius));
  float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - uRadius;
  float m = 1.0 - smoothstep(-1.0, 0.5, d);
  vec4 c = texture2D(tInset, vUv);
  gl_FragColor = vec4(c.rgb, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor.a = m * uAlpha;
  gl_FragColor.rgb *= gl_FragColor.a;
}
`;

/**
 * Picture-in-picture refuge view (design spec §8): a three-quarter camera in front of the
 * refuge looking back up the line, so the huddle is large in the foreground and the fire
 * approaching (or dying at the burnt gap) recedes behind it. Rendered into a HalfFloat
 * target and composited with a rounded-rect mask matching the DOM frame.
 */
export class InsetView {
  readonly camera = new PerspectiveCamera(34, 16 / 9, 0.3, 900);
  private readonly rt: WebGLRenderTarget;
  private readonly compScene = new Scene();
  private readonly compCam = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly quad: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly size = new Vector2();
  private readonly full = new Vector2();
  private orbitT = 0;

  constructor() {
    this.rt = new WebGLRenderTarget(2, 2, { type: HalfFloatType, samples: 2 });
    this.quad = new Mesh(
      new PlaneGeometry(1, 1),
      new ShaderMaterial({
        vertexShader: COMP_VERT,
        fragmentShader: COMP_FRAG,
        uniforms: { tInset: { value: this.rt.texture }, uSize: { value: this.size }, uRadius: { value: 10 }, uAlpha: { value: 1 } },
        transparent: true,
        depthTest: false,
        depthWrite: false,
        premultipliedAlpha: true,
      }),
    );
    this.quad.frustumCulled = false;
    this.compScene.add(this.quad);
    this.camera.layers.set(0);
  }

  /** Aim at refuge centre `xc` / water `wy`, with a slow ±2° orbit. */
  aim(xc: number, wy: number, dt: number, reducedMotion: boolean, aspect: number): void {
    this.orbitT += reducedMotion ? 0 : dt;
    const yaw = reducedMotion ? 0 : 2 * DEG * Math.sin((2 * Math.PI * this.orbitT) / 24);
    const c = this.camera;
    c.aspect = aspect;
    c.updateProjectionMatrix();
    const px = xc + 5.5;
    const pz = 7.5;
    const lx = xc - 9;
    const lz = -1.5;
    // Orbit the eye around the look-at point.
    const dx = px - lx;
    const dz = pz - lz;
    const cs = Math.cos(yaw);
    const sn = Math.sin(yaw);
    c.position.set(lx + dx * cs - dz * sn, wy + 2.6, lz + dx * sn + dz * cs);
    c.lookAt(lx, wy + 1.4, lz);
    c.updateMatrixWorld();
  }

  /** Render `scene` into the inset target (device px). */
  renderScene(r: WebGLRenderer, scene: Scene, wPx: number, hPx: number): void {
    const w = Math.max(2, Math.round(wPx));
    const h = Math.max(2, Math.round(hPx));
    if (this.rt.width !== w || this.rt.height !== h) this.rt.setSize(w, h);
    r.setRenderTarget(this.rt);
    r.clear();
    r.render(scene, this.camera);
    r.setRenderTarget(null);
  }

  /** Composite onto the canvas at the CSS-px rect (y from the top), with fade `alpha`. */
  composite(r: WebGLRenderer, x: number, y: number, w: number, h: number, cssH: number, alpha: number, radiusPx: number): void {
    const u = this.quad.material.uniforms;
    this.size.set(w, h);
    (u.uRadius as { value: number }).value = radiusPx;
    (u.uAlpha as { value: number }).value = alpha;
    const auto = r.autoClear;
    r.autoClear = false;
    r.setRenderTarget(null);
    r.setViewport(x, cssH - y - h, w, h);
    r.render(this.compScene, this.compCam);
    r.getSize(this.full);
    r.setViewport(0, 0, this.full.x, this.full.y);
    r.autoClear = auto;
  }

  dispose(): void {
    this.rt.dispose();
    this.quad.geometry.dispose();
    this.quad.material.dispose();
  }
}

/**
 * The picture-in-picture pass: picks the refuge to show (only one that fits the column budget beside the main
 * view), fades it, sets the frame's content window, then draws the inset with its own nearness and sky anchor.
 */
interface InsetParts {
  insetView: InsetView;
  scene: Scene;
  rig: CameraRig;
  lighting: SceneLighting;
  scenery: Scenery;
}

export class InsetPass {
  /** The refuge drawn this frame (null = no inset). */
  ref: Refuge | null = null;
  /** Fade 0..1. */
  alpha = 0;
  /** The last picked refuge id (-1 none). */
  id = -1;
  /** Debug: the inset's refuge was inside the built columns last frame (null = no inset). */
  framedLast: boolean | null = null;
  touch = false;
  /** Refuge id → sim time it banked or failed (the pick lingers on fresh results). */
  readonly resolvedAt = new Map<number, number>();
  readonly rect: InsetRect = { x: 0, y: 0, w: 0, h: 0, visible: false };
  private n = 0;
  private readonly cands: InsetCandidate[] = [];
  private readonly win: ContentWindow = { c0: 0, c1: 0, inset: false };
  private readonly room = { c0: 0, c1: 0, maxCols: GRID_COLS };

  constructor(
    private readonly p: InsetParts,
    private readonly display: Display,
  ) {}

  /** M9.99: whether a refuge's saved animals are still walking off (the actors' leavers; wired by the renderer). */
  leaving: (refugeId: number) => boolean = () => false;

  reset(): void {
    this.resolvedAt.clear();
    this.n = 0;
    this.alpha = 0;
    this.id = -1;
  }

  /** Pick and fade the inset (needs the main view range), then write the content window into `f.c0`/`f.c1`. */
  pick(f: Frame, world: World, pose: FoxPose, dt: number): void {
    const { display: d, room } = this;
    const rig = this.p.rig;
    const active = !f.title && !world.over;
    if (active) insetCandidates(world.refuges.all(), this.resolvedAt, world.time, this.cands, this.leaving);
    else this.cands.length = 0;
    const half = halfWidthAt(f, -70);
    room.c0 = Math.floor(rig.tx - half);
    room.c1 = Math.ceil(rig.tx + half);
    const want = active ? pickInsetRefuge(this.cands, rig.left, rig.right, room) : null;
    d.project(pose.x, pose.y, 0);
    const rect = insetRect(d.w, d.h, rig.uiScale, this.touch, d.v.x, this.rect);
    const target = want !== null && rect.visible ? 1 : 0;
    if (target === 1 && want !== null) this.id = want;
    const fade = f.flags.reducedMotion ? 0.12 : INSET.FADE_S;
    this.alpha = target ? Math.min(1, this.alpha + dt / fade) : Math.max(0, this.alpha - dt / fade);
    let ref = this.id >= 0 && this.alpha > 0 && rect.visible ? (world.refuges.get(this.id) ?? null) : null;
    const win = contentWindow(room.c0, room.c1, ref ? ref.def : null, GRID_COLS, this.win);
    if (ref && !win.inset) {
      // A fading-out refuge that no longer fits: cut it rather than show unbuilt sky.
      ref = null;
      this.alpha = 0;
    }
    this.framedLast = ref ? insetFramed(ref.def, win.c0, win.c1) : null;
    f.c0 = win.c0;
    f.c1 = win.c1;
    this.ref = ref;
  }

  /** Draw the picked refuge into the inset and composite it, then restore the main view's light and sky. */
  draw(f: Frame, dt: number): void {
    const ref = this.ref;
    if (!ref) {
      this.n = 0;
      return;
    }
    const { display: d, rect } = this;
    const { insetView: view, rig, lighting, scenery } = this.p;
    const gl = d.gl;
    const tier = d.tier;
    const def = ref.def;
    const xc = viewOf(def).anchor?.(def).x ?? (def.x0 + def.x1 + 1) / 2;
    const ni = f.frontX === null ? 0 : nearness3d(xc - f.frontX);
    this.n += (ni - this.n) * (1 - Math.exp(-dt / 0.6));
    view.aim(xc, def.waterY, f.dt, f.flags.reducedMotion, rect.w / rect.h);
    lighting.apply(this.n, false, f, scenery);
    scenery.anchorSky(f, view.camera, xc, rect.w, rect.h, this.n, true, tier);
    scenery.mainOnly(false);
    const k = Math.min(d.dpr, 1.5);
    view.renderScene(gl, this.p.scene, rect.w * k, rect.h * k);
    scenery.mainOnly(true);
    view.composite(gl, rect.x, rect.y, rect.w, rect.h, d.h, this.alpha, 10 * Math.min(1, rig.uiScale));
    lighting.apply(f.n, true, f, scenery);
    scenery.anchorSky(f, rig.camera, f.camX, d.w, d.h, f.n, false, tier);
  }
}
