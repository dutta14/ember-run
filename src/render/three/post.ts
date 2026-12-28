import { HalfFloatType, ShaderMaterial, Vector2, WebGLRenderTarget, type Camera, type Scene, type WebGLRenderer } from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { FullScreenQuad, Pass } from 'three/examples/jsm/postprocessing/Pass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { SKY_ART } from '../../config/look/sky';
import { FIRE_FX } from '../../config/look/fire';
import type { TierCaps } from './frame';
import { LUMA_GLSL, luminance, smoothstep } from './colorMath';
import { GradePass } from './grade';

/**
 * God rays (§D.7, High only): a GPU Gems 3 ch. 13 radial blur toward the source, at half
 * resolution, from a luminance mask of the scene (only the sky glow, sun and flames cross it;
 * trees, ridges and smoke stay dark and cut the shafts). One draw; composited in the grade pass.
 */
/** M4.5 T-fix: assumed horizon (uv y) when none is known, and the mask's feather above horizon + below. */
const RA = SKY_ART.RAY_AIR;
const RAY_HORIZON_FALLBACK = RA.horizonFallback;
const RAY_FEATHER = RA.feather;
const RAY_SRC_DROP = RA.srcDrop;
const RAYS_FRAG = /* glsl */ `
${LUMA_GLSL}
uniform sampler2D tDiffuse;
uniform vec2 uSrc;
uniform float uWeight;
// M4.5 T-fix (gate N3/W10): rays live only in the air. uHorizon = screen horizon (uv y; −1 = unknown →
// RAY_HORIZON_FALLBACK). Nothing below horizon + uBelow emits or receives (no ground cap at all), and a
// receiving pixel must also look like air: warm, saturated, dark pixels (soil, char, ash bed) are cut.
uniform float uHorizon;
uniform float uBelow;
varying vec2 vUv;
const int N = 24;
// The floor is also held just under the source: shafts fan up and out through the air, never down
// onto slopes that rise above the projected horizon (the gate's diagonal stripes across the ash).
float erRayVert(float v) {
  float h = uHorizon < 0.0 ? ${RAY_HORIZON_FALLBACK.toFixed(2)} : uHorizon;
  float f = max(h + uBelow, uSrc.y - ${RAY_SRC_DROP.toFixed(2)});
  return smoothstep(f, f + ${RAY_FEATHER.toFixed(2)}, v);
}
float erRayAir(vec3 c) {
  float mx = max(c.r, max(c.g, c.b));
  float sat = (mx - min(c.r, min(c.g, c.b))) / max(mx, 1e-3);
  float l = luma(c);
  float warm = step(c.b, c.g) * step(c.g, c.r);
  return 1.0 - warm * smoothstep(${RA.satLo.toFixed(2)}, ${RA.satHi.toFixed(2)}, sat) * (1.0 - smoothstep(${RA.lLo.toFixed(2)}, ${RA.lHi.toFixed(2)}, l));
}
void main() {
  vec2 d = (vUv - uSrc) * (0.8 / float(N));
  // Owner bug (point flashes): with 24 taps a small bright point (white tail tip, spark, glint)
  // was stamped as a row of discrete ghost dots that blinked with it. A per-pixel dither on the
  // first tap smears those copies into a continuous shaft, and only pixels near the source
  // (sky glow, sun, flames) may emit, so actors and sparks across the screen never do.
  float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  vec2 p = vUv - d * ign;
  float decay = 1.0;
  float acc = 0.0;
  for (int i = 0; i < N; i++) {
    p -= d;
    vec3 c = texture2D(tDiffuse, p).rgb;
    float l = luma(c);
    float nearSrc = 1.0 - smoothstep(0.2, 0.5, distance(p, uSrc));
    acc += smoothstep(0.7, 1.1, l) * nearSrc * erRayVert(p.y) * decay;
    decay *= 0.94;
  }
  // Normalised by Σ decay (≈ 15.3) so a fully lit shaft peaks at ≈ 0.25 HDR (weight 0.35): subtle, never a wash.
  float ray = acc / 15.3 * uWeight * 0.7;
  ray *= erRayVert(vUv.y) * erRayAir(texture2D(tDiffuse, vUv).rgb);
  gl_FragColor = vec4(vec3(ray), 1.0);
}
`;

