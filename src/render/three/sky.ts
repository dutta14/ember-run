import { Color, Mesh, PlaneGeometry, ShaderMaterial, Vector2, Vector4 } from 'three';

/**
 * Screen-space quads: the sky (gradient + sun disc), drawn first, and the overlay
 * (low smoke, vignette, front off-screen glow, run-over fade), drawn last in the main pass.
 * Both are clip-space quads with `frustumCulled = false`, one draw call each.
 */

const QUAD_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy * 2.0, 1.0, 1.0);
}
`;

const SKY_FRAG = /* glsl */ `
uniform vec3 uTop;
uniform vec3 uMid;
uniform vec3 uHorizon;
uniform vec3 uSunColor;
uniform vec4 uSun; // x, y (0..1 from top-left), radius (fraction of height), alpha
uniform vec2 uView; // css px
varying vec2 vUv;
void main() {
  float t = 1.0 - vUv.y; // 0 top → 1 bottom
  vec3 c = t < 0.55 ? mix(uTop, uMid, t / 0.55) : mix(uMid, uHorizon, (t - 0.55) / 0.45);
  vec2 p = vec2(vUv.x, 1.0 - vUv.y) - uSun.xy;
  p.x *= uView.x / uView.y;
  float d = length(p) / max(1e-4, uSun.z);
  float disc = 1.0 - smoothstep(0.7, 1.0, d);
  float halo = exp(-d * 1.4) * 0.35;
  c = mix(c, uSunColor, clamp(disc * uSun.w + halo * uSun.w, 0.0, 1.0));
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

const OVERLAY_FRAG = /* glsl */ `
uniform vec3 uVignette;
uniform float uVignetteA;
uniform vec3 uHaze;
uniform float uHazeA;
uniform vec3 uEdge;
uniform float uEdgeA;
uniform vec2 uView;
varying vec2 vUv;
void main() {
  vec2 q = vec2(vUv.x, 1.0 - vUv.y);
  // Vignette centred at 60% x / 50% y (M1 §A2.4).
  vec2 d = (q - vec2(0.6, 0.5)) * vec2(uView.x / max(uView.x, uView.y), uView.y / max(uView.x, uView.y));
  float v = smoothstep(0.2 / 1.5, 0.78 / 1.5, length(d) * 1.0) * uVignetteA;
  // Low ground smoke: haze at the bottom fading to 0 at 40% height from the bottom.
  float h = smoothstep(0.6, 1.0, q.y) * uHazeA;
  // Front off-screen hint: warm glow on the left edge.
  float e = (1.0 - smoothstep(0.0, 0.09, q.x)) * smoothstep(0.15, 0.55, q.y) * (1.0 - smoothstep(0.8, 1.0, q.y)) * uEdgeA;
  vec3 c = vec3(0.0);
  float a = 0.0;
  // Composite haze, then vignette, then additive-ish edge glow (all premultiplied).
  c = uHaze * h; a = h;
  c = c * (1.0 - v) + uVignette * v; a = a + v * (1.0 - a);
  c += uEdge * e; a = max(a, e * 0.6);
  gl_FragColor = vec4(c, a);
  #include <colorspace_fragment>
}
`;

export class SkyQuads {
  readonly sky: Mesh<PlaneGeometry, ShaderMaterial>;
  readonly overlay: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly geo = new PlaneGeometry(1, 1);
  readonly top = new Color();
  readonly mid = new Color();
  readonly horizon = new Color();
  readonly sunColor = new Color();
  readonly sun = new Vector4(0.78, 0.3, 0.045, 0.55);
  readonly view = new Vector2(1, 1);
  readonly vignette = new Color(0x1a0806);
  readonly haze = new Color();
  readonly edge = new Color(0xff6a2a);
  private readonly overlayU: { uVignetteA: { value: number }; uHazeA: { value: number }; uEdgeA: { value: number } };

  constructor() {
    const skyMat = new ShaderMaterial({
      vertexShader: QUAD_VERT,
      fragmentShader: SKY_FRAG,
      uniforms: {
        uTop: { value: this.top },
        uMid: { value: this.mid },
        uHorizon: { value: this.horizon },
        uSunColor: { value: this.sunColor },
        uSun: { value: this.sun },
        uView: { value: this.view },
      },
      depthWrite: false,
      depthTest: false,
      toneMapped: true,
    });
    this.sky = new Mesh(this.geo, skyMat);
    this.sky.frustumCulled = false;
    this.sky.renderOrder = -1000;
    this.overlayU = { uVignetteA: { value: 0 }, uHazeA: { value: 0 }, uEdgeA: { value: 0 } };
    const overlayMat = new ShaderMaterial({
      vertexShader: QUAD_VERT,
      fragmentShader: OVERLAY_FRAG,
      uniforms: {
        uVignette: { value: this.vignette },
        uHaze: { value: this.haze },
        uEdge: { value: this.edge },
        uView: { value: this.view },
        ...this.overlayU,
      },
      transparent: true,
      depthWrite: false,
      depthTest: false,
      toneMapped: false,
      premultipliedAlpha: true,
    });
    this.overlay = new Mesh(this.geo, overlayMat);
    this.overlay.frustumCulled = false;
    this.overlay.renderOrder = 10000;
  }

  setOverlay(vignetteA: number, hazeA: number, edgeA: number): void {
    this.overlayU.uVignetteA.value = vignetteA;
    this.overlayU.uHazeA.value = hazeA;
    this.overlayU.uEdgeA.value = edgeA;
  }

  dispose(): void {
    this.geo.dispose();
    this.sky.material.dispose();
    this.overlay.material.dispose();
  }
}
