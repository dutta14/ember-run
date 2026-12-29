import { Color, Mesh, PlaneGeometry, ShaderMaterial, Vector2, Vector4 } from 'three';
import { SKY_ART } from '../../config/look/sky';
import { NOISE_GLSL, SKY_GLSL } from './materials';

const glslHex = (hex: number): string => {
  const c = new Color(hex);
  return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`;
};
const SC = SKY_ART.SKY_CLOUD;
const SF = SKY_ART.SKY_FIRE;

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

const CL = SKY_ART.SKY_ANCHOR.cloud;
const SKY_FRAG = (): string => /* glsl */ `
uniform vec3 uTop;
uniform vec3 uMid;
uniform vec3 uHorizon;
uniform vec3 uSunColor;
uniform vec4 uSun; // x, y (0..1 from top-left), radius (fraction of height), alpha
uniform vec2 uView; // css px
uniform vec3 uHaloColor;
uniform float uHaloA;
uniform vec3 uCloudLit;
uniform vec3 uCloudShade;
uniform float uCloudA;
uniform float uClouds; // 0 off, ≥ 1 calm cloud field (+ fire deck)
uniform float uCloudX; // parallax + drift offset (uv)
uniform float uHorizonY;
uniform float uCloudOct;
varying vec2 vUv;
${NOISE_GLSL}
${SKY_GLSL}
float erCloudFbm(vec2 p, float oct) {
  float v = 0.0;
  float a = 0.5;
  float n = 0.0;
  for (int i = 0; i < 5; i++) {
    if (float(i) >= oct) break;
    v += a * erNoise(p);
    n += a;
    p = p * 2.05 + vec2(17.0, 31.0);
    a *= 0.5;
  }
  return v / n;
}
float erCloudField(vec2 q, float asp) {
  vec2 p = vec2((q.x + uCloudX) * asp, q.y) * vec2(1.0, ${CL.aspect.toFixed(1)}) * ${CL.freq.toFixed(1)};
  if (uCloudOct > 3.5) p += ${CL.warp.toFixed(2)} * (vec2(erCloudFbm(p * 0.5 + 11.0, 2.0), erCloudFbm(p * 0.5 + 23.0, 2.0)) - 0.5) * 2.0;
  return smoothstep(${SC.cover.toFixed(2)}, ${(SC.cover + CL.soft).toFixed(2)}, erCloudFbm(p, uCloudOct));
}
// M4.5 W11: a slow, domain-warped fbm cloud deck across the visible upper sky (fewer, larger forms).
float erSkyDeck(vec2 q) {
  float asp = uView.x / uView.y;
  vec2 p = vec2((q.x + uCloudX * 0.7) * ${SC.scale.toFixed(2)} * asp, q.y * 7.0 + 3.0);
  p.x += 0.8 * erFbm(p * vec2(0.6, 1.2) + 11.0);
  float f = 0.7 * erFbm(p) + 0.3 * erFbm(p * vec2(2.7, 3.1) + 5.0);
  float vert = smoothstep(0.0, 0.08, q.y) * (1.0 - smoothstep(0.26, 0.4, q.y));
  return vert * smoothstep(${SC.cover.toFixed(2)}, ${(SC.cover + 0.16).toFixed(2)}, f);
}
void main() {
  float t = 1.0 - vUv.y; // 0 top → 1 bottom
  float tb = clamp(t / max(uHorizonY, 1e-3), 0.0, 1.0);
  vec3 c = erSkyAt(tb);
  // M4.5 T-fix W11: in fire the gradient moves to an ember 3-stop ramp (no magenta: b ≤ 0.6 r).
  float fireK = smoothstep(1.1, 2.2, uCloudShade.r / max(uCloudShade.b, 1e-3));
  {
    vec3 f = tb < 0.5 ? mix(${glslHex(SF.top)}, ${glslHex(SF.mid)}, smoothstep(0.0, 1.0, tb / 0.5)) : mix(${glslHex(SF.mid)}, ${glslHex(SF.horizon)}, smoothstep(0.0, 1.0, (tb - 0.5) / 0.5));
    c = mix(c, f, ${SF.mix.toFixed(2)} * fireK);
    c.b = mix(c.b, min(c.b, 0.6 * c.r), fireK);
  }
  float asp = uView.x / uView.y;
  vec2 q = vec2(vUv.x, t);
  vec2 p = q - uSun.xy;
  p.x *= asp;
  float d = length(p) / max(1e-4, uSun.z);
  float toSun = exp(-length(p) * 3.0);
  float calmS = 1.0 - smoothstep(0.1, 0.5, fireK);
  c += uHaloColor * (exp(-d * 1.2) * 0.3 * calmS + exp(-d * mix(0.35, 0.18, calmS)) * uHaloA);
  c = mix(c, uSunColor, clamp((1.0 - smoothstep(0.85, 1.0, d)) * uSun.w, 0.0, 1.0));
  if (uClouds > 0.5) {
    float calm = calmS;
    float k = calm > 0.0 ? erCloudField(q, asp) : 0.0;
    if (k > 0.0) {
      float lit;
      if (uCloudOct > 3.5) {
        vec2 dir = uSun.xy - q;
        dir.x *= asp;
        dir = normalize(dir + vec2(1e-4, 0.0));
        dir.x /= asp;
        lit = clamp(0.5 + (k - erCloudField(q + dir * 0.025, asp)) * 4.0, 0.0, 1.0) * (1.0 - 0.35 * smoothstep(0.3, 1.0, k));
      } else lit = 1.0 - 0.5 * k;
      vec3 cc = mix(uCloudShade, uCloudLit * (1.0 + 0.4 * toSun), lit);
      float a = k * uCloudA * smoothstep(0.0, ${CL.fade[0].toFixed(2)}, tb) * (1.0 - smoothstep(${CL.fade[1].toFixed(2)}, ${CL.fade[2].toFixed(2)}, tb));
      c = mix(c, cc, a * calm);
    }
    // Fire mood (warm cloud shade) turns the deck into smoke strata lit from below by the fire.
    float deckK = 1.0 - calmS;
    k = deckK > 0.0 ? erSkyDeck(q) : 0.0;
    if (k > 0.0) {
      float e = 0.018;
      float up = erSkyDeck(q - vec2(0.0, e));
      float dn = erSkyDeck(q + vec2(0.0, e));
      float litTop = clamp(0.55 + (k - up) * 3.0, 0.0, 1.0);
      float litBot = clamp(0.35 + (k - dn) * 3.0, 0.0, 1.0);
      vec3 lit = mix(uCloudLit * (1.0 + 0.3 * toSun), ${glslHex(SC.fireLit)}, fireK);
      vec3 sh = mix(uCloudShade, ${glslHex(SC.fireShade)}, fireK);
      vec3 cc = mix(sh, lit, mix(litTop, litBot, fireK));
      float a = mix(uCloudA, ${SF.cloudA.toFixed(2)}, fireK) * (uClouds > 1.5 ? 1.0 : 0.6);
      c = mix(c, cc, k * a * deckK);
    }
  }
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
  readonly sun = new Vector4(0.74, 0.05, 0.028, 0.95);
  readonly view = new Vector2(1, 1);
  readonly vignette = new Color(0x1a0806);
  readonly haze = new Color();
  readonly edge = new Color(0xff6a2a);
  readonly haloColor = new Color();
  readonly cloudLit = new Color();
  readonly cloudShade = new Color();
  readonly skyU = { uHaloA: { value: 0.1 }, uCloudA: { value: 0.5 }, uClouds: { value: 2 }, uCloudX: { value: 0 } };
  /** M4.94: anchored band height (shared by reference with the ridge haze) and cloud octaves. */
  readonly anchorU = { uHorizonY: { value: 0.12 }, uCloudOct: { value: SKY_ART.SKY_ANCHOR.cloud.oct.high as number } };
  readonly overlayU: { uVignetteA: { value: number }; uHazeA: { value: number }; uEdgeA: { value: number } };

  constructor() {
    const skyMat = new ShaderMaterial({
      vertexShader: QUAD_VERT,
      fragmentShader: SKY_FRAG(),
      uniforms: {
        uTop: { value: this.top },
        uMid: { value: this.mid },
        uHorizon: { value: this.horizon },
        uSunColor: { value: this.sunColor },
        uSun: { value: this.sun },
        uView: { value: this.view },
        uHaloColor: { value: this.haloColor },
        uCloudLit: { value: this.cloudLit },
        uCloudShade: { value: this.cloudShade },
        ...this.skyU,
        ...this.anchorU,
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

  /** M5 diagnostics record: the time-driven cloud drift term, wrapped to 0..64 (0 under reduced motion). */
  cloudDrift = 0;

  /** Cloud scroll: a slow pan with the camera plus the wind drift on the render clock (none under reduced motion). */
  setCloudX(camX: number, clock: number, windVis: number, reducedMotion: boolean): void {
    const drift = reducedMotion ? 0 : clock * SKY_ART.SKY_ANCHOR.cloud.drift * Math.sign(windVis || 1);
    this.cloudDrift = ((drift % 64) + 64) % 64;
    this.skyU.uCloudX.value = ((camX * 0.0005 + drift) % 64 + 64) % 64;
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