/**
 * M4.5 T-fix: the CPU mirror of RAYS_FRAG's height mask (`erRayVert`): 0 at or below horizon + `below`,
 * feathered to 1 over RAY_FEATHER above it (or above `srcY` − RAY_SRC_DROP if higher). An unknown
 * horizon (< 0) uses RAY_HORIZON_FALLBACK.
 */
export function rayVertMask(v: number, horizon: number, below: number = SKY_ART.RAYS.below, srcY = 0): number {
  const h = horizon < 0 ? RAY_HORIZON_FALLBACK : horizon;
  const f = Math.max(h + below, srcY - RAY_SRC_DROP);
  return smoothstep(f, f + RAY_FEATHER, v);
}

/** Mirror of `erRayAir`: 1 for air (sky, smoke, haze), → 0 for warm, saturated, dark ground (soil, char, embers). */
export function rayAirMask(r: number, g: number, b: number): number {
  const mx = Math.max(r, g, b);
  const sat = (mx - Math.min(r, g, b)) / Math.max(mx, 1e-3);
  const l = luminance([r, g, b]);
  const warm = b <= g && g <= r ? 1 : 0;
  return 1 - warm * smoothstep(RA.satLo, RA.satHi, sat) * (1 - smoothstep(RA.lLo, RA.lHi, l));
}

/** #8 ray mask: a shaft of strength `ray` at screen height `v` (uv, 0 bottom … 1 top). Zero on the ground. */
export function rayGroundMask(ray: number, v: number, horizon: number, below: number = SKY_ART.RAYS.below): number {
  return ray * rayVertMask(v, horizon, below);
}

