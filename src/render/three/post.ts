import { HalfFloatType, Vector2, WebGLRenderTarget, type Camera, type Scene, type WebGLRenderer } from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import type { TierCaps } from './frame';

/** Heat shimmer: a gentle screen-space wobble in a band above the fire front (High only). */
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
void main() {
  float inX = smoothstep(uBand.x - 0.04, uBand.x, vUv.x) * (1.0 - smoothstep(uBand.y, uBand.y + 0.04, vUv.x));
  float inY = smoothstep(uTop - 0.25, uTop, vUv.y) * (1.0 - smoothstep(uTop + 0.1, uTop + 0.35, vUv.y));
  float k = inX * inY * uStrength;
  vec2 off = vec2(sin(vUv.y * 90.0 - uTime * 9.0) + sin(vUv.y * 53.0 + vUv.x * 40.0 - uTime * 6.0), cos(vUv.x * 70.0 + uTime * 7.0)) * 0.0016 * k;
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
 * target → Unreal bloom → optional shimmer → OutputPass (tone mapping + sRGB). On Low the
 * composer is bypassed and the scene renders straight to the canvas.
 */
export class Post {
  readonly composer: EffectComposer;
  private readonly renderPass: RenderPass;
  private readonly bloom: UnrealBloomPass;
  private readonly shimmer: ShaderPass;
  private readonly output: OutputPass;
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
    this.output = new OutputPass();
    this.composer.addPass(this.renderPass);
    this.composer.addPass(this.bloom);
    this.composer.addPass(this.shimmer);
    this.composer.addPass(this.output);
  }

  setTier(caps: TierCaps): void {
    this.enabled = caps.bloom > 0 || caps.shimmer;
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
    this.output.dispose();
    this.composer.dispose();
    this.rt.dispose();
  }
}
