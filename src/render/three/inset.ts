import { HalfFloatType, Mesh, OrthographicCamera, PerspectiveCamera, PlaneGeometry, Scene, ShaderMaterial, Vector2, WebGLRenderTarget, type WebGLRenderer } from 'three';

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