class RaysPass extends Pass {
  readonly rt = new WebGLRenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false });
  readonly src = new Vector2(0.78, 0.7);
  weight = 0;
  /** #8: screen horizon (uv y); −1 = none known (RAY_HORIZON_FALLBACK). */
  horizon = -1;
  private readonly mat = new ShaderMaterial({
    uniforms: { tDiffuse: { value: null }, uSrc: { value: this.src }, uWeight: { value: 0 }, uHorizon: { value: -1 }, uBelow: { value: SKY_ART.RAYS.below } },
    vertexShader: /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`,
    fragmentShader: RAYS_FRAG,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  private readonly quad = new FullScreenQuad(this.mat);

  constructor() {
    super();
    this.needsSwap = false;
  }

  override setSize(w: number, h: number): void {
    this.rt.setSize(Math.max(1, Math.floor(w / 2)), Math.max(1, Math.floor(h / 2)));
  }

  override render(renderer: WebGLRenderer, _write: WebGLRenderTarget, readBuffer: WebGLRenderTarget): void {
    const u = this.mat.uniforms;
    (u.tDiffuse as { value: unknown }).value = readBuffer.texture;
    (u.uWeight as { value: number }).value = this.weight;
    (u.uHorizon as { value: number }).value = this.horizon;
    renderer.setRenderTarget(this.rt);
    this.quad.render(renderer);
  }

  override dispose(): void {
    this.mat.dispose();
    this.quad.dispose();
    this.rt.dispose();
  }
}

const SH = FIRE_FX;
const glf = (v: number): string => v.toFixed(5);

/**
 * M96-2: shimmer weight 0..1 at screen UV (u, v) for a source pixel of linear luminance `luma`, given the band's
 * x range [x0, x1] (UV, the front ± 4 m) and the flame-top height `top` (UV, y up). Mirrors ShimmerShader: 0 outside
 * the x range, outside the thin band around the flame tops, and on anything darker than the flames (trees, terrain).
 */
export function shimmerWeight(u: number, v: number, luma: number, x0: number, x1: number, top: number): number {
  const f = SH.SHIMMER_FEATHER;
  const inX = smoothstep(x0, x0 + f, u) * (1 - smoothstep(x1 - f, x1, u));
  const y0 = top + SH.SHIMMER_BAND[0];
  const y1 = top + SH.SHIMMER_BAND[1];
  const inY = smoothstep(y0, y0 + f, v) * (1 - smoothstep(y1 - f, y1, v));
  return inX * inY * smoothstep(SH.SHIMMER_LUMA[0], SH.SHIMMER_LUMA[1], luma);
}

/** Heat shimmer: a faint wobble on the flame tongues only (High only; M96-2 band, luminance gate, ×3 frequency). */
const ShimmerShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uBand: { value: new Vector2(0, 0) },
    uTop: { value: 0.3 },
    uStrength: { value: 0 },
  },
  vertexShader: /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`,
  fragmentShader: /* glsl */ `
uniform sampler2D tDiffuse;
uniform float uTime;
uniform vec2 uBand;
uniform float uTop;
uniform float uStrength;
varying vec2 vUv;
${LUMA_GLSL}
void main() {
  vec4 src = texture2D(tDiffuse, vUv);
  float f = ${glf(SH.SHIMMER_FEATHER)};
  float inX = smoothstep(uBand.x, uBand.x + f, vUv.x) * (1.0 - smoothstep(uBand.y - f, uBand.y, vUv.x));
  float y0 = uTop + ${glf(SH.SHIMMER_BAND[0])};
  float y1 = uTop + ${glf(SH.SHIMMER_BAND[1])};
  float inY = smoothstep(y0, y0 + f, vUv.y) * (1.0 - smoothstep(y1 - f, y1, vUv.y));
  float k = inX * inY * uStrength * smoothstep(${glf(SH.SHIMMER_LUMA[0])}, ${glf(SH.SHIMMER_LUMA[1])}, luma(src.rgb));
  if (k <= 0.0) { gl_FragColor = src; return; }
  float q = ${glf(SH.SHIMMER_FREQ)};
  vec2 off = vec2(sin(vUv.y * 90.0 * q - uTime * 9.0) + sin(vUv.y * 53.0 * q + vUv.x * 40.0 * q - uTime * 6.0), cos(vUv.x * 70.0 * q + uTime * 7.0)) * ${glf(SH.SHIMMER_AMP)} * k;
  gl_FragColor = texture2D(tDiffuse, vUv + off);
}
`,
};

/** Change a target's MSAA sample count so it actually takes effect. Returns true if it changed. */
export function setSamples(rt: WebGLRenderTarget, samples: number): boolean {
  if (rt.samples === samples) return false;
  rt.samples = samples;
  rt.dispose();
  return true;
}

/**
 * Post chain (three/examples, not pmndrs `postprocessing`): render into a HalfFloat MSAA
 * target → Unreal bloom → optional shimmer → god rays (High) → GradePass (tone mapping + sRGB +
 * LUT grade + vignette). On Low the
 * composer is bypassed and the scene renders straight to the canvas.
 */
export class Post {
  readonly composer: EffectComposer;
  private readonly renderPass: RenderPass;
  private readonly bloom: UnrealBloomPass;
  private readonly shimmer: ShaderPass;
  /** M3.7: tone mapping + LUT grade + vignette (replaces OutputPass) and High-only god rays. */
  readonly grade: GradePass;
  readonly rays: RaysPass;
  private raysTier = false;
  private readonly rt: WebGLRenderTarget;
  enabled = true;

  constructor(
    private readonly renderer: WebGLRenderer,
    scene: Scene,
    camera: Camera,
  ) {
    const size = renderer.getDrawingBufferSize(new Vector2());
    this.rt = new WebGLRenderTarget(Math.max(1, size.x), Math.max(1, size.y), { type: HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(renderer, this.rt);
    this.renderPass = new RenderPass(scene, camera);
    this.bloom = new UnrealBloomPass(new Vector2(size.x, size.y), 1, 0.7, 0.82);
    this.shimmer = new ShaderPass(ShimmerShader);
    this.rays = new RaysPass();
    this.rays.enabled = false;
    this.grade = new GradePass();
    this.composer.addPass(this.renderPass);
    this.composer.addPass(this.bloom);
    this.composer.addPass(this.shimmer);
    this.composer.addPass(this.rays);
    this.composer.addPass(this.grade);
  }

  setTier(caps: TierCaps, art: { lut: boolean; godRays: boolean } = { lut: true, godRays: false }): void {
    this.enabled = caps.bloom > 0 || caps.shimmer;
    this.grade.uniforms.uLutOn.value = art.lut ? 1 : 0;
    this.raysTier = art.godRays;
    if (!art.godRays) this.setRays(false, 0, 0, 0);
    this.bloom.enabled = caps.bloom > 0;
    this.bloom.strength = caps.bloom;
    this.bloom.radius = caps.bloomRadius;
    this.bloom.threshold = caps.bloomThreshold;
    this.shimmer.enabled = caps.shimmer;
    // MSAA lives only on the composer targets (the canvas has none). Both get it: the
    // RenderPass draws into whichever is the read buffer, and that alternates with the
    // number of swapping passes. three r187 allocates multisampled buffers on first use,
    // so a sample change needs the target disposed; it is reallocated on its next use.
    const samples = this.enabled ? caps.msaa : 0;
    setSamples(this.composer.renderTarget1, samples);
    setSamples(this.composer.renderTarget2, samples);
  }

  setSize(w: number, h: number, dpr: number): void {
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(w, h);
  }

  /** Shimmer band in UV (x range) and the band's vertical centre; strength 0..1. */
  setShimmer(time: number, x0: number, x1: number, top: number, strength: number): void {
    const u = this.shimmer.uniforms;
    (u.uTime as { value: number }).value = time;
    (u.uBand as { value: Vector2 }).value.set(x0, x1);
    (u.uTop as { value: number }).value = top;
    (u.uStrength as { value: number }).value = strength;
  }

  /** Grade blend g (0 calm … 1 fire) and vignette (sRGB hex colour, α). */
  setGrade(g: number, vigHex: number, vigA: number): void {
    const u = this.grade.uniforms;
    u.uG.value = g;
    u.uVigColor.value.setHex(vigHex).convertLinearToSRGB();
    u.uVigA.value = vigA;
  }

  /** God rays: source in UV (0..1, y up), weight (0 = off) and tint (linear RGB). */
  setRays(on: boolean, x: number, y: number, weight: number, r = 1, g = 1, b = 1): void {
    const live = on && this.raysTier && weight > 0;
    this.rays.enabled = live;
    this.rays.src.set(x, y);
    this.rays.weight = weight;
    const u = this.grade.uniforms;
    u.uRaysOn.value = live ? 1 : 0;
    u.tRays.value = this.rays.rt.texture;
    u.uRayTint.value.setRGB(r, g, b);
  }

  /** #8: the horizon's screen height (uv y, 0 bottom); rays are masked off the ground below it. */
  setRayHorizon(v: number): void {
    this.rays.horizon = v;
  }

  render(scene: Scene, camera: Camera): void {
    if (!this.enabled) {
      this.renderer.setRenderTarget(null);
      this.renderer.render(scene, camera);
      return;
    }
    this.renderPass.scene = scene;
    this.renderPass.camera = camera;
    this.composer.render();
  }

  dispose(): void {
    this.bloom.dispose();
    this.shimmer.dispose();
    this.rays.dispose();
    this.grade.dispose();
    this.composer.dispose();
    this.rt.dispose();
  }
}
