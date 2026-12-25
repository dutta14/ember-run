import { type DirectionalLight, Vector3, type WebGLRenderer } from 'three';
import { SKY_ART } from '../../config/art/sky';
import { HIGH_RETINA_DPR, QUALITY } from '../../config/engine';
import type { RendererOptions } from '../types';
import { TierManager } from '../shared/tierManager';
import type { QualitySetting, QualityTier, RendererCallbacks } from '../types';
import type { Forest } from './forest';
import type { Frame, TierCaps } from './frame';
import { setLookViewport } from './look';
import type { Post } from './post';
import type { CameraRig } from './rig';
import type { SkyQuads } from './sky';

/** What a tier change or a resize fans out to. */
interface DisplayParts {
  post: Post;
  rig: CameraRig;
  sky: SkyQuads;
  forest: Forest;
  sun: DirectionalLight;
}

/**
 * The canvas and its GL context: size and DPR, the quality tier (manager, per-tier fan-out, auto step-down),
 * context loss, screen projection and draw stats. Owns the `WebGLRenderer` and releases it last.
 */
export class Display {
  readonly tiers: TierManager;
  tier: QualityTier;
  w = 0;
  h = 0;
  dpr = 1;
  lost = false;
  drawCalls = 0;
  triangles = 0;
  /** `project()` result (CSS px; z > 1 means behind the camera). Shared scratch: read it before the next call. */
  readonly v = new Vector3();
  private readonly coarse: boolean;
  private quality: QualitySetting;
  /** Set by `start` (the frame is built from the starting tier, so after the constructor). */
  private frame!: Frame;
  private readonly onLost = (e: Event): void => {
    e.preventDefault();
    this.lost = true;
    this.callbacks.onContextLost();
  };
  private readonly onRestored = (): void => {
    this.lost = false;
    this.applyTier();
    this.callbacks.onContextRestored();
  };

  constructor(
    readonly gl: WebGLRenderer,
    private readonly host: HTMLElement,
    private readonly callbacks: RendererCallbacks,
    opts: RendererOptions,
    private readonly parts: DisplayParts,
  ) {
    this.coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
    this.quality = opts.quality;
    this.tiers = new TierManager(opts.quality, this.coarse, opts.autoFallback);
    this.tier = this.tiers.tier;
  }

  /** Listen for context loss, size the canvas and apply the starting tier to `frame`. */
  start(frame: Frame): void {
    this.frame = frame;
    const canvas = this.gl.domElement;
    canvas.addEventListener('webglcontextlost', this.onLost);
    canvas.addEventListener('webglcontextrestored', this.onRestored);
    this.syncSize();
    this.applyTier();
  }

  setQuality(q: QualitySetting): void {
    if (q === this.quality) return;
    this.quality = q;
    const next = this.tiers.setSetting(q);
    if (next !== this.tier) {
      this.tier = next;
      this.applyTier();
    }
  }

  /** Feed one frame time; steps the tier down or asks for the 2D fallback. */
  sample(frameMs: number, counted: boolean): void {
    const ev = this.tiers.sample(frameMs, counted);
    if (ev === 'down' && this.tiers.tier !== this.tier) {
      this.tier = this.tiers.tier;
      this.applyTier();
      this.callbacks.onTierChange(this.tier);
    } else if (ev === 'fallback') this.callbacks.onFallbackRequest();
  }

  private applyTier(): void {
    const f = this.frame;
    const { post, forest, sun } = this.parts;
    const caps: TierCaps = QUALITY[this.tier];
    f.caps = caps;
    f.art = SKY_ART.TIER[this.tier];
    const dev = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    this.dpr = Math.min(dev, this.coarse ? caps.dprPhone : caps.dprDesktop);
    // ── M3.7 A: decision #27, High on a desktop Retina screen renders at 1.25 (2× p95 missed 25 ms) ──
    if (this.tier === 'high' && !this.coarse && dev >= 2) this.dpr = Math.min(this.dpr, HIGH_RETINA_DPR);
    this.gl.setPixelRatio(this.dpr);
    this.gl.setSize(this.w, this.h, false);
    // ── M3.7 A: grade / god rays / shadow method per tier ──
    post.setTier(caps, f.art);
    forest.setAlphaToCoverage(post.enabled && caps.msaa > 0);
    const map = f.art.shadows === 'map';
    sun.castShadow = map;
    forest.setShadows(map);
    post.setSize(this.w, this.h, this.dpr);
  }

  syncSize(): void {
    const w = Math.max(1, this.host.clientWidth);
    const h = Math.max(1, this.host.clientHeight);
    if (w === this.w && h === this.h) return;
    this.w = w;
    this.h = h;
    this.gl.setSize(w, h, false);
    this.parts.post.setSize(w, h, this.dpr);
    this.parts.rig.resize(w, h);
    setLookViewport(w, h); // ── M4.5 A1: contour px → clip ──
    this.parts.sky.view.set(w, h);
    this.tiers.resettle();
  }

  /** Project a world point through the main camera into CSS px (result in `v`). */
  project(x: number, y: number, z: number): void {
    const v = this.v.set(x, y, z).project(this.parts.rig.camera);
    v.x = (v.x * 0.5 + 0.5) * this.w;
    v.y = (0.5 - v.y * 0.5) * this.h;
  }

  /** Draw calls and triangles of the frame just drawn. */
  readStats(): void {
    this.drawCalls = this.gl.info.render.calls;
    this.triangles = this.gl.info.render.triangles;
  }

  dispose(): void {
    const canvas = this.gl.domElement;
    canvas.removeEventListener('webglcontextlost', this.onLost);
    canvas.removeEventListener('webglcontextrestored', this.onRestored);
    this.gl.dispose();
    // Release the GL context now rather than at GC, so a swap or fallback never holds two.
    this.gl.forceContextLoss();
    canvas.remove();
  }
}
